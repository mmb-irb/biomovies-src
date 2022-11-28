<template>
  <!--<Button icon="fas fa-camera-retro" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick"  />-->
  <Button icon="fas fa-camera-retro" class="p-shadow-2" @click="handleClick" />
</template>

<script>
import { ref, computed } from 'vue';
//import globals from '@/globals'
//import structureStorage from '@/modules/structure/structureStorage'
//import useModals from '@/modules/common/useModals'
export default {
  props: ["stage"],
  setup(props) {
    const stage = ref(props.stage);

    const { ipcRenderer } = window.require("electron");

    const drawTextBG = (ctx, label, x0, y0, ratio) => {

      var font = label.firstChild.style.fontSize + ' ' + label.firstChild.style.fontFamily
      var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * ratio

      ctx.font = font;
      ctx.textBaseline = "top";
      // per un problema de no sé què dels píxels, a cada iteració augmenta la opacitat, mirar si hi ha ganes:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = label.firstChild.style.backgroundColor;

      var width = ctx.measureText(label.innerText).width;
      /*HD
      var x = x0 * (1/ratio) + width/2
      var y = y0 * (1/ratio) + padding*/

      var x = x0 + width * ratio + width/2
      var y = y0 + padding
      console.log(x, y, ratio)
      /*var x = x0 + width/2
      var y = y0 + padding*/
      ctx.fillRect(x, y, width + padding, parseInt(font, 10) + padding);

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(label.innerText, x + padding / 2, y + padding / 2);
      ctx.fillStyle = label.firstChild.style.color;
      ctx.fillText(label.innerText, x + padding / 2, y + padding / 2);
    }

    const handleClick = () => {
      console.log("take picture!!");

      var canvas = document.querySelector("#stage #viewport canvas");
      var label = canvas.nextElementSibling

      // ********************
      // si canvas.nextElementSibling existeix, vol dir que hi ha label (mirar què passa quan n'hi han més)
      // mirar si podem fer merge de canvs o context
      // ********************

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
        
        // horizontal / vertical proportion
        //const wratio = resolutions[resolution].w / canvas.width
        const hratio = resolutions[resolution].h / canvas.height

        const newWidth = canvas.width*hratio
        //newHeight = canvas.height*hratio

        /*console.log(resolutions[resolution].w, canvas.width, newWidth)
        console.log(resolutions[resolution].h, canvas.height, newHeight)
        console.log(wratio, hratio)*/

        /*console.log(resolutions[resolution].w / canvas.width)
        console.log(canvas.width)
        console.log(resolutions[resolution].w)*/

        // create canvas item in memory
        var inMemCanvas = document.createElement("canvas");
        var inMemCtx = inMemCanvas.getContext("2d");
        // scale canvas to desired resolution
        /*inMemCanvas.width = canvas.width * 2;
        inMemCanvas.height = canvas.height * 2;*/
        inMemCanvas.width = resolutions[resolution].w;
        inMemCanvas.height = resolutions[resolution].h;
        // scale memory canvas at the hratio calculated from original and desired weights
        // it scales the image in the canvas, so if not done in retina, it loses quality
        //inMemCtx.scale(2, 2)
        inMemCtx.scale(hratio, hratio)
        // draw canvas to canvas memory
        //inMemCtx.drawImage(canvas, 0, 0);

        // calculate position in new canvas
        const posx = (resolutions[resolution].w - newWidth) / 2
        const posy = 0
        // draw canvas to canvas memory
        inMemCtx.drawImage(canvas, posx, posy);

        // TODO: QUÈ FER QUAN TENIM MÉS D'UNA LABEL???
        if(label) {
          drawTextBG(inMemCtx, label, label.offsetLeft, label.offsetTop, hratio);
          // dona problemes d'opacitat
          //drawTextBG(inMemCtx, label, 900, 300, hratio);
          //drawTextBG(inMemCtx, label, 700, 450, hratio);
        }

        // depenent de ratio canvia la resta
        /*console.log(canvas.width / 2 - newWidth / 2)
        console.log(canvas.height / 2 - newHeight / 2)*/

        // centrat
        /*canvasContent.drawImage(image,
          canvas.width / 2 - image.width / 2,
          canvas.height / 2 - image.height / 2
        );*/

        inMemCanvas.toBlob(function (blob) {
          // set name
          var fileName = `new-image-${count}.png`;
          // create FileReader
          let reader = new FileReader();
          reader.onload = function () {
            if (reader.readyState == 2) {
              // send to background
              var buffer = new Buffer(reader.result);
              ipcRenderer.send("image-save", fileName, buffer);
              console.log(
                `Saving ${JSON.stringify({ fileName, size: blob.size })}`
              );
            }
          };
          reader.readAsArrayBuffer(blob);
        });

        if (count == 30) clearInterval(intervalID);
      }, 1000);
    };

    const ttp = "Take a picture of the representation";

    return { ttp, handleClick };
  },
};
</script>

<style>
</style>