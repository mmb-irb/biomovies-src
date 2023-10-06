<template>
  <LoaderProject v-if="loadingProject" :isTraj="is_traj" />
  <div id="main-container">
    <!--<Tools v-if="stageLoaded" />
    <Viewport :path="pdb_path" :isProject="is_project" :isTraj="is_traj" :isTemplate="is_temp" />
    <Controls v-if="stageLoaded && timelineLoaded" :isProject="is_project" :isTraj="is_traj" />
    <Timeline v-if="stageLoaded" :isProject="is_project" :isTraj="is_traj" />-->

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
                <Viewport :path="pdb_path" :isProject="is_project" :isTraj="is_traj" :isTemplate="is_temp" />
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
  
  <div id="status-bar">
    <div id="sb-tips">
      
    </div>
    <div id="sb-last-saved">
      Remember to save your project!
    </div>
    <div id="sb-version">v{{ pckg.version }}</div>
  </div>
  
</template>

<script>
import { inject, ref, computed, onMounted } from 'vue'
import Split from 'split.js'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import useStatusBar from '@/modules/statusbar/useStatusBar'
import Viewport from '@/components/representation/Viewport'
import Controls from '@/components/controls/Controls'
import Timeline from '@/components/timeline/Timeline'
import Tools from '@/components/representation/Tools'
import LoaderProject from '@/components/common/LoaderProject'
import ModalMeasurements from '@/components/representation/modals/ModalMeasurements'
import ModalLabels from '@/components/representation/modals/ModalLabels'
import ModalBlock from '@/components/representation/modals/ModalBlock'
export default {
  components: { Viewport, Tools, Controls, Timeline, LoaderProject, ModalMeasurements, ModalLabels, ModalBlock },
  props: ["path", "isProject", "isTraj", "isTemplate"],
  setup(props) {

    const ipcRenderer = window.ipcRenderer

    const { loading, /*timeline, getKeyframe, getKeyframeC, setKeyframe, setKeyframeC, setLoading, setStructureSettings*/ } = structureSettings()
    const { flags } = useFlags()
    const { getStage } = useStage()
    const { setMessage } = useStatusBar()

    const pckg = inject('$package')

    const MAX_TIMELINE_HEIGHT = 160

    const pdb_path = ref(props.path);
    const is_project = ref(props.isProject);
    const is_traj = ref(props.isTraj);
    const is_temp = ref(props.isTemplate);
    const first_resize = ref(false)

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)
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
    onMounted(() => {
      const stage = getStage()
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
          onDrag: (e) => {
            stage.handleResize()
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
          onDrag: (e) => {
            stage.handleResize()
            var ctrls_w = document.querySelector("#controls").clientWidth
            if(ctrls_w < 180) {
              document.querySelectorAll(".block-repr").forEach(item => item.style.visibility = 'hidden')
              if(document.querySelector(".controls-repr")) document.querySelector(".controls-repr").style.visibility = 'hidden'
              if(document.querySelector(".base-trj-controls")) document.querySelector(".base-trj-controls").style.visibility = 'hidden'
              if(document.querySelector(".controls-error")) document.querySelector(".controls-error ").style.display = 'block'
            } else {
              document.querySelectorAll(".block-repr").forEach(item => item.style.visibility = 'visible')
              if(document.querySelector(".controls-repr")) document.querySelector(".controls-repr").style.visibility = 'visible'
              if(document.querySelector(".base-trj-controls")) document.querySelector(".base-trj-controls").style.visibility = 'visible'
              if(document.querySelector(".controls-error")) document.querySelector(".controls-error ").style.display = 'none'
            }
          }
      })

      document.querySelector("#split-tml").addEventListener("mousedown", () => {
        //console.log('timeline clicked!!!')
        setMessage('timeline')
      });

      document.querySelector("#split-stg").addEventListener("mousedown", () => {
        //console.log('stage clicked!!!')
        setMessage('stage')
      });

      document.querySelector("#split-ctrl").addEventListener("mousedown", () => {
        //console.log('controls clicked!!!')
        setMessage('controls')
      });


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

    return { 
      loadingProject,
      pckg,
      pdb_path,
      is_project, is_traj, is_temp,
      stageLoaded, timelineLoaded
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
        background-repeat: no-repeat;
        background-position: 50%;
    }
    
    .gutter:hover { background-color: #606060!important; }

    .gutter.gutter-horizontal {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAeCAYAAADkftS9AAAAIklEQVQoU2M4c+bMfxAGAgYYmwGrIIiDjrELjpo5aiZeMwF+yNnOs5KSvgAAAABJRU5ErkJggg==');
        cursor: col-resize;
        background-color: #505050;
    }

    .gutter.gutter-vertical {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII=');
        cursor: row-resize;
        background-color: #505050;
    }

    #status-bar {
      width:100%; 
      height: 20px; 
      position:relative; 
      background:#363636;
      z-index: 1;
      display: flex;
      border-top: 1px solid #4e4e4e;
      justify-content: space-between;
    }

    #sb-tips {
      padding: 3px 20px;
      color:#fff;
      font-size:12px;
      width: 70%;
      text-align: left;
    }

    #sb-last-saved {
      color:#858585;
      padding: 1px 10px;
      font-size:14px;
      width: 15%;
      text-align: right;
    }

    #sb-version {
      font-size:14px;
      color:#858585;
      padding: 2px 10px;
      width: 15%;
      text-align: right;
    }
</style>