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
    });

    const initFFmpeg = async() => {
      await ffmpeg.load();

      ffmpeg.setProgress(({ ratio }) => {
        if(!isNaN(ratio)) {
          ipcRenderer.send('progress-video', ratio*100);
        }
     }); 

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
    };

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

    };

    return { 
      initFFmpeg,
      getStream
    }

}