<template>
  <Button icon="fas fa-camera-retro" class="p-shadow-2" @click="handleClick2" />
</template>

<script>
import { ref, computed } from 'vue';
//import globals from '@/globals'
//import structureStorage from '@/modules/structure/structureStorage'
//import useModals from '@/modules/common/useModals'
import useStage from '@/modules/ngl/useStage'
export default {
  props: ["stage"],
  setup(props) {
    
    //const stage = ref(props.stage)
    const { getStage } = useStage()

    const stage = getStage()

    // RESOLUTIONS (PUT IN GLOBALS):
    const resolutions = {
        hd: { w: 1280, h: 720 },
        fullhd: { w: 1920, h: 1080 },
        qhd: { w: 2560, h: 1440 },
        '4k': { w: 3860, h: 2160 },
    }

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
      var y = py + y0 * pixelRatio+
      
      // NOT WORKING IN RETINA, TRY IN SCREEN

      ctx.fillRect(x, y, width * pixelRatio, parseInt(font, 10) * 2);

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
      ctx.fillStyle = label.firstChild.style.color;
      ctx.fillText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2);
    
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

    const drawCaption = (ctx, caption, x0, y0, px, py, ratio, cut) => {

      // if caption not present in this frame, pass
      if(caption.style.visibility === 'hidden') return;

      console.log(x0, y0, px, py, ratio, cut)

      var pixelRatio = window.devicePixelRatio

      var font = parseInt(caption.style.fontSize, 10) * pixelRatio + 'px ' + caption.style.fontFamily
      var padding = parseInt(caption.style.padding.replace('px', '')) * ratio * pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = caption.style.backgroundColor;

      //console.log(caption.style.backgroundColor)

      var width = ctx.measureText(caption.innerText).width / pixelRatio + padding;
      var height = ctx.measureText(caption.innerText).actualBoundingBoxAscent + ctx.measureText(caption.innerText).actualBoundingBoxDescent; 
      
      //var force = recalculatePositions2(cut, caption, ctx, ratio, width, height)

      var force = recalculatePositions3(cut, caption, y0, py, pixelRatio)

      var x = force.x ? force.x * pixelRatio : px + x0 * pixelRatio
      var y = force.y ? force.y * pixelRatio : py + y0 * pixelRatio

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

        

        // ******************
        const resolution = 'hd'
        // ******************
        
        console.log(canvas.width, canvas.height)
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
            drawCaption(inMemCtx, caption, caption.offsetLeft, caption.offsetTop, posx, posy, drawRatio, cut);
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

    const handleClick2 = async () => {
        
        var canvas = document.querySelector("#stage #viewport canvas")
        var labels = getSiblings(canvas).after

        var viewport = document.querySelector("#stage #viewport");
        var captions = getSiblings(viewport).after

        var pixelRatio = window.devicePixelRatio

        // ******************
        const resolution = 'hd'
        // ******************

        // const resratio = resolutions[resolution].w / resolutions[resolution].h

        // canvas ratio
        const cratio = canvas.width / canvas.height

        //console.log(Math.floor(canvas.width / pixelRatio), Math.floor(canvas.height / pixelRatio))

        //var canvasHeight = Math.floor(canvas.height / pixelRatio)
        console.log(`desired resolution: ${resolutions[resolution].w}x${resolutions[resolution].h}`)
        console.log(`canvas size: ${canvas.width}x${canvas.height}` )

        // calculate zoom factor from desired resolution and canvas height:
        let factor
        if(resolutions[resolution].h <= canvas.height) factor = 1
        else if(resolutions[resolution].h > canvas.height && resolutions[resolution].h <= canvas.height*2) factor = 2
        else if(resolutions[resolution].h > canvas.height*2 && resolutions[resolution].h <= canvas.height*3) factor = 3
        else if(resolutions[resolution].h > canvas.height*3 && resolutions[resolution].h <= canvas.height*4) factor = 4

        console.log(`zoom factor: ${factor}, final screenshot resolution: ${canvas.width*factor}x${canvas.height*factor}`)

        // make NGL screenshot
        var blob = await stage.makeImage( {
          factor: factor,
          antialias: true,
          trim: false,
          transparent: true
        } )

        // create memory canvas
        var inMemCanvas = document.createElement("canvas")
        inMemCanvas.width = resolutions[resolution].w
        inMemCanvas.height = resolutions[resolution].h

        // create imageBitmap resized according to desired scale
        var imageBitmap = await createImageBitmap(blob, 0, 0, Math.floor(canvas.width*factor/pixelRatio), Math.floor(canvas.height*factor/pixelRatio), { resizeWidth: resolutions[resolution].h*cratio, resizeHeight: resolutions[resolution].h })
        
        // create canvas context
        var inMemCtx = inMemCanvas.getContext("2d");

        // image too "squared", add blank to left - right
        let px
        if(imageBitmap.width < resolutions[resolution].w) { 

            console.log('add blank to left - right')

            // calculate padding for new X position
            var padding = Math.floor((resolutions[resolution].w - imageBitmap.width) / 2)
            px = padding

        // image too "rectangular", cut left - right
        } else {

            console.log('cut left - right')
            // calculate padding for new X position
            var cut = Math.floor((imageBitmap.width - resolutions[resolution].w) / 2)
            px = -cut

        }

        // draw bitmap
        inMemCtx.drawImage(imageBitmap, px, 0)

        // if labels, draw them
        if(labels.length > 0) {
          labels.forEach((label) => {
            drawLabel(inMemCtx, label, label.offsetLeft, label.offsetTop, px, 0, cratio);
          });
        }

        // if captions, draw them
        /*if(captions.length > 0) {
          captions.forEach((caption) => {
            //console.log(caption.offsetLeft, caption.offsetTop)
            drawCaption(inMemCtx, caption, caption.offsetLeft, caption.offsetTop, px, 0, cratio, cut);
          });
        }*/

        // convert canvas to blob and send to background as a png
        inMemCanvas.toBlob(function (blob) {
            // set name
            var fileName = `new-image-new.png`;
            // create FileReader
            let reader = new FileReader();
            reader.onload = function () {
                if (reader.readyState == 2) {
                    // send to background
                    var buffer = Buffer.from(reader.result);
                    ipcRenderer.send("image-save", { path: fileName, buffer: buffer });
                }
            };
            reader.readAsArrayBuffer(blob);
        });

    }

    const ttp = "Take a picture of the representation with NGL";

    return { ttp, handleClick, handleClick2 };
  },
};
</script>

<style>
</style>