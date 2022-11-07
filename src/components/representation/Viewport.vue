<template>
  <div id="stage">
    <!--<div id="viewport" :class="hasBg ? 'bg-viewport': ''">-->
    <div id="viewport"></div>
    <!--<video id="video-test"></video>-->

    <Legend  />
  </div>
  
</template>

<script>
import { ref, onMounted } from 'vue'
import globals from '@/globals'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import useRecorder from '@/modules/videos/useRecorder'
import mouseObserver from '@/modules/ngl/mouseObserver'
import Legend from '@/components/representation/Legend'
export default {
  components: { Legend },
  props: ["file", "path"],
  setup(props) {

    const { ipcRenderer } = window.require("electron");

    const { setFlagStatus } = useFlags()
    const { setCurrentRepresentation } = useRepresentations()
    const { setLoading } = structureSettings()
    const { getStream } = useRecorder()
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

    let mediaRecorder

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

      // THIS settingsRepr.first_name and '1' AS REPSENTATION ID ONLY WHEN WE OPEN NEW FILE
      const repr_name = settingsRepr.first_name
      const repr_id = '1'
      Promise.resolve(loadFileToStage(stage, blob, "pdb", "comp1", repr_name, repr_id)).then((ol) => {
        //console.log(ol.reprList);
        setFlagStatus('stageLoaded', true)

        stage.handleResize()

        setCurrentRepresentation(ol.reprList[0], repr_name)

        checkMouseSignals(stage)      

        /*const elem = document.querySelector("#viewport")
        let resizeObserver = new ResizeObserver((e) => {
          console.log(`${e[0].contentRect.width}px`, `${e[0].contentRect.height}px`);
          //document.querySelector("#viewport div canvas").style.width = `${e[0].contentRect.width}px`
          //document.querySelector("#viewport div canvas").style.height = `${e[0].contentRect.height}px`
          //stage.handleResize()
        });
        resizeObserver.observe(elem);*/

      })

    });
    
    // call to stage.handleResize() in any resize of the main window (full screen or common resize)
		window.addEventListener( "resize", () => {
      stage.handleResize()
    }, false ); 

    // when stage is full screen (recording low res video)
    ipcRenderer.on("full-screen", async (event, state) => {
      setLoading(true)
      if(state) {
        document.querySelector("#stage").style.width = "100%"
        document.querySelector("#stage").style.height = "100%"
      } else {
        document.querySelector("#stage").style.width = "75%"
        document.querySelector("#stage").style.height = "80%"
      }
      setTimeout(() => setLoading(false), 1000)
    });

    // when starting low res video recording
    ipcRenderer.on("start-record-low", async (event, id, compress) => {
      console.log("starting record!!!!")

      mediaRecorder = await getStream(id, compress);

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
  /*width:100%; 
  height:100%;*/
  /*background: #000; */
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