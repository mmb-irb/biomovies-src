<template>
  <Button icon="fas fa-camera-retro" class="p-shadow-2" @click="handleClick" />
</template>

<script>
//import { ref, computed } from 'vue';
//import globals from '@/globals'
//import structureStorage from '@/modules/structure/structureStorage'
//import useModals from '@/modules/common/useModals'
export default {
  props: ["stage"],
  setup(props) {
    //const stage = ref(props.stage);

    const ipcRenderer = window.ipcRenderer

    const drawLabel = (ctx, label, x0, y0, px, py, ratio) => {

      // if label not present in this frame, pass
      if(label.style.display === 'none') return;

      var pixelRatio = window.devicePixelRatio

      var font = parseInt(label.firstChild.style.fontSize, 10) * pixelRatio + 'px ' + label.firstChild.style.fontFamily
      var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * ratio * pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = label.firstChild.style.backgroundColor;

      var width = ctx.measureText(label.innerText).width / pixelRatio + padding;     
      var x = px + x0 * pixelRatio
      var y = py + y0 * pixelRatio

      ctx.fillRect(x, y, width * pixelRatio, parseInt(font, 10) * 2);

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
      ctx.fillStyle = label.firstChild.style.color;
      ctx.fillText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2);
    
    }

    const drawCaption = (ctx, caption, x0, y0, px, py, ratio) => {

      // if caption not present in this frame, pass
      if(caption.style.visibility === 'hidden') return;

      var pixelRatio = window.devicePixelRatio

      var font = parseInt(caption.style.fontSize, 10) * pixelRatio + 'px ' + caption.style.fontFamily
      var padding = parseInt(caption.style.padding.replace('px', '')) * ratio * pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = caption.style.backgroundColor;

      console.log(caption.style.backgroundColor)

      var width = ctx.measureText(caption.innerText).width / pixelRatio + padding;     
      var x = px + x0 * pixelRatio
      var y = py + y0 * pixelRatio

      ctx.fillRect(x, y, width * pixelRatio, parseInt(font, 10) * 2);

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(caption.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
      ctx.fillStyle = caption.style.color;
      ctx.fillText(caption.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2);

    }

    const getSiblings = (elm, withTextNodes) => {

      if( !elm || !elm.parentNode ) return
      
      let siblings = [...elm.parentNode[withTextNodes ? 'childNodes' : 'children']],
          idx = siblings.indexOf(elm);
      
      siblings.before = siblings.slice(0, idx)
      siblings.after = siblings.slice(idx + 1)
      
      return siblings

    }

    const handleClick = () => {
      console.log("take picture!!");

      var canvas = document.querySelector("#stage #viewport canvas");
      var labels = getSiblings(canvas).after

      var viewport = document.querySelector("#stage #viewport");
      var captions = getSiblings(viewport).after

      let count = 0;

      var intervalID = setInterval(() => {
        count++;

        // RESOLUTIONS (PUT IN GLOBALS):
        const resolutions = {
          hd: { w: 1280, h: 720 },
          fullhd: { w: 1920, h: 1080 },
          qhd: { w: 2560, h: 1440 },
        }

        // ******************
        const resolution = 'hd'
        // ******************
        
        // horizontal proportion
        const hratio = resolutions[resolution].h / canvas.height

        // canvas width after applying ratio
        const newWidth = canvas.width*hratio

        // create canvas item in memory
        var inMemCanvas = document.createElement("canvas");
        var inMemCtx = inMemCanvas.getContext("2d");
        // scale canvas to desired resolution
        inMemCanvas.width = resolutions[resolution].w;
        inMemCanvas.height = resolutions[resolution].h;
        // scale memory canvas at the hratio calculated from original and desired weights
        // it scales the image in the canvas, so if not done in retina, it loses quality
        inMemCtx.scale(hratio, hratio)

        // calculate position in new canvas
        const posx = ((resolutions[resolution].w - newWidth) / 2) * (1/hratio)
        const posy = 0
        // draw canvas to canvas memory
        inMemCtx.drawImage(canvas, posx, posy);

        // ******************************
        // ******************************
        // FOR DEVELOPMENT PURPOSES!!!!
        /*inMemCtx.lineWidth = 1;
        inMemCtx.strokeStyle="#FF0000";
        inMemCtx.strokeRect(posx, posy, canvas.width, canvas.height);*/
        // ******************************
        // ******************************

        // if labels, draw them
        if(labels.length > 0) {
          labels.forEach((label) => {
            drawLabel(inMemCtx, label, label.offsetLeft, label.offsetTop, posx, posy, hratio);
          });
        }

        // if captions, draw them
        if(captions.length > 0) {
          captions.forEach((caption) => {
            drawCaption(inMemCtx, caption, caption.offsetLeft, caption.offsetTop, posx, posy, hratio);
          });
        }

        // convert new canvas to blob and save it to FS
        inMemCanvas.toBlob(function (blob) {
          // set name
          var fileName = `new-image-${count}.png`;
          // create FileReader
          let reader = new FileReader();
          reader.onload = function () {
            if (reader.readyState == 2) {
              // send to background
              var buffer = Buffer.from(reader.result);
              ipcRenderer.send("image-save", { path: fileName, buffer: buffer });
              console.log(
                `Saving ${JSON.stringify({ fileName, size: blob.size })}`
              );
            }
          };
          reader.readAsArrayBuffer(blob);
        });

        if (count == 1) clearInterval(intervalID);
      }, 1000);
    };

    const ttp = "Take a picture of the representation";

    return { ttp, handleClick };
  },
};
</script>

<style>
</style>