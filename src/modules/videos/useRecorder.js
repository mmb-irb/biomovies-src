import { ref } from 'vue'
import { createFFmpeg, fetchFile } from "@ffmpeg/ffmpeg"
//import structureSettings from '@/modules/structure/structureSettings'

export default function useRecorder() {

    const ipcRenderer = window.ipcRenderer

    //const { setProperty, getProperty } = structureSettings()

    let recordedChunks = [];
    let resolution = ref(null)
    let framerate = ref(null)
    let type = ref(null)

    const ffmpeg = createFFmpeg({ 
      // ************
      //log: true,
      // ************
      corePath: "ffmpeg_core_dist/ffmpeg-core.js"
    })

    const initFFmpeg = async() => {
      await ffmpeg.load();

      ffmpeg.setProgress(({ ratio }) => {
        if(!isNaN(ratio)) {
          ipcRenderer.send('progress-video', ratio*100);
        }
     })

    }

    const getStream = async (id, res, fr, tp) => {

      //console.log(id)

      resolution.value = res
      framerate.value = fr
      type.value = tp

      const constraints = {
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: id,
          },
        },
      };

      // Create a Stream
      var stream = await navigator.mediaDevices.getUserMedia(constraints);

      //console.log(stream);

      // ****************************
      // only for test purposes
      //const videoElement = document.getElementById("video-test");
      // Preview the source in a video element
      // videoElement.srcObject = stream;
      // videoElement.play();
      // ****************************

      // Create the Media Recorder object (vp8 is compressed codec)
      //const options = compress ? { mimeType: "video/webm;codecs=vp8" } : { mimeType: "video/webm;codecs=h264" }
      const options = { mimeType: "video/webm;codecs=h264" }
      let medR = new MediaRecorder(stream, options);

      // Register Event Handlers
      medR.ondataavailable = handleDataAvailable;
      medR.onstop = handleStop;

      return medR;
    }

    const handleDataAvailable = (e) => {
      console.log("video data available");
      recordedChunks.push(e.data);
    }

    // save data
    const handleStop = async (e) => {
      const blob = new Blob(recordedChunks, { });

      // write recorded chunck from screen to memory in mp4 format
      ffmpeg.FS('writeFile', 'blob.mp4', await fetchFile(blob));

      await ffmpeg.run('-i', 'blob.mp4', '-c', 'copy', 'screen.mp4');

      let data
      if(type.value === 'low') {

        // convert memory mp4 to output mp4
        await ffmpeg.run('-i', 'screen.mp4', '-vf', `scale=${resolution.value}:-2`, '-c:v', 'libx264', '-r', `${framerate.value}`, 'output.mp4');
        // read output from memory
        data = ffmpeg.FS('readFile', 'output.mp4');

        // Delete files in MEMFS
        ffmpeg.FS('unlink', 'blob.mp4');
        ffmpeg.FS('unlink', 'screen.mp4');
        ffmpeg.FS('unlink', 'output.mp4');

      } else if(type.value === 'gif') {

        // convert memory mp4 to gif
        await ffmpeg.run('-i', 'screen.mp4', '-vf', `scale=${resolution.value}:-1`, '-r', `${framerate.value}`, 'output.gif');
        // read output from memory
        data = ffmpeg.FS('readFile', 'output.gif');

        // Delete files in MEMFS
        ffmpeg.FS('unlink', 'blob.mp4');
        ffmpeg.FS('unlink', 'screen.mp4');
        ffmpeg.FS('unlink', 'output.gif');

      }

      ipcRenderer.send('video-save', { data: data, type: type.value });

      data = null

      // clean buffer
      recordedChunks = [];

    }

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

    const saveRawFrame = (w, h, frame) => {

      console.log(w, h, frame)

      var canvas = document.querySelector("#stage #viewport canvas");
      var labels = getSiblings(canvas).after

      var viewport = document.querySelector("#stage #viewport");
      var captions = getSiblings(viewport).after

      // horizontal proportion
      const hratio = h / canvas.height

      // canvas width after applying ratio
      const newWidth = canvas.width*hratio

      // create canvas item in memory
      var inMemCanvas = document.createElement("canvas");
      var inMemCtx = inMemCanvas.getContext("2d");
      // scale canvas to desired resolution
      inMemCanvas.width = w;
      inMemCanvas.height = h;
      // scale memory canvas at the hratio calculated from original and desired weights
      // it scales the image in the canvas, so if not done in retina, it loses quality
      inMemCtx.scale(hratio, hratio)

      // calculate position in new canvas
      const posx = ((w - newWidth) / 2) * (1/hratio)
      const posy = 0
      // draw canvas to canvas memory
      inMemCtx.drawImage(canvas, posx, posy);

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
        var fileName = `new-image-${frame}.png`;
        // create FileReader
        let reader = new FileReader();
        reader.onload = function () {
          if (reader.readyState == 2) {
            // send to background
            var buffer = Buffer.from(reader.result);
            ipcRenderer.send("save-image-hd", { fileName: fileName, buffer: buffer, frame: frame });
            console.log(
              `Saving ${JSON.stringify({ fileName, size: blob.size })}`
            );
          }
        };
        reader.readAsArrayBuffer(blob);
      });

      /*console.log("take picture!!");

      var canvas = document.querySelector("#stage #viewport canvas");
      var labels = getSiblings(canvas).after

      var viewport = document.querySelector("#stage #viewport");
      var captions = getSiblings(viewport).after

      let count = 0;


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
        inMemCtx.lineWidth = 1;
        //inMemCtx.strokeStyle="#FF0000";
        //inMemCtx.strokeRect(posx, posy, canvas.width, canvas.height);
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
        });*/

    }

    return { 
      initFFmpeg,
      getStream,
      saveRawFrame
    }

}