export default function useRecorder() {

    const { ipcRenderer } = window.require("electron");

    let recordedChunks = [];

    const getStream = async (id, compress) => {

        //console.log(id)
  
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
        const options = compress ? { mimeType: "video/webm;codecs=vp8" } : { mimeType: "video/webm;codecs=h264" }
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
  
        var buffer = Buffer.from(await blob.arrayBuffer());
  
        ipcRenderer.send('video-save', buffer);
  
        // clean buffer
        recordedChunks = [];
  
      };

    return { 
        getStream
    }

}