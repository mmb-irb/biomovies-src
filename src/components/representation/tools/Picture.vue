<template>
  <Button icon="fas fa-camera-retro" class="p-shadow-2 p-button-help" @click="handleClick" />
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
      //var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * ratio * pixelRatio
      var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * 2 / pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = label.firstChild.style.backgroundColor;

      //var width = ctx.measureText(label.innerText).width / pixelRatio + padding;     
      var width = ctx.measureText(label.innerText).width / pixelRatio + padding * pixelRatio;     
      var rwidth = width * pixelRatio
      var rheight = (parseInt(font, 10) * 2) + parseInt(label.firstChild.style.padding.replace('px', '')) * ratio * pixelRatio
      var x = px + x0 * pixelRatio
      var y = py + y0 * pixelRatio

      //ctx.fillRect(x, y, width * pixelRatio, parseInt(font, 10) * 2);
      ctx.fillRect(x, y, rwidth, rheight);

      console.log(padding, ratio)

      const xPadding = pixelRatio === 1 ? 0 : padding
      const yPadding = pixelRatio === 1 ? -1 * ratio : -padding/2

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(label.innerText, x + padding * ( pixelRatio / 2) + xPadding, y + parseInt(font, 10) + yPadding)
      ctx.fillStyle = label.firstChild.style.color;
      ctx.fillText(label.innerText, x + padding * ( pixelRatio / 2) + xPadding, y + parseInt(font, 10) + yPadding);
    
    }

    const recalculatePositions = (cut, caption, ctx, ratio, captionWidth, captionHeight) => {
      let forceX = null
      let forceY = null
      if(cut === 'h' && 
        (caption.classList.contains('caption-bl') ||
        caption.classList.contains('caption-ml') ||
        caption.classList.contains('caption-tl'))
      ) {
        forceX = 5
      }
      if(cut === 'h' && 
        (caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-mr') ||
        caption.classList.contains('caption-tr'))
      ) {
        console.log('right - cut horizontal')
        forceX = ((ctx.canvas.width - captionWidth - 5) / ratio )
      }
      if(cut === 'v' && 
        (caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-mr') ||
        caption.classList.contains('caption-tr'))
      ) {
        console.log('right - cut vertical')
        forceX = ((ctx.canvas.width - captionWidth - 5) / ratio ) / ratio
      }

      if(cut === 'v' && 
        (caption.classList.contains('caption-tl') ||
        caption.classList.contains('caption-tr') ||
        caption.classList.contains('caption-tc'))
      ) {
        forceY = 5
      }
      if(cut === 'v' && 
        (caption.classList.contains('caption-bl') ||
        caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-bc'))
      ) {
        console.log('bottom - cut vertical')
        console.log(ctx.canvas.height, captionHeight, ratio)
        //forceY = ((ctx.canvas.height - captionHeight - 5) / ratio ) / ratio
        forceY = 822
        console.log(forceY)
      }
      if(cut === 'h' && 
        (caption.classList.contains('caption-bl') ||
        caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-bc'))
      ) {
        console.log('bottom - cut horizontal')
        console.log(ctx.canvas.height, captionHeight, ratio)
        //forceY = ((ctx.canvas.height - captionHeight - 5))
        forceY = ctx.canvas.height
        console.log(forceY)
      }

      return {
        x: forceX,
        y: forceY
      }

    }

    const recalculatePositions2 = (cut, caption, ctx, ratio, captionWidth, captionHeight) => {

      let forceX = null
      let forceY = null

      console.log(ratio)

      if(cut === 'v' && 
        (caption.classList.contains('caption-bl') ||
        caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-bc'))) forceY = ctx.canvas.height

      if(cut === 'v' && 
        (caption.classList.contains('caption-tl') ||
        caption.classList.contains('caption-tr') ||
        caption.classList.contains('caption-tc'))) forceY = 5

      //forceY *= 1.3333333
      //forceY = 960
      //console.log(forceY)

      return {
        x: forceX,
        y: forceY
      }
    }

    const recalculatePositions3 = (cut, caption, y0, py, pixelRatio) => {

      let forceX = null
      let forceY = null

      if(cut === 'v' && 
        (caption.classList.contains('caption-bl') ||
        caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-bc'))) forceY = y0 + (py*2) / pixelRatio

      // forceY = y0 + py*2 // pixelRatio = 1
      //forceY = 750

      if(cut === 'v' && 
        (caption.classList.contains('caption-tl') ||
        caption.classList.contains('caption-tr') ||
        caption.classList.contains('caption-tc'))) forceY = 5

      //forceY *= 1.3333333
      //forceY = 960
      //console.log(forceY)

      return {
        x: forceX,
        y: forceY
      }

    }

    const calculatePositionsCaption = (caption, rh, rheight, rw, rwidth) => {

        let pX = null
        let pY = null

        if(caption.classList.contains('caption-bl')) { pX = 10; pY = rh - rheight - 10 }
        if(caption.classList.contains('caption-br')) { pX = rw - rwidth - 10; pY = rh - rheight - 10 }
        if(caption.classList.contains('caption-bc')) { pX = rw / 2 - rwidth / 2; pY = rh - rheight - 10 }

        if(caption.classList.contains('caption-ml')) { pX = 10; pY = rh / 2 - rheight / 2 }
        if(caption.classList.contains('caption-mr')) { pX = rw - rwidth - 10; pY = rh / 2 - rheight / 2 }
        if(caption.classList.contains('caption-mc')) { pX = rw / 2 - rwidth / 2; pY = rh / 2 - rheight / 2 }
        
        if(caption.classList.contains('caption-tl')) { pX = 10; pY = 10 }
        if(caption.classList.contains('caption-tr')) { pX = rw - rwidth - 10; pY = 10 }
        if(caption.classList.contains('caption-tc')) { pX = rw / 2 - rwidth / 2; pY = 10 }

        return {
            x: pX,
            y: pY
        }

    }

    const drawCaption = (ctx, caption, /*x0, y0, px, py,*/ rw, rh, ratio/*, cut*/) => {

      // if caption not present in this frame, pass
      if(caption.style.visibility === 'hidden') return;

      //console.log(x0, y0, px, py, ratio, cut)

      var pixelRatio = window.devicePixelRatio

      var font = parseInt(caption.style.fontSize, 10) * pixelRatio + 'px ' + caption.style.fontFamily
      //var padding = parseInt(caption.style.padding.replace('px', '')) * ratio * pixelRatio
      var padding = parseInt(caption.style.padding.replace('px', '')) * 2 / pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = caption.style.backgroundColor;

      //console.log(caption.style.backgroundColor)

      var width = ctx.measureText(caption.innerText).width / pixelRatio + padding;
      var rwidth = width * pixelRatio
      //var height = ctx.measureText(caption.innerText).actualBoundingBoxAscent + ctx.measureText(caption.innerText).actualBoundingBoxDescent; 
      var rheight = (parseInt(font, 10) * 2)

      //var force = recalculatePositions2(cut, caption, ctx, ratio, width, height)

      //var force = recalculatePositions3(cut, caption, y0, py, pixelRatio)

      var positions = calculatePositionsCaption(caption, rh, rheight*ratio, rw, rwidth*ratio)
      //console.log(positions)

      // TODO A calculate positions always!!!

      /*var x = force.x ? force.x * pixelRatio : px + x0 * pixelRatio
      var y = force.y ? force.y * pixelRatio : py + y0 * pixelRatio*/

      var x = positions.x/ratio
      var y = positions.y/ratio

      //console.log(px, x0)

      //console.log(height, padding)
      /*var x = px + x0 * pixelRatio
      var y = py + y0 * pixelRatio*/
      /*var x = px + x0 * pixelRatio
      var y = 750*/

      ctx.fillRect(x, y, width * pixelRatio, parseInt(font, 10) * 2);

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(caption.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
      ctx.fillStyle = caption.style.color;
      ctx.fillText(caption.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2);

      //console.log(x, y)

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
      //console.log("take picture!!");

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
        
        //console.log(canvas.width, canvas.height)
        const cratio = canvas.width / canvas.height
        const resratio = resolutions[resolution].w / resolutions[resolution].h

        // si canvas ratio >= resolution ratio [resolutions[resolution].w / resolutions[resolution].h], cap problema
        // sinó, haurem de fer a lo ample i tallar per dalt i baix

        let hratio, wratio, inMemCanvas, inMemCtx, posx, posy, drawRatio, cut
        if(cratio >= resratio) {

          //console.log("cut left - right")

          cut = 'h'

          // horizontal proportion
          hratio = resolutions[resolution].h / canvas.height

          // canvas width after applying ratio
          const newWidth = canvas.width*hratio

          // create canvas item in memory
          inMemCanvas = document.createElement("canvas");
          inMemCtx = inMemCanvas.getContext("2d");
          // scale canvas to desired resolution
          inMemCanvas.width = resolutions[resolution].w;
          inMemCanvas.height = resolutions[resolution].h;
          // scale memory canvas at the hratio calculated from original and desired weights
          // it scales the image in the canvas, so if not done in retina, it loses quality
          inMemCtx.scale(hratio, hratio)

          // calculate position in new canvas
          posx = ((resolutions[resolution].w - newWidth) / 2) * (1/hratio)
          posy = 0

          drawRatio = hratio

        } else {

          //console.log("cut top - bottom")

          cut = 'v'

          // vertical proportion
          wratio = resolutions[resolution].w / canvas.width

          // canvas width after applying ratio
          const newHeight = canvas.height*wratio

          // create canvas item in memory
          inMemCanvas = document.createElement("canvas");
          inMemCtx = inMemCanvas.getContext("2d");
          // scale canvas to desired resolution
          inMemCanvas.width = resolutions[resolution].w;
          inMemCanvas.height = resolutions[resolution].h;
          // scale memory canvas at the wratio calculated from original and desired weights
          // it scales the image in the canvas, so if not done in retina, it loses quality
          inMemCtx.scale(wratio, wratio)

          // calculate position in new canvas
          posx = 0
          posy = ((resolutions[resolution].h - newHeight) / 2) * (1/wratio)

          drawRatio = wratio

        }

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
            drawLabel(inMemCtx, label, label.offsetLeft, label.offsetTop, posx, posy, drawRatio);
          });
        }

        // if captions, draw them
        if(captions.length > 0) {
          captions.forEach((caption) => {
            //console.log(caption.offsetLeft, caption.offsetTop)
            drawCaption(inMemCtx, caption, /*caption.offsetLeft, caption.offsetTop, posx, posy,*/ resolutions[resolution].w, resolutions[resolution].h, drawRatio/*, cut*/);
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
              /*console.log(
                `Saving ${JSON.stringify({ fileName, size: blob.size })}`
              );*/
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