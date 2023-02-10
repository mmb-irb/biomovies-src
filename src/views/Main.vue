<template>
<LoaderProject v-if="loadingProject" />
  <div>
    <Tools v-if="stageLoaded" />
    <Viewport :path="pdb_path" :isProject="is_project" />
    <Controls v-if="stageLoaded && timelineLoaded" :isProject="is_project" />
    <Timeline v-if="stageLoaded" :isProject="is_project" />

    <ModalMeasurements v-if="stageLoaded" />
    <ModalLabels v-if="stageLoaded" />

    <CustomToast position="top-left" group="tl" />
    <CustomToast position="top-right" group="tr" />
    <CustomToast position="bottom-left" group="bl" />
    <CustomToast position="bottom-center" group="bc" />
    <CustomToast position="bottom-right" group="br" />

    <!--<Splitter layout="vertical" style="height: 100vh">
      <SplitterPanel :size="95" :minSize="70">
          <Splitter>
              <SplitterPanel class="flex" :size="75" :minSize="60">
                <Tools v-if="stageLoaded" />
                <Viewport :path="pdb_path" />
              </SplitterPanel>
              <SplitterPanel class="" :size="25" :minSize="15">
                <Controls v-if="stageLoaded && timelineLoaded" />
              </SplitterPanel>
          </Splitter>
      </SplitterPanel>
      <SplitterPanel class="" :size="5" :minSize="10">
          <Timeline v-if="stageLoaded" />
      </SplitterPanel>
    </Splitter>-->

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
export default {
  components: { Viewport, Tools, Controls, Timeline, LoaderProject, ModalMeasurements, ModalLabels },
  props: ["path", "isProject"],
  setup(props) {

    //const { ipcRenderer } = window.require("electron")

    //const $router = inject('$router')

    const { loading/*, setLoading, setStructureSettings*/ } = structureSettings()
    const { flags } = useFlags()

    const pdb_path = ref(props.path);
    const is_project = ref(props.isProject);

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)

    //console.log(pdb_path.value)

    /* disabled because now we close and reopen windows instead of doing it via router
    ipcRenderer.on("file-close", (event) => {
      setLoading(true)
      //setStructureSettings()
      $router.push({ name: 'Home', params: { closing: true } }) 
    });*/

    return { 
      loadingProject,
      pdb_path,
      is_project,
      stageLoaded, timelineLoaded
    }

  },
};
</script>

<style>

</style>