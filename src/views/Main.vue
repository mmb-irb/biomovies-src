<template>
  <LoaderProject v-if="loadingProject" :isTraj="is_traj" />
  <div id="main-container">

    <ModalMeasurements v-if="stageLoaded" />
    <ModalLabels v-if="stageLoaded" />
    <ModalBlock />

    <CustomToast position="top-left" group="tl" />
    <CustomToast position="top-center" group="tc" />
    <CustomToast position="top-right" group="tr" />
    <CustomToast position="bottom-left" group="bl" />
    <CustomToast position="bottom-center" group="bc" />
    <CustomToast position="bottom-right" group="br" />

    <div class="split-h">
      <div id="split-top">
          <div class="split-v">
              <div id="split-stg">
                <Tools v-if="stageLoaded" />
                <component :is="ActiveViewport" :path="pdb_path" :isProject="is_project" :isTraj="is_traj" :isTemplate="is_temp" />
              </div>
              <div id="split-ctrl">
                <Controls v-if="stageLoaded && timelineLoaded" :isProject="is_project" :isTraj="is_traj" />
              </div>
          </div>
      </div>
      <div id="split-tml">
        <Timeline v-if="stageLoaded" :isProject="is_project" :isTraj="is_traj" />
      </div>
    </div>

  </div>

  <StatusBar v-if="stageLoaded" />
  
</template>

<script>
import { ref, computed, onMounted, defineAsyncComponent } from 'vue'
import Split from 'split.js'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import useStatusBar from '@/modules/statusbar/useStatusBar'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'
import Viewport from '@/components/representation/Viewport'
import StatusBar from '@/components/status/StatusBar'
import Controls from '@/components/controls/Controls'
import Timeline from '@/components/timeline/Timeline'
import Tools from '@/components/representation/Tools'
import LoaderProject from '@/components/common/LoaderProject'
import ModalMeasurements from '@/components/representation/modals/ModalMeasurements'
import ModalLabels from '@/components/representation/modals/ModalLabels'
import ModalBlock from '@/components/representation/modals/ModalBlock'
// Lazy -- keeps Molstar's whole module graph out of the app's normal boot path
// entirely (only loaded the moment the dev-only flag is actually flipped), rather
// than a static import pulling it into every launch regardless of whether it's ever
// used. Also sidesteps the exact category of dev-mode-only circular-import issue
// found and fixed during Phase 7c-ii-e's own testing -- unrelated code elsewhere
// mounting MolstarViewport.vue can no longer affect Main.vue's own module
// evaluation at all.
const MolstarViewport = defineAsyncComponent(() => import('@/components/representation/MolstarViewport'))

