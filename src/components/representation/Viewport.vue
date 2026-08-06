<template>
  <div id="stage">
    <LetterboxingMattes v-if="loadLetterBoxing" />
    <div id="viewport"></div>
    <Legend />
    <KFActions v-if="stageLoaded" />
  </div>
</template>

<script>
import { computed, ref, onMounted, inject } from 'vue'
import globals from '@/globals'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import useRepresentations from '@/modules/representations/useRepresentations'
import useCaptions from '@/modules/captions/useCaptions'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import useStructureHistory from '@/modules/structure/useStructureHistory'
import useRecorder from '@/modules/videos/useRecorder'
import mouseObserver from '@/modules/ngl/mouseObserver'
import mouseControls from '@/modules/ngl/mouseControls'
import Legend from '@/components/representation/Legend'
import KFActions from '@/components/representation/KFActions'
import LetterboxingMattes from '@/components/representation/LetterboxingMattes'
export default {
  components: { Legend, KFActions, LetterboxingMattes },
  props: [/*"file", */"path", "isProject", "isTraj", "isTemplate"],
  setup(props) {

    const ipcRenderer = window.ipcRenderer

    const { flags, setFlagStatus } = useFlags()
    const { setCurrentRepresentation } = useRepresentations()
    const { drawCaptions } = useCaptions()
    const { setLoading, getProperty } = structureSettings()
    const { getAllCaptions, getFirstClip, getFirstRepresentation, getLastKeyframe, checkTimer, getTransitionTypes } = structureStorage()

    // true if the timeline's very first moment (t=0) is a transition whose "real"
    // clip side computes to fully transparent -- i.e. the movie opens on a fade in.
    // HD export's first captured frame is unreliable (see the "jumping labels"/
    // forceSetTime history around this), so when this is the case we replace it
    // with a genuinely blank frame instead of whatever NGL happened to render.
    const startsWithFadeIn = () => {
      const moment = checkTimer(0)
      if(moment.type !== 'kf' || !moment.representation.includes('trans')) return false
      const type = moment.frame.match(globals.timeline.kf_type_regex)[1]
      const opacity_kf = type == 1 ? { init: 1, end: 0 } : { init: 0, end: 1 }
      const clipEntry = getTransitionTypes(moment.representation).find(o => !o.id.includes('dist') && !o.id.includes('angle'))
      if(!clipEntry) return false
      const clipType = clipEntry.initial ? 'init' : 'end'
      return (clipEntry.opacity * opacity_kf[clipType]) === 0
    }
    const { undo, redo } = useStructureHistory()
    const { getStream, initFFmpeg, generateHDVideo } = useRecorder()
    const { checkMouseSignals, getDistance, getAngle, addNewLabel, selectAtom } = mouseObserver()
    const { disableClickPick/*, redefineClickPick*/ } = mouseControls()
    const { createStage } = useStage();
    const { loadFileToStage } = useComponents();

    const $router = inject('$router')

    const stageLoaded = computed(() => flags.stageLoaded)

    const settingsRepr = globals.representations
    const pdb_path = ref(props.path)
    let isProject = ref()
    let isTraj = ref()
    let isTemplate = ref()
    let loadLetterBoxing = ref(false)

    let blob
    let mediaRecorder
    let stage
    let platform = ref(null)

    setFlagStatus('stageLoaded', false)

    console.log('loading Viewport')

    onMounted(async() => {

      platform.value = await ipcRenderer.invoke('platform')

      isProject.value = props.isProject
      isTraj.value = props.isTraj
      isTemplate.value = props.isTemplate

      console.log(`VIEWPORT??? isProject: ${isProject.value}, ${typeof isProject.value}`)
      stage = createStage("viewport");

      let extension
      try {
          console.log(pdb_path.value)
          // send  / on in one instruction
          const content = await ipcRenderer.invoke('file-content', pdb_path.value);
          extension = pdb_path.value.split('.').pop()
          blob = new Blob([content], { type: "text/plain" });
      } catch(error) {
          console.error(`Could not open file: ${error.message}`)
          window.alert(`Could not open file: ${error.message}`)
          $router.push({ name: 'Home' })
          return
      }

      // CHECK IF OPEN PROJECT AND PASS JSON DATA?
      // THIS settingsRepr.first_name and '1' AS REPRESENTATION ID ONLY WHEN WE OPEN NEW FILE
      // ************
      // això està fataaaaaaal!!!!!!!
      // ************
      let repr_name = settingsRepr.first_name
      let repr_id = '1'
      if(isProject.value == "true") {
        // get first from representations
        repr_name = getFirstClip()
        // get first from representations[repr_name].list
        repr_id = getFirstRepresentation().match(globals.timeline.rr_regex)[2]
      } 
      Promise.resolve(loadFileToStage(stage, blob, extension, "comp1", repr_name, repr_id, isProject.value, isTraj.value, isTemplate.value)).then((ol) => {
        //console.log(ol.reprList);
        setFlagStatus('stageLoaded', true)

        //stage.handleResize()

        setCurrentRepresentation(ol.reprList[0], repr_name)

        checkMouseSignals(stage)

        // distances
        disableClickPick(stage)
        // get distance between two atoms
        stage.mouseControls.add('clickPick+left', (stage, pickingProxy) => {
          if(flags.selectingAtom) selectAtom(stage, pickingProxy)
          else getDistance(stage, pickingProxy)
        })
        // get angle between three atoms
        stage.mouseControls.add('clickPick+right-ctrl', (stage, pickingProxy) => getAngle(stage, pickingProxy))
        // add label to an atom
        stage.mouseControls.add('clickPick+left-alt', (stage, pickingProxy) => addNewLabel(stage, pickingProxy))

        loadLetterBoxing.value = true

      })

      // CAPTIONS
      const captions = getAllCaptions()
      if(captions.length > 0) drawCaptions(captions)

      // FFPMEG
      await initFFmpeg()

      // be sure that tools are always inside stage and there is not overlapping with timeline
      const checkStageSize = () => {
        const stageEl = document.querySelector("#stage")
        const toolsEl = document.querySelector("#tools")
        // #tools can still be unmounted when this fires -- the observer callback
        // runs on the browser's own schedule, not Vue's, so it can land before
        // Tools has mounted (timing depends on how fast the trajectory format
        // loads, which is why this only showed up with some formats and not others)
        if(stageEl && toolsEl){
          let stgh = stageEl.clientHeight
          let tpos = toolsEl.offsetTop
          let th = toolsEl.clientHeight
          if((stgh - th) < tpos) toolsEl.style.top = `${stgh - th}px`
        }
      }
      new ResizeObserver(checkStageSize).observe(document.querySelector("#stage"))

    });

    // call to stage.handleResize() in any resize of the main window (full screen or common resize)
    const resizeHandler = () => {
      stage.handleResize()
    }
    window.addEventListener("resize", resizeHandler, false);

    // fixing bug when mouseup out of the handler
    const grabHandler = () =>  document.querySelector("#handler").style.cursor = 'grab'
    window.addEventListener('mouseup', grabHandler)

    let old_stg_w, old_top_h

    // when stage is full screen (recording low res video)
    ipcRenderer.on("full-screen", async (state) => {
      setLoading(true)
      /*if(state) {
        document.querySelector("#stage").style.width = "100%"
        document.querySelector("#stage").style.height = "100%"
        document.querySelector("#stage").style.cursor = "none"
      } else {
        document.querySelector("#stage").style.width = "75%"
        document.querySelector("#stage").style.height = "80%"
        document.querySelector("#stage").style.cursor = "default"
      }*/
      if(state) {
        document.querySelectorAll(".gutter").forEach(item => item.style.display = 'none')
        document.querySelector("#split-ctrl").style.display = 'none'
        document.querySelector("#split-tml").style.display = 'none'
        old_stg_w = document.querySelector("#split-stg").style.width
        document.querySelector("#split-stg").style.width = '100%'
        old_top_h = document.querySelector("#split-top").style.height
        document.querySelector("#split-top").style.height = '100%'
        document.querySelector("#status-bar").style.display = 'none'
        document.querySelector("#main-container").style.height = '100%'
      } else {
        document.querySelectorAll(".gutter").forEach(item => item.style.display = 'block')
        document.querySelector("#split-ctrl").style.display = 'block'
        document.querySelector("#split-tml").style.display = 'block'
        document.querySelector("#split-stg").style.width = old_stg_w
        document.querySelector("#split-top").style.height = old_top_h
        document.querySelector("#status-bar").style.display = 'flex'
        document.querySelector("#main-container").style.height = 'calc(100vh - 20px)'

        mediaRecorder = null

      }
      setTimeout(() => setLoading(false), 1000)
    });

    // when starting low res video recording
    ipcRenderer.on("start-record-low", async (id, resolution, framerate, type) => {
      console.log(`starting record of a ${type} at ${resolution} & ${framerate}!!!!`)

      mediaRecorder = await getStream(id, resolution, framerate, type, platform.value);

      mediaRecorder.start();

    });

    // when stopping low res video recording
    ipcRenderer.on("stop-record-low", async () => {
      console.log("stopping low-res record!!!!")

      mediaRecorder.stop();

      mediaRecorder = null
     
    });

    // when stopping low res video recording
    ipcRenderer.on("stop-record-hd", async () => {
      console.log("stopping HD record!!!!")
     
    });

    // send to the main process the total timeline length (to calculate progress in video window)
    ipcRenderer.on("query-timeline-lenght", async () => {
      ipcRenderer.send('answer-timeline-length', getLastKeyframe());
    });

    ipcRenderer.on("hd-raw-images", async (arrayOfImages, w, h) => {

      generateHDVideo(arrayOfImages, w, h, getProperty('bgColor'), startsWithFadeIn())

    });

    ipcRenderer.on("undo", () => undo(stage));

    ipcRenderer.on("redo", () => redo(stage));

    ipcRenderer.on("project-close", () => {

      // clean all the conflicting channels in order to avoid call them multiple times
      ipcRenderer.removeAllListeners("project-close")
      ipcRenderer.removeAllListeners("file-open")
      ipcRenderer.removeAllListeners("get-saved-status")
      ipcRenderer.removeAllListeners("get-project-data")
      ipcRenderer.removeAllListeners("get-template-data")
      ipcRenderer.removeAllListeners("undo")
      ipcRenderer.removeAllListeners("redo")
      ipcRenderer.removeAllListeners("shortcut")
      ipcRenderer.removeAllListeners("full-screen")
      ipcRenderer.removeAllListeners("file-path")
      ipcRenderer.removeAllListeners("reset-timeline")
      ipcRenderer.removeAllListeners("stop-play-timeline")
      ipcRenderer.removeAllListeners("start-record-low")
      ipcRenderer.removeAllListeners("stop-record-low")
      ipcRenderer.removeAllListeners("stop-record-low-timeline")
      ipcRenderer.removeAllListeners("start-play-timeline")
      ipcRenderer.removeAllListeners("start-record-hd")
      ipcRenderer.removeAllListeners("stop-record-hd")
      ipcRenderer.removeAllListeners("record-hd")
      ipcRenderer.removeAllListeners("start-hd-video-generation")
      ipcRenderer.removeAllListeners("hd-raw-images")
      ipcRenderer.removeAllListeners("query-timeline-lenght")
      ipcRenderer.removeAllListeners("progress-video")
      ipcRenderer.removeAllListeners("progress-rendering")
      ipcRenderer.removeAllListeners("traj-range")
      ipcRenderer.removeAllListeners("background-log")
      ipcRenderer.removeAllListeners("notify-updates")
      ipcRenderer.removeAllListeners("change-theme")
      ipcRenderer.removeAllListeners("modify-menu-theme")
      ipcRenderer.removeAllListeners("status-bar")
      ipcRenderer.removeAllListeners("view-stage")
      ipcRenderer.removeAllListeners("view-timeline")
      ipcRenderer.removeAllListeners("view-representations")
      ipcRenderer.removeAllListeners("view-tools")
      //ipcRenderer.removeAllListeners("traj-content")

      mediaRecorder = null

      window.removeEventListener('mouseup', grabHandler)
      window.removeEventListener('resize', resizeHandler)

      //console.warn("CLOSING PROJECT")
      setLoading(true)
      $router.push({ name: 'Home', params: { closing: true } }) 
    });

    return { stageLoaded, loadLetterBoxing }

  },
};
</script>

<style>

#stage {
  /*position:absolute; 
  left:0; 
  top:0; 
  width:75%; 
  height:80%; 
  z-index:10;*/
  position: relative;
  width: 100%;
  height: 100%;
}
#viewport {
  width: 100%;
  height: 100%;
}
#viewport div canvas {
  background: transparent !important;
}

</style>