<template>
<!--<LoaderProject v-if="loadingProject" :isTraj="is_traj" />-->
  <div style="width:100%; height:100%">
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
      <div id="split-0">
          <div class="split-v">
              <div id="split-2">
                <!--viewport-->
                <Tools v-if="stageLoaded" />
                <Viewport :path="pdb_path" :isProject="is_project" :isTraj="is_traj" :isTemplate="is_temp" />
              </div>
              <div id="split-3" style="background-color: #555; overflow-y: scroll;">
                <!--controls-->
                <Controls v-if="stageLoaded && timelineLoaded" :isProject="is_project" :isTraj="is_traj" />
              </div>
          </div>
      </div>
      <div id="split-1" style="background-color: #ccc;">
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

    const { loading/*, setLoading, setStructureSettings*/ } = structureSettings()
    const { flags } = useFlags()
    const { getStage } = useStage()

    const pdb_path = ref(props.path);
    const is_project = ref(props.isProject);
    const is_traj = ref(props.isTraj);
    const is_temp = ref(props.isTemplate);

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)

    // BACKGROUND LOG
    ipcRenderer.on("background-log", (log) => {
      console.warn('background log', log)
    })

    onMounted(() => {
      const stage = getStage()
      var instance_h = Split(['#split-0', '#split-1'], {
          sizes: [80, 20],
          // computed in vue????
          minSize: [window.innerHeight*.65, 0],
          // only reduces smallest block (in case unable to compute)
          maxSize: [Infinity, 180],
          direction: 'vertical',
          gutterSize: 7,
          onDragEnd: (e) => {
            // e = sizes
            // console.log(e)
          },
          onDrag: (e) => {
            stage.handleResize()
          }
      })
      var instance_v = Split(['#split-2', '#split-3'], {
          sizes: [80, 20],
          // computed in vue????
          minSize: [window.innerWidth*.65, 0],
          // only reduces smallest block (in case unable to compute)
          maxSize: [Infinity, 500],
          direction: 'horizontal',
          gutterSize: 7,
          onDragEnd: (e) => {
            // e = sizes
            // console.log(e)
          },
          onDrag: (e) => {
            stage.handleResize()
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
        background-color: #f00;
        background-repeat: no-repeat;
        background-position: 50%;
    }

    .gutter.gutter-horizontal {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAeCAYAAADkftS9AAAAIklEQVQoU2M4c+bMfxAGAgYYmwGrIIiDjrELjpo5aiZeMwF+yNnOs5KSvgAAAABJRU5ErkJggg==');
        cursor: col-resize;
    }

    .gutter.gutter-vertical {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII=');
        cursor: row-resize;
    }
</style>