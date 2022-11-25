<template>
  <Button icon="fas fa-ruler" class="p-shadow-2" v-tooltip.right="ttp"  @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
//import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useModals from '@/modules/common/useModals'
export default {
  setup() {

    //const { getKeyframe } = structureSettings()
    const { openModal } = useModals()
    const { currentRepresentationName } = useRepresentations()

    const currReprName = computed(() => currentRepresentationName.value)

    const ttp = "Open measurements (TODO)"

    //const isKeyFrame = computed(() => getKeyframe() !== null)

    const handleClick = () => {
      // TODO
      openModal('measurements')
      //console.log(currReprName.value)
    }

    return { 
      //isKeyFrame,
      ttp, 
      handleClick 
    }
    
  }
}
</script>

<style>

</style>