<template>
  <LoaderProject v-if="loadingProject" :isTraj="is_traj" />
  <div style="width:100%; height:100%;">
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
        <!--timeline-->
        <Timeline v-if="stageLoaded" :isProject="is_project" :isTraj="is_traj" />
      </div>
    </div>

  </div>
</template>

<script>
import { /*inject,*/ ref, computed, onMounted } from 'vue'
import Split from 'split.js'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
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

    const { loading, timeline, getKeyframe, getKeyframeC, setKeyframe, setKeyframeC/*, setLoading, setStructureSettings*/ } = structureSettings()
    const { flags } = useFlags()
    const { getStage } = useStage()

    const pdb_path = ref(props.path);
    const is_project = ref(props.isProject);
    const is_traj = ref(props.isTraj);
    const is_temp = ref(props.isTemplate);

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)
    //const winsize = computed(() => { return { w: window.innerWidth, h: window.innerHeight }})

    // BACKGROUND LOG
    ipcRenderer.on("background-log", (log) => {
      console.warn('background log', log)
    })

    onMounted(() => {
      const stage = getStage()
      let currKF, currKFC
      var instance_h = Split(['#split-top', '#split-tml'], {
          sizes: [82, 18],
          // computed in vue????
          minSize: [Infinity, 0],
          // only reduces smallest block (in case unable to compute)
          maxSize: [Infinity, 175],
          snapOffset: 0,
          //expandToMin: true,
          direction: 'vertical',
          gutterSize: 7,
          onDragStart: () => {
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
          },
          onDrag: (e) => {
            stage.handleResize()
          }
      })
      var instance_v = Split(['#split-stg', '#split-ctrl'], {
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
    })

    return { 
      loadingProject,
      pdb_path,
      is_project, is_traj, is_temp,
      stageLoaded, timelineLoaded
    }

  },
};
</script>

<style>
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
    
    .gutter:hover { background-color: #5e5e5e!important; }

    .gutter.gutter-horizontal {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAeCAYAAADkftS9AAAAIklEQVQoU2M4c+bMfxAGAgYYmwGrIIiDjrELjpo5aiZeMwF+yNnOs5KSvgAAAABJRU5ErkJggg==');
        cursor: col-resize;
        background-color: #3e3e3e;
    }

    .gutter.gutter-vertical {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII=');
        cursor: row-resize;
        background-color: #404040;
    }
</style>