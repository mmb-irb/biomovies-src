<template>
<LoaderProject v-if="loadingProject" :isTraj="is_traj" />
  <div>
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

    <Splitter layout="vertical" style="height: 100vh">
      <SplitterPanel :size="85" :minSize="70">
          <Splitter>
              <!-- class="flex"??? -->
              <SplitterPanel class="" :size="75" :minSize="60">
                <!--<Tools v-if="stageLoaded" />-->
                <Viewport :path="pdb_path" :isProject="is_project" :isTraj="is_traj" :isTemplate="is_temp" />
              </SplitterPanel>
              <SplitterPanel class="" :size="25" :minSize="15">
                <Controls v-if="stageLoaded && timelineLoaded" :isProject="is_project" :isTraj="is_traj" />
              </SplitterPanel>
          </Splitter>
      </SplitterPanel>
      <SplitterPanel class="" :size="15" :minSize="10">
          <Timeline v-if="stageLoaded" :isProject="is_project" :isTraj="is_traj" />
      </SplitterPanel>
    </Splitter>

  </div>
</template>

<script>
import { /*inject,*/ ref, computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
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

</style>