import { ref } from 'vue'
import globals from '@/globals'
import { createFFmpeg, fetchFile } from "@ffmpeg/ffmpeg"
//import useStage from '@/modules/ngl/useStage'
import image from "@/assets/watermark.png"

export default function useRecorder() {

    const ipcRenderer = window.ipcRenderer

    /*const { getStage } = useStage()
    const stage = getStage()*/

    // convert watermark image into blob
    let watermark
    const base_image = new Image();
    base_image.src = image;
    base_image.onload = function() {
      var canvas = document.createElement('CANVAS');
      var ctx = canvas.getContext('2d');
      var dataURL;
      canvas.height = this.naturalHeight;
      canvas.width = this.naturalWidth;
      ctx.drawImage(this, 0, 0);
      dataURL = canvas.toDataURL();
      var url = dataURL;
      fetch(url).then(res => res.blob()).then(res => watermark = res)
      canvas.remove()
    };

    let recordedChunks = [];
    let resolution = ref(null)
    let platform = ref(null)
    let framerate = ref(null)
    let type = ref(null)

    let go_ahead = false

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

     ffmpeg.setLogger(({ tp, message }) => {
        if(message.indexOf('Uncaught') > -1) {
          ipcRenderer.send("open-error-dialog", { msg: `Memory error, please close the ${globals.videoHeader[type.value].header} window and try to render the video in lower resolution. If the problem persists, try reloading the application.` })
          ipcRenderer.send("status-close-videowin", { status: true })
        }
      });

    }

    const getStream = async (id, res, fr, tp, pf) => {

      go_ahead = true

      resolution.value = res
      framerate.value = fr
      type.value = tp
      platform.value = pf

      // without explicit width/height/frameRate bounds, Chromium's desktop capture
      // defaults to a resolution/rate unrelated to the requested one -- ffmpeg then
      // has to upscale that already-blurry source up to `res`/`fr` later, which is
      // the main cause of the soft, blocky look during motion (worst on fine detail
      // like label text). Ask for at least the target resolution/frame rate up front.
      // (getDisplayMedia + cursor:'never' was tried to also keep the OS cursor out of
      // the recording, but the cursor still showed up in testing, so back to this.)
      const constraints = {
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: id,
            minWidth: res,
            maxWidth: res,
            minHeight: 1,
            maxHeight: 4320,
            minFrameRate: fr,
            maxFrameRate: fr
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
      // MediaRecorder's default bitrate heuristic is tuned for real-time camera
      // streams, not desktop-capture content -- it under-allocates for motion,
      // which is the other half of the "resolution in movement" complaint. Give it
      // a generous, resolution/framerate-scaled target instead.
      const heightEstimate = res * 0.6
      const videoBitsPerSecond = Math.max(3000000, Math.round(res * heightEstimate * fr * 0.15))
      const options = { mimeType: "video/webm;codecs=h264", videoBitsPerSecond }
      let medR = new MediaRecorder(stream, options);

      // Register Event Handlers
      medR.ondataavailable = handleDataAvailable;
      medR.onstop = handleStop;

      return medR;
    }

    const handleDataAvailable = (e) => {
      //console.log(e.data);

      if(e.data.size === 0) go_ahead = false

      //console.log("video data available");
      recordedChunks.push(e.data);
    }

    // save data
    const handleStop = async (e) => {

      if(go_ahead) {

        const blob = new Blob(recordedChunks, { });

        // write recorded chunck from screen to memory in mp4 format
        ffmpeg.FS('writeFile', 'blob.mp4', await fetchFile(blob));

        await ffmpeg.run('-i', 'blob.mp4', '-c', 'copy', 'screen.mp4');

        var pixelRatio = window.devicePixelRatio
        let data
        let res_w, res_h, crop, v_crop
        if(type.value === 'low') {

          // write watermark to memory
          ffmpeg.FS('writeFile', `tmp.wm.png`, await fetchFile(watermark));

          // convert memory mp4 to output mp4
          // old recipe, no watermark
          //await ffmpeg.run('-i', 'screen.mp4', '-vf', `scale=${resolution.value}:-2`, '-c:v', 'libx264', '-r', `${framerate.value}`, 'output.mp4');
          // crop only for windows because it fails when pixelRatio is 2
          if(platform.value.isWindows) {
            res_w = resolution.value
            v_crop = 20
            res_h = (resolution.value / (screen.width / screen.height)) - v_crop
            crop = `crop=${res_w}:${res_h}:0:${v_crop}`
            await ffmpeg.run(
              '-i', 'screen.mp4', 
              '-i', `tmp.wm.png`,  
              '-filter_complex', 
              `[0:v]scale=${resolution.value}:-${pixelRatio},${crop}[video1];
              [1:v]format=rgba,colorchannelmixer=aa=0.2[logo1];
              [logo1][video1]scale2ref=oh*mdar:ih*0.15[logo2][video2];
              [video2][logo2]overlay=(main_w-overlay_w)-10:(main_h-overlay_h)-10`, 
              '-c:v', 'libx264', 
              '-r', `${framerate.value}`, 
              'output.mp4');
          } else {
            await ffmpeg.run(
              '-i', 'screen.mp4', 
              '-i', `tmp.wm.png`,  
              '-filter_complex', 
              `[0:v]scale=${resolution.value}:-${pixelRatio}[video1];
              [1:v]format=rgba,colorchannelmixer=aa=0.2[logo1];
              [logo1][video1]scale2ref=oh*mdar:ih*0.15[logo2][video2];
              [video2][logo2]overlay=(main_w-overlay_w)-10:(main_h-overlay_h)-10`, 
              '-c:v', 'libx264', 
              '-r', `${framerate.value}`, 
              'output.mp4');
            }
          // read output from memory
          data = ffmpeg.FS('readFile', 'output.mp4');

          // Delete files in MEMFS
          ffmpeg.FS('unlink', 'blob.mp4');
          ffmpeg.FS('unlink', 'screen.mp4');
          ffmpeg.FS('unlink', 'tmp.wm.png');
          ffmpeg.FS('unlink', 'output.mp4');

        } else if(type.value === 'gif') {

          // write watermark to memory
          ffmpeg.FS('writeFile', `tmp.wm.png`, await fetchFile(watermark));

          // convert memory mp4 to gif
          // old recipe, no watermark
          // await ffmpeg.run('-i', 'screen.mp4', '-vf', `scale=${resolution.value}:-1`, '-r', `${framerate.value}`, 'output.gif');
          if(platform.value.isWindows) {
            res_w = resolution.value
            v_crop = platform.value.isWindows ? 20 : 0
            res_h = (resolution.value / (screen.width / screen.height)) - v_crop
            crop = `crop=${res_w}:${res_h}:0:${v_crop}`
            await ffmpeg.run(
              '-i', 'screen.mp4', 
              '-i', `tmp.wm.png`,  
              '-filter_complex', 
              `[0:v]scale=${resolution.value}:-${pixelRatio},${crop}[video1];
              [1:v]format=rgba,colorchannelmixer=aa=0.2[logo1];
              [logo1][video1]scale2ref=oh*mdar:ih*0.2[logo2][video2];
              [video2][logo2]overlay=(main_w-overlay_w)-10:(main_h-overlay_h)-10`, 
              '-r', `${framerate.value}`, 
              'output.gif');
          } else {
            await ffmpeg.run(
              '-i', 'screen.mp4', 
              '-i', `tmp.wm.png`,  
              '-filter_complex', 
              `[0:v]scale=${resolution.value}:-${pixelRatio}[video1];
              [1:v]format=rgba,colorchannelmixer=aa=0.2[logo1];
              [logo1][video1]scale2ref=oh*mdar:ih*0.2[logo2][video2];
              [video2][logo2]overlay=(main_w-overlay_w)-10:(main_h-overlay_h)-10`, 
              '-r', `${framerate.value}`, 
              'output.gif');
          }
          // read output from memory
          data = ffmpeg.FS('readFile', 'output.gif');

          // Delete files in MEMFS----------------------------------
          ffmpeg.FS('unlink', 'blob.mp4');
          ffmpeg.FS('unlink', 'screen.mp4');
          ffmpeg.FS('unlink', 'tmp.wm.png');
          ffmpeg.FS('unlink', 'output.gif');

        }

        ipcRenderer.send('video-save', { data: data, type: type.value });

        data = null

        // clean buffer
        //if(platform.value.isMac) recordedChunks = [];
        recordedChunks = [];

      } else {
        ipcRenderer.send("open-warning-dialog", { msg: `Something wrong happened during the process of video generation, please close the ${globals.videoHeader[type.value].header} window and try it again.` })
        ipcRenderer.send("status-close-videowin", { status: true })
      } 

    }

    const drawLabel = (ctx, label, x0, y0, px, py, ratio) => {

      // if label not present in this frame, pass
      if(label.style.display === 'none') return;

      var pixelRatio = window.devicePixelRatio

      var font = parseInt(label.firstChild.style.fontSize, 10) * pixelRatio + 'px ' + label.firstChild.style.fontFamily
      //var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * ratio * pixelRatio
      var padding = parseInt(label.firstChild.style.padding.replace('px', '')) * 2 / pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // see that for the increasing of opacity problem:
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

      const xPadding = pixelRatio === 1 ? 0 : padding
      const yPadding = pixelRatio === 1 ? -2 : -padding/2

      // match the outline's alpha to the text's own current (possibly transition-
      // faded) alpha -- without this, strokeText draws with canvas's default opaque
      // black stroke style regardless of the fade, so the text's outline stays
      // fully visible through a fade while the background (which does set
      // fillStyle explicitly below) fades correctly
      const colorAlphaMatch = /rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*([\d.]+)\s*)?\)/.exec(label.firstChild.style.color)
      const textAlpha = (colorAlphaMatch && colorAlphaMatch[1] !== undefined) ? parseFloat(colorAlphaMatch[1]) : 1

      ctx.shadowColor = `rgba(0, 0, 0, ${textAlpha})`;
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeStyle = `rgba(0, 0, 0, ${textAlpha})`;
      //ctx.strokeText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
      ctx.strokeText(label.innerText, x + padding * ( pixelRatio / 2) + xPadding, y + parseInt(font, 10) + yPadding)
      ctx.fillStyle = label.firstChild.style.color;
      //ctx.fillText(label.innerText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2);
      ctx.fillText(label.innerText, x + padding * ( pixelRatio / 2) + xPadding, y + parseInt(font, 10) + yPadding);
    
    }

    /*const drawLabel = (ctx, label, px, py, ratio) => {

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
      var y = (y0 * ratio * pixelRatio)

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
  
    }*/

    /*const recalculatePositions = (cut, caption, y0, py, pixelRatio) => {

      let forceX = null
      let forceY = null

      //console.log(ratio)

      if(cut === 'v' && 
        (caption.classList.contains('caption-bl') ||
        caption.classList.contains('caption-br') ||
        caption.classList.contains('caption-bc'))) forceY = y0 + (py*2) / pixelRatio

      if(cut === 'v' && 
        (caption.classList.contains('caption-tl') ||
        caption.classList.contains('caption-tr') ||
        caption.classList.contains('caption-tc'))) forceY = 5

      return {
        x: forceX,
        y: forceY
      }
    }*/

    /*const calculatePositionsCaption = (caption, rh, rheight, rw, rwidth) => {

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

    }*/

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

    //const drawCaption = (ctx, caption, x0, y0, px, py, ratio, cut) => {
    const drawCaption = (ctx, caption, canvas, rw, rh, ratio) => {

      // if caption not present in this frame, pass
      if(caption.style.visibility === 'hidden') return;

      var pixelRatio = window.devicePixelRatio

      var font = parseInt(caption.style.fontSize, 10) * pixelRatio + 'px ' + caption.style.fontFamily
      var padding = parseInt(caption.style.padding.replace('px', '')) * ratio * pixelRatio

      ctx.font = font;
      ctx.textBaseline = "top";
      // see that for the increasing of opacity problem:
      // https://stackoverflow.com/questions/7895306/rgba-fillstyle-with-alpha-does-not-get-fully-opaque-if-applied-multiple-times
      ctx.fillStyle = caption.style.backgroundColor;

      //console.log(caption.style.backgroundColor)

      var width = ctx.measureText(caption.innerText).width / pixelRatio + padding;
      var rwidth = width * pixelRatio  
      //var height = ctx.measureText(caption.innerText).actualBoundingBoxAscent + ctx.measureText(caption.innerText).actualBoundingBoxDescent; 
      var rheight = parseInt(font, 10) * 2
      
      //var force = recalculatePositions(cut, caption, ctx, ratio, width, height)
      /*var force = recalculatePositions(cut, caption, y0, py, pixelRatio)
      
      var x = force.x ? force.x * pixelRatio : px + x0 * pixelRatio
      var y = force.y ? force.y * pixelRatio : py + y0 * pixelRatio*/
      
      var positions = calculatePositionsCaption(caption, rh, rheight*ratio, rw, rwidth*ratio)
      var x = positions.x/ratio
      var y = positions.y/ratio

      let stringText = caption.innerText

      if(ctx.measureText(caption.innerText).width > canvas.width/pixelRatio) x = 0

      ctx.fillRect(x, y, rwidth, rheight);

      ctx.shadowColor="black";
      ctx.shadowBlur=1;
      ctx.lineWidth=2;
      ctx.strokeText(stringText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2)
      ctx.fillStyle = caption.style.color;
      ctx.fillText(stringText, x + padding * ( pixelRatio / 2), y + parseInt(font, 10) / 2);

    }

    /*const drawCaption = (ctx, caption, rw, rh, ratio) => {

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

    }*/

    const getSiblings = (elm, withTextNodes) => {

      if( !elm || !elm.parentNode ) return
      
      let siblings = [...elm.parentNode[withTextNodes ? 'childNodes' : 'children']],
          idx = siblings.indexOf(elm);
      
      siblings.before = siblings.slice(0, idx)
      siblings.after = siblings.slice(idx + 1)
      
      return siblings

    }

    const saveRawFrame = async (w, h, frame) => {

      //console.log(w, h, frame)

      var canvas = document.querySelector("#stage #viewport canvas");
      var labels = getSiblings(canvas).after

      var viewport = document.querySelector("#stage #viewport");
      // Filtered to real caption elements only (useCaptions.js's own
      // classList.add('caption', 'caption-<position>') on every caption it
      // creates) -- a real regression found while investigating a separate
      // bug report: MolstarViewport.vue's own template now mounts <Legend>/
      // <KFActions> as siblings of #viewport too (Tools.vue action-parity
      // pass), and the Phase 5 debug frames overlay div was always an
      // unconditional sibling -- all three used to get swept up as "captions"
      // and fed into drawCaption() unfiltered, producing garbage output for
      // each (empty/undefined style properties, not a crash, just wrong).
      var captions = getSiblings(viewport).after.filter((el) => el.classList.contains('caption'))

      const cratio = canvas.width / canvas.height
      const resratio = w / h

      let hratio, wratio, inMemCanvas, inMemCtx, posx, posy, drawRatio, cut
      if(cratio >= resratio) {

        //console.log("cut left - right")

        cut = 'h'

        // horizontal proportion
        hratio = h / canvas.height

        // canvas width after applying ratio
        const newWidth = canvas.width*hratio

        // create canvas item in memory
        inMemCanvas = document.createElement("canvas");
        inMemCtx = inMemCanvas.getContext("2d");
        // scale canvas to desired resolution
        inMemCanvas.width = w;
        inMemCanvas.height = h;
        // scale memory canvas at the hratio calculated from original and desired weights
        // it scales the image in the canvas, so if not done in retina, it loses quality
        inMemCtx.scale(hratio, hratio)

        // calculate position in new canvas
        posx = ((w - newWidth) / 2) * (1/hratio)
        posy = 0

        drawRatio = hratio

      } else {
        
        //console.log("cut top - bottom")

        cut = 'v'

        // vertical proportion
        wratio = w / canvas.width

        // canvas width after applying ratio
        const newHeight = canvas.height*wratio

        // create canvas item in memory
        inMemCanvas = document.createElement("canvas");
        inMemCtx = inMemCanvas.getContext("2d");
        // scale canvas to desired resolution
        inMemCanvas.width = w;
        inMemCanvas.height = h;
        // scale memory canvas at the wratio calculated from original and desired weights
        // it scales the image in the canvas, so if not done in retina, it loses quality
        inMemCtx.scale(wratio, wratio)

        // calculate position in new canvas
        posx = 0
        posy = ((h - newHeight) / 2) * (1/wratio)

        drawRatio = wratio

      }

      // draw canvas to canvas memory
      inMemCtx.drawImage(canvas, posx, posy);

      // if labels, draw them
      if(labels.length > 0) {
        labels.forEach((label) => {
          drawLabel(inMemCtx, label, label.offsetLeft, label.offsetTop, posx, posy, drawRatio);
        });
      }

      // if captions, draw them
      if(captions.length > 0) {
        captions.forEach((caption) => {
          //drawCaption(inMemCtx, caption, caption.offsetLeft, caption.offsetTop, posx, posy, drawRatio, cut);
          drawCaption(inMemCtx, caption, canvas, w, h, drawRatio);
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
            // send to background (main process wraps it in a Buffer before writing to disk)
            ipcRenderer.send("save-image-hd", { fileName: fileName, buffer: reader.result, frame: frame });
            console.log(
              `Saving ${JSON.stringify({ fileName, size: blob.size })}`
            );
          }
        };
        reader.readAsArrayBuffer(blob);
      });

    }

    /*const saveRawFrame = async (w, h, frame) => {

      var canvas = document.querySelector("#stage #viewport canvas")
      var labels = getSiblings(canvas).after

      var viewport = document.querySelector("#stage #viewport");
      var captions = getSiblings(viewport).after

      var pixelRatio = window.devicePixelRatio

      // canvas ratio
      const cratio = canvas.width / canvas.height

      // height ratio (the one that will change)
      const hratio = h / canvas.height

      //console.log(`desired resolution: ${w}x${h}`)
      //console.log(`canvas size: ${canvas.width}x${canvas.height}` )

      // calculate zoom factor from desired resolution and canvas height:
      let factor
      if(h <= canvas.height) factor = 1
      else if(h > canvas.height && h <= canvas.height*2) factor = 2
      else if(h > canvas.height*2 && h <= canvas.height*3) factor = 3
      else if(h > canvas.height*3 && h <= canvas.height*4) factor = 4

      //console.log(`zoom factor: ${factor}, final screenshot resolution: ${canvas.width*factor}x${canvas.height*factor}`)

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
      inMemCanvas.width = w
      inMemCanvas.height = h

      // create imageBitmap resized according to desired scale
      var imageBitmap = await createImageBitmap(blob, 0, 0, Math.floor(canvas.width*factor/pixelRatio), Math.floor(canvas.height*factor/pixelRatio), { resizeWidth: h*cratio, resizeHeight: h })
      
      // create canvas context
      var inMemCtx = inMemCanvas.getContext("2d");

      // image too "squared", add blank to left - right
      let px
      if(imageBitmap.width < w) { 

          //console.log('add blank to left - right')

          // calculate padding for new X position
          var padding = Math.floor((w - imageBitmap.width) / 2)
          px = padding

      // image too "rectangular", cut left - right
      } else {

          //console.log('cut left - right')
          // calculate padding for new X position
          var cut = Math.floor((imageBitmap.width - w) / 2)
          px = -cut

      }

      var posx = px
      var posy = 0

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
          drawCaption(inMemCtx, caption, w, h, hratio);
        });
      }

      // convert canvas to blob and send to background as a png
      inMemCanvas.toBlob(function (blob) {
          // set name
          var fileName = `new-image-${frame}.png`;
          // create FileReader
          let reader = new FileReader();
          reader.onload = function () {
              if (reader.readyState == 2) {
                // send to background
                var buffer = Buffer.from(reader.result);
                //ipcRenderer.send("image-save", { path: fileName, buffer: buffer });
                ipcRenderer.send("save-image-hd", { fileName: fileName, buffer: buffer, frame: frame });
                console.log(
                  `Saving ${JSON.stringify({ fileName, size: blob.size })}`
                );
              }
          };
          reader.readAsArrayBuffer(blob);
      });

    }*/

    // produces a single solid-color frame at the export resolution, used to
    // replace HD export's unreliable first captured frame when the movie opens on
    // a fade in (see Viewport.vue's startsWithFadeIn -- that first frame should be
    // fully transparent/background-only anyway, so a genuinely blank frame is both
    // a fix and the visually correct content, rather than whatever NGL happened to
    // render before its state had fully settled).
    const createBlankFrame = (w, h, bg) => {
      return new Promise((resolve) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        // structureSettings stores bgColor as a bare hex string with no leading '#'
        // (e.g. 'f1f1f1') -- ffmpeg's color filter accepts that form as-is, but
        // Canvas's fillStyle silently ignores it as invalid and falls back to its
        // default (black) instead, which is why the blank frame came out black.
        ctx.fillStyle = /^[0-9a-f]{3,8}$/i.test(bg) ? `#${bg}` : bg
        ctx.fillRect(0, 0, w, h)
        canvas.toBlob(resolve, 'image/png')
      })
    }

    const generateHDVideo = async(arrayOfImages, w, h, bg, blankStart = false) => {

      type.value = 'hd'

      let i = 1
      let c
      // write to FFmpeg each png/blob
      for await (const item of arrayOfImages) {
        var blob = (i === 1 && blankStart) ? await createBlankFrame(w, h, bg) : new Blob([item], { type: "image/png" })
        // add zero-padding in order to fix the issue with the order of the images
        c = i.toString().padStart(5, '0')
        ffmpeg.FS('writeFile', `tmp.${c}.png`, await fetchFile(blob));
        i ++;
      }

      // write watermark to memory
      ffmpeg.FS('writeFile', `wm.png`, await fetchFile(watermark));

      // force framerate to 25 (for HD video it's fixed), adding custom size and background
      // bitrate set to 10BM, playing with this parameter, the quality increases / decreases
      // old recipe, no watermark & pattern_type
      /*await ffmpeg.run(
        '-framerate', '25', 
        '-pattern_type', 'glob', '-i', 'tmp.*.png', 
        '-filter_complex', `color=size=${w}x${h}:color=${bg} [bg]; [bg][0:v] overlay=shortest=1 [out]`, 
        '-map', '[out]', 
        '-c:a', 'copy',
        '-b:v', '10M',
        //, '-shortest', '-c:v', 'libx264'
        'out.mp4');*/

      try{

        await ffmpeg.run(
          '-framerate', '25', 
          '-i', 'tmp.%5d.png', 
          '-i', `wm.png`,  
          '-filter_complex', 
          `color=size=${w}x${h}:color=${bg} [bg]; 
          [bg][0:v] overlay=shortest=1 [video1];
          [1:v]format=rgba,colorchannelmixer=aa=0.2[logo1];
          [logo1][video1]scale2ref=oh*mdar:ih*0.15[logo2][video2];
          [video2][logo2]overlay=(main_w-overlay_w)-10:(main_h-overlay_h)-10 [out]`, 
          '-map', '[out]', 
          '-c:v', 'libx264',
          '-b:v', '20M',
          // theoretically better quality, but I'm not sure (and the weight increases)
          //'-crf', '10',
          'output.mp4');

        } catch (e) {

          console.error(e)
          ipcRenderer.send("open-error-dialog", { msg: `Memory error, please close the ${globals.videoHeader[type.value].header} window and try to render the video in lower resolution. If the problem persists, try reloading the application.` })
          ipcRenderer.send("status-close-videowin", { status: true })

          // clean memory
          for (let i = 1; i <= arrayOfImages.length; i ++) {
            c = i.toString().padStart(5, '0')
            await ffmpeg.FS('unlink', `tmp.${c}.png`);
          }
          ffmpeg.FS('unlink', 'wm.png');
          ffmpeg.FS('unlink', 'output.mp4');

          return
 
        }

      // read output and put it into a buffer for sending it to the background
      let data
      try{

        data = ffmpeg.FS('readFile', 'output.mp4');

      } catch (e) {

        //console.error(e)
        ipcRenderer.send("open-error-dialog", { msg: `Memory error, please close the ${globals.videoHeader[type.value].header} window and try to render the video in lower resolution. If the problem persists, try reloading the application.` })
        ipcRenderer.send("status-close-videowin", { status: true })

        // clean memory
        for (let i = 1; i <= arrayOfImages.length; i ++) {
          c = i.toString().padStart(5, '0')
          await ffmpeg.FS('unlink', `tmp.${c}.png`);
        }
        ffmpeg.FS('unlink', 'wm.png');
        ffmpeg.FS('unlink', 'output.mp4');

        return

      }

      // clean memory
      for (let i = 1; i <= arrayOfImages.length; i ++) {
        c = i.toString().padStart(5, '0')
        await ffmpeg.FS('unlink', `tmp.${c}.png`);
      }
      ffmpeg.FS('unlink', 'wm.png');
      ffmpeg.FS('unlink', 'output.mp4');

      // send to background
      ipcRenderer.send('video-save', { data: data, type: 'hd' })

    }

    return { 
      initFFmpeg,
      getStream,
      saveRawFrame,
      generateHDVideo
    }

}