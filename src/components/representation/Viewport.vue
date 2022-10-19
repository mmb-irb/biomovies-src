<template>
  <div id="stage">
    <!--<div id="viewport" :class="hasBg ? 'bg-viewport': ''">-->
    <div id="viewport"></div>
    <!--<video id="video-test"></video>-->
  </div>
</template>

<script>
import { ref, onMounted } from 'vue'
import globals from '@/globals'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import useRepresentations from '@/modules/representations/useRepresentations'
import mouseObserver from '@/modules/ngl/mouseObserver'


//import { MouseActions } from "ngl"



export default {
  props: ["file", "path"],
  setup(props) {

    const { ipcRenderer } = window.require("electron");

    const { setFlagStatus } = useFlags()
    const { setCurrentRepresentation } = useRepresentations()
    const { checkMouseSignals } = mouseObserver()

    const settingsRepr = globals.representations

    const pdb_path = ref(props.path);
    //const pdb_file = ref(props.file);

    //console.log(pdb_file)

    const { createStage } = useStage();
    const { loadFileToStage } = useComponents();

    // *****************
    let blob
    
    //const blob = new Blob([pdb_file.value], { type: "text/plain" });
    // *****************

    let stage

    setFlagStatus('stageLoaded', false)

    //const array_promises = [];

    /*const getBlob = async () => {
      ipcRenderer.send('file-content', pdb_path.value);
      ipcRenderer.invoke('file-content', (event, content) => {
        blob = new Blob([content], { type: "text/plain" });
        console.log(blob)
      });
    }*/

    onMounted(async() => {
      stage = createStage("viewport");

        //////////////////////////////7
      // DEFINIR PER AQUÍ ALGUN FLAG QUE NO PERMETI ACTIVAR LES TOOLS FINS QUE TOT ESTIGUI CARREGAT
      // MIRAR stageLoaded A 3DRS
      //////////////////////////////

      /*array_promises.push(loadFileToStage(stage, blob, "pdb", "id"));

      Promise.all(array_promises).then(function (ol) {
        console.log(ol);
      });*/

      //await ipcRenderer.send('file-content', pdb_path.value);
      //await getBlob()

      await (async () => {
          // send  / on in one instruction
          const content = await ipcRenderer.invoke('file-content', pdb_path.value);
          blob = new Blob([content], { type: "text/plain" });
      })();

      //console.log(blob)

      //blob = new Blob([pdb_file.value], { type: "text/plain" });

      Promise.resolve(loadFileToStage(stage, blob, "pdb", "comp1", settingsRepr.first_name)).then((ol) => {
        //console.log(ol.reprList);
        setFlagStatus('stageLoaded', true)

        stage.handleResize()

        setCurrentRepresentation(ol.reprList[0])

        checkMouseSignals(stage)

        /*stage.mouseControls.clear()
        //stage.mouseControls.remove( "scroll" )
        //stage.mouseControls.remove( "drag-*" )
        setTimeout(() => {
          stage.mouseControls.add( "scroll", MouseActions.zoomScroll )
          stage.mouseControls.add("drag-left", MouseActions.rotateDrag);
          stage.mouseControls.add("drag-right", MouseActions.panDrag);
        }, 2000);*/        

      })
    });

    // RECORD VIDEO

    let mediaRecorder;
    let recordedChunks = [];

    // save data chunks
    const handleDataAvailable = (e) => {
      console.log("video data available");
      recordedChunks.push(e.data);
    };

    // save data
    const handleStop = async (e) => {
      const blob = new Blob(recordedChunks, {
        //type: 'video/webm; codecs=vp9'
        type: 'video/mp4; codecs="avc1.4d002a"',
      });

      var buffer = Buffer.from(await blob.arrayBuffer());

      ipcRenderer.send('video-save', buffer);

      // clean buffer
      recordedChunks = [];

    };

    // create video stream
    const getStream = async (id) => {

      console.log(id)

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

      // Create the Media Recorder object
      const options = { mimeType: "video/webm; codecs=vp9" };
      //const options = { mimeType: 'video/mp4; codecs="avc1.4d002a"' };
      let medR = new MediaRecorder(stream, options);

      // Register Event Handlers
      medR.ondataavailable = handleDataAvailable;
      medR.onstop = handleStop;

      return medR;
    }

    // when main window is resized
    ipcRenderer.on("main-win-resize", async (event, sz) => {
      stage.handleResize()
    });

    // when stage is full screen (recording low res video)
    // TODO: SCALE WHEN RESIZE
    // let orientationFS
    ipcRenderer.on("full-screen", async (event, state) => {
      stage.handleResize()
      if(state) {
        //orientationFS = stage.viewerControls.getOrientation()
        //console.log(stage.viewerControls.getOrientation().elements)
        document.querySelector("#stage").style.width = "100%"
        document.querySelector("#stage").style.height = "100%"
        //console.log(stage.viewerControls.getOrientation().elements)
      } else {
        document.querySelector("#stage").style.width = "75%"
        document.querySelector("#stage").style.height = "80%"
        //stage.animationControls.orient(orientationFS.elements, 0);
      }
    });

    // when starting low res video recording
    ipcRenderer.on("start-record-low", async (event, id) => {
      console.log("starting record!!!!")

      mediaRecorder = await getStream(id);

      mediaRecorder.start();
     
    });

    // when stopping low res video recording
    ipcRenderer.on("stop-record-low", async (event) => {
      console.log("stoping record!!!!")

      mediaRecorder.stop();
     
    });

  },
};
</script>

<style>
#stage {
  position:absolute; 
  left:0; 
  top:0; 
  width:75%; 
  height:80%; 
  z-index:10;
  /*background: #f1f1f1; */
}
#viewport {
  width: 100%;
  height: 100%;
  background-color: #f1f1f1;
}
.bg-viewport {
  background-size: 20% auto;
  background-repeat: no-repeat;
  /*background-image: url("~@/assets/img/logo_alpha.png");*/
  background-position: bottom right;
}
#viewport div canvas {
  background: transparent !important;
}

#video-test { width: 200px; height: 200px; z-index:100; background: #000; position: absolute; right:0; top:0}
</style>