export default {
  components: { Viewport, MolstarViewport, Tools, Controls, Timeline, StatusBar, LoaderProject, ModalMeasurements, ModalLabels, ModalBlock },
  props: ["path", "isProject", "isTraj", "isTemplate"],
  setup(props) {

    const ipcRenderer = window.ipcRenderer

    const { loading, setProperty, getProperty, /* timeline, getKeyframe, getKeyframeC, setKeyframe, setKeyframeC, setLoading, setStructureSettings*/ } = structureSettings()
    const { flags, setFlagStatus } = useFlags()
    const { getStage } = useStage()
    const { changeTheme } = useStatusBar()
    // Phase 7c-i-a -- dev-only, see src/modules/molstar/devBackendFlag.js. Defaults
    // to the real Viewport.vue everywhere; only ever swaps when a developer flips
    // window.__setMolstarBackend(true) from DevTools.
    const { useMolstarBackend } = useDevBackendFlag()
    const ActiveViewport = computed(() => useMolstarBackend.value ? MolstarViewport : Viewport)

    const MAX_TIMELINE_HEIGHT = 160

    const pdb_path = ref(props.path);
    const is_project = ref(props.isProject);
    const is_traj = ref(props.isTraj);
    const is_temp = ref(props.isTemplate);
    const first_resize = ref(false)
    const has_letterboxing = ref(false)

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)
    const letterboxingEnabled = computed(() => flags.letterboxingEnabled)
    //const winsize = computed(() => { return { w: window.innerWidth, h: window.innerHeight }})

    // BACKGROUND LOG
    ipcRenderer.on("background-log", (log) => {
      console.warn('background log', log)
    })

    //const vmin = ref(window.innerHeight*.65)
    /*const vmin = reactive({
      value: window.innerHeight*.65
    })*/
    
    let instance_h, instance_v
    let stage = computed(() => stageLoaded.value ? getStage() : null)
    onMounted(() => {
      //stage = computed(() => { if(stageLoaded.value) return getStage() })
      //console.log(stage.value)
      // let currKF, currKFC
      //console.log(window.innerHeight)
      instance_h = Split(['#split-top', '#split-tml'], {
          // TODO: FIT SIZE TO 175 AT THE BEGINNING (CALCULATE VIA WINDOW SIZE)
          // TODO: WHEN RESIZE, PUT TO 175 IF ITS BIGGER (CALCULATE VIA WINDOW SIZE)
          sizes: [82, 18],
          // computed in vue????
          // ********************
          // TODO: TRY WITH ref() VARIABLE!!!!!
          // minSize: [window.innerHeight*.65, 0],
          minSize: [window.innerHeight*.65, 0],
          // update variable when window.resize
          // ********************
          //minSize: [Infinity, 0],
          // only reduces smallest block (in case unable to compute)
          maxSize: [Infinity, MAX_TIMELINE_HEIGHT],
          snapOffset: 10,
          //expandToMin: true,
          direction: 'vertical',
          gutterSize: 7,
          /*onDragStart: () => {
            currKF = getKeyframe()
            currKFC = getKeyframeC()
          },
          onDragEnd: (e) => {
            // e = sizes
            // console.log(e)
            // dirty trick for "resetting" the timeline after dragging splitter
            var ct = timeline.object.getTime()
            timeline.object.setTime(ct + 1)
            setTimeout(() => {
              timeline.object.setTime(ct)
              setKeyframe(currKF)
              setKeyframeC(currKFC)
            }, 1)
          },*/
          onDragStart: () => {
            if(letterboxingEnabled.value) {
              has_letterboxing.value = true
              setFlagStatus('letterboxingEnabled', false)
            } 
          },
          onDragEnd: (e) => {
            if(has_letterboxing.value) setFlagStatus('letterboxingEnabled', true)

            has_letterboxing.value = false
          },
          onDrag: (e) => {
            stage.value.handleResize()
          }
      })
      instance_v = Split(['#split-stg', '#split-ctrl'], {
          sizes: [80, 20],
          // computed in vue????
          minSize: [Infinity, 0],
          // only reduces smallest block (in case unable to compute)
          maxSize: [Infinity, 500],
          snapOffset: 20,
          direction: 'horizontal',
          gutterSize: 7,
          /*onDragEnd: (e) => {
            // e = sizes
            // console.log(e)
          },*/
          onDragStart: () => {
            if(letterboxingEnabled.value) {
              has_letterboxing.value = true
              setFlagStatus('letterboxingEnabled', false)
            } 
          },
          onDragEnd: (e) => {
            if(has_letterboxing.value) setFlagStatus('letterboxingEnabled', true)

            has_letterboxing.value = false
          },
          onDrag: (e) => {
            stage.value.handleResize()
            var ctrls_w = document.querySelector("#controls").clientWidth
            if(ctrls_w < 180) {
              document.querySelectorAll(".block-repr").forEach(item => item.style.visibility = 'hidden')
              document.querySelectorAll(".controls-message").forEach(item => item.style.visibility = 'hidden')
              if(document.querySelector(".controls-repr")) document.querySelector(".controls-repr").style.visibility = 'hidden'
              if(document.querySelector(".base-trj-controls")) document.querySelector(".base-trj-controls").style.visibility = 'hidden'
              if(document.querySelector(".controls-error")) document.querySelector(".controls-error ").style.display = 'block'
            } else {
              document.querySelectorAll(".block-repr").forEach(item => item.style.visibility = 'visible')
              document.querySelectorAll(".controls-message").forEach(item => item.style.visibility = 'visible')
              if(document.querySelector(".controls-repr")) document.querySelector(".controls-repr").style.visibility = 'visible'
              if(document.querySelector(".base-trj-controls")) document.querySelector(".base-trj-controls").style.visibility = 'visible'
              if(document.querySelector(".controls-error")) document.querySelector(".controls-error ").style.display = 'none'
            }
          }
      })

    })

    let new_h1, new_h2

    window.onresize = () => {
      // only first resizing!!! for the sake of having the whole timeline visible regardless of the resolution
      if(!first_resize.value && loadingProject.value) {

        new_h1 = 100 - (MAX_TIMELINE_HEIGHT/window.innerHeight)*100
        new_h2 = (MAX_TIMELINE_HEIGHT/window.innerHeight)*100

        // this if it's because sometimes it takes the size before resizing completely
        if(new_h1 >= 80) instance_h.setSizes([new_h1, new_h2])

        first_resize.value = true
      }

      // check that timeline will never be bigger than MAX_TIMELINE_HEIGHT
      if(document.querySelector("#split-tml") && (document.querySelector("#split-tml").offsetHeight > MAX_TIMELINE_HEIGHT)) {
        new_h1 = 100 - (MAX_TIMELINE_HEIGHT/window.innerHeight)*100
        new_h2 = (MAX_TIMELINE_HEIGHT/window.innerHeight)*100
        instance_h.setSizes([new_h1, new_h2])
      }

    }

    // calls from View menu

    ipcRenderer.on("view-stage", () => {
      instance_h.setSizes([100, 0])
      instance_v.setSizes([100, 0])
      stage.value.handleResize()
    });

    ipcRenderer.on("view-timeline", () => {
      instance_h.setSizes([82, 18])
      stage.value.handleResize()   
    });

    ipcRenderer.on("view-representations", () => {
      instance_v.setSizes([80, 20])
      stage.value.handleResize()   
    });

    // set tools 
    let tooling = ref(false)
    ipcRenderer.on("view-tools", () => {

      var vt = getProperty('viewTools')
      document.querySelector("#tools").style.display = vt ? 'none' : 'block'
      setProperty('viewTools', !vt)

      // control animation
      /*if(!tooling.value) {
        tooling.value = true
        var vt = getProperty('viewTools')
        // get translate classes
        var clss_in = vt ? 'leftTranslate' : 'rightTranslate'
        var clss_out = vt ? 'rightTranslate' : 'leftTranslate'
        // add / remove translate class
        document.querySelector("#tools").classList.add(clss_in)
        document.querySelector("#tools").classList.remove(clss_out)

        // modifiy variables after animation
        setTimeout(() => {
          setProperty('viewTools', !vt)
          tooling.value = false
          ipcRenderer.send("modify-menu-tools", { checked: !vt })
        }, 250);
      }*/
    });

    ipcRenderer.on("status-bar", (status) => {
      setProperty('statusBar', status)
      document.querySelector("#status-bar").style.display = status ? 'flex' : 'none'
      document.querySelector("#main-container").style.height =  status ? 'calc(100vh - 20px)' : '100%'
      const stg = getStage()
      stg.handleResize()
    });

    ipcRenderer.on("change-theme", () => {
      //const thm = getProperty('theme')
      changeTheme()      
    });

    return {
      loadingProject,
      pdb_path,
      is_project, is_traj, is_temp,
      stageLoaded, timelineLoaded,
      ActiveViewport
    }

  },
};
</script>

<style>

  #main-container {
    width:100%; 
    height:calc(100vh - 20px);
  }

  .split-v {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: row;
    }

    .split-h {
        width: 100%;
        height: 100%;
    }

    .gutter {
        position: relative;
        z-index: 3;
        background-repeat: no-repeat;
        background-position: 50%;
    }
    
    .gutter:hover { background-color: var(--gutter-hover)!important; }

    .gutter.gutter-horizontal {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAeCAYAAADkftS9AAAAIklEQVQoU2M4c+bMfxAGAgYYmwGrIIiDjrELjpo5aiZeMwF+yNnOs5KSvgAAAABJRU5ErkJggg==');
        cursor: col-resize;
        background-color: var(--gutter-color);
    }

    .gutter.gutter-vertical {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII=');
        cursor: row-resize;
        background-color: var(--gutter-color);
    }

</style>