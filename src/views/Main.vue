<template>
  <LoaderProject v-if="loadingProject" />
  <div>
    <Tools v-if="stageLoaded" />
    <Viewport :path="pdb_path" />
    <Controls v-if="stageLoaded && timelineLoaded" />
    <Timeline v-if="stageLoaded" />
  </div>
</template>

<script>
import { ref, computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import Viewport from '@/components/representation/Viewport'
import Controls from '@/components/controls/Controls'
import Timeline from '@/components/timeline/Timeline'
import Tools from '@/components/representation/Tools'
import LoaderProject from '@/components/common/LoaderProject'
export default {
  components: { Viewport, Tools, Controls, Timeline, LoaderProject },
  props: ["file", "path"],
  setup(props) {

    const { loading } = structureSettings()
    const { flags } = useFlags()

    const pdb_path = ref(props.path);
    //const pdb_file = ref(props.file);

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)

    return { 
      loadingProject,
      pdb_path, //pdb_file,
      stageLoaded, timelineLoaded
    }

  },
};
</script>

<style>

</style>