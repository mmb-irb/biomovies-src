<template>
  <Button :disabled="!isKeyFrame" icon="fas fa-ruler" class="p-shadow-2" v-tooltip.right="ttp"  @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
//import useModals from '@/modules/common/useModals'
export default {
  setup() {

    const { getKeyframe } = structureSettings()
    //const { openModal } = useModals()

    const ttp = "Open measurements (TODO)"

    const isKeyFrame = computed(() => getKeyframe() !== null)

    const handleClick = () => {
      // TODO
      //openModal('measurements')
    }

    return { 
      isKeyFrame,
      ttp, 
      handleClick 
    }
    
  }
}
</script>

<style>

</style>