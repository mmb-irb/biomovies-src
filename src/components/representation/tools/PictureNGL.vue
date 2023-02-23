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

    const drawLabel = (ctx, label, px, py, ratio) => {

        // if label not present in this frame, pass
        if(label.style.display === 'none') return;

        // get label position
        var x0 = label.offsetLeft 
        var y0 = label.offsetTop

        // get pixel ratio
        var pixelRatio = window.devicePixelRatio

        // get font size (for height box) & padding
        var font = parseInt(label.firstChild.style.fontSize, 10) * ratio * pixelRatio + 'px ' + label.firstChild.style.fontFamily
        var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * 2 / pixelRatio

        ctx.font = font;
        ctx.textBaseline = "top";
        // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
        // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
        ctx.fillStyle = label.firstChild.style.backgroundColor;

        // calculate rectangle size & position
        var width = ctx.measureText(label.innerText).width / pixelRatio + padding;     
        var rwidth = width * pixelRatio
        var rheight = (parseInt(font, 10) * 2) + parseInt(label.firstChild.style.padding.replace('px', '')) * ratio * pixelRatio
        var x = x0 * ratio * pixelRatio + px
        var y = (y0 * ratio * pixelRatio)/* - rheight/2*/

        // draw rectangle
        ctx.fillRect(x, y, rwidth, rheight);

        // stroke text
        ctx.shadowColor="black";
        ctx.shadowBlur=1;
        ctx.lineWidth=2;
        ctx.strokeText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10))
        // text
        ctx.fillStyle = label.firstChild.style.color;
        ctx.fillText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10));
    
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

    const drawCaption = (ctx, caption, rw, rh, ratio) => {

        // if caption not present in this frame, pass
        if(caption.style.visibility === 'hidden') return;

        // get pixel ratio
        var pixelRatio = window.devicePixelRatio

        // get font size (for height box) & padding
        var font = parseInt(caption.style.fontSize, 10) * ratio * pixelRatio + 'px ' + caption.style.fontFamily
        var padding = parseInt(caption.style.padding.replace('px', '')) * 2 / pixelRatio

        ctx.font = font;
        ctx.textBaseline = "top";
        // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
        // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
        ctx.fillStyle = caption.style.backgroundColor

        // calculate rectangle size & position
        var width = ctx.measureText(caption.innerText).width / pixelRatio + padding;        
        var rwidth = width * pixelRatio
        var rheight = (parseInt(font, 10) * 2)// + parseInt(caption.style.padding.replace('px', '')) * ratio * pixelRatio

        var positions = calculatePositionsCaption(caption, rh, rheight, rw, rwidth)

        var x = positions.x
        var y = positions.y

        // draw rectangle
        ctx.fillRect(x, y, rwidth, rheight);

        // stroke text
        ctx.shadowColor="black";
        ctx.shadowBlur=1;
        ctx.lineWidth=2;
        ctx.strokeText(caption.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
        // text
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

        // height ratio (the one that will change)
        const hratio = resolutions[resolution].h / canvas.height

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

        // screenshot in retina does a sort of aliasing
        //factor = pixelRatio > 1 ? factor + pixelRatio : factor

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
        //var imageBitmap = await createImageBitmap(blob, 0, 0, Math.floor(canvas.width*factor/pixelRatio), Math.floor(canvas.height*factor/pixelRatio), { resizeWidth: resolutions[resolution].h*cratio, resizeHeight: resolutions[resolution].h })

        var imageBitmap = await createImageBitmap(blob, 0, 0, Math.floor(canvas.width*factor/pixelRatio), Math.floor(canvas.height*factor/pixelRatio)/*, { resizeWidth: resolutions[resolution].h, resizeHeight: resolutions[resolution].h*cratio }*/)
        
        // create canvas context
        var inMemCtx = inMemCanvas.getContext("2d");

        // image too "squared", add blank to left - right
        let px, py
        if(imageBitmap.width < resolutions[resolution].w) { 

            console.log('cut top - bottom')

            // calculate padding for new X position
            var padding = Math.floor((resolutions[resolution].w - imageBitmap.width) / 2)
            px = padding
            py = 0

        // image too "rectangular", cut left - right
        } else {

            console.log('cut left - right')
            // calculate padding for new X position
            var cut = Math.floor((imageBitmap.width - resolutions[resolution].w) / 2)
            px = -cut
            py = 0

        }

        var posx = px
        var posy = py

        // draw bitmap
        inMemCtx.drawImage(imageBitmap, posx, posy)

        // if labels, draw them
        if(labels.length > 0) {
          labels.forEach((label) => {
            drawLabel(inMemCtx, label, posx, posy, hratio);
          });
        }

        // if captions, draw them
        if(captions.length > 0) {
          captions.forEach((caption) => {
            //console.log(caption.offsetLeft, caption.offsetTop)
            drawCaption(inMemCtx, caption, resolutions[resolution].w, resolutions[resolution].h, hratio);
          });
        }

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

    return { ttp, /*handleClick,*/ handleClick2 };
  },
};
</script>

<style>
</style>