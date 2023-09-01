<template>
  <Button :icon="`fas ${cameraType === 'perspective' ? 'fa-camera-retro' : 'fa-camera'}`" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import useStage from '@/modules/ngl/useStage'
export default {
  setup() {

    const { getProperty, setProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { getStage } = useStage()

    const cameraType = computed(() => getProperty('cameraType'))
    const ttp = computed(() => "Switch camera mode to " + (cameraType.value === 'perspective' ? 'orthographic' : 'perspective'))
    const stage = getStage()

    stage.setParameters({ cameraType: cameraType.value })

    const handleClick = () => {
      var camT = cameraType.value === 'perspective' ? 'orthographic' : 'perspective' 
      setProperty('cameraType', camT)
      stage.setParameters({ cameraType: camT })

      // set saved to false & update history
      setSaved(false)
      pushToHistory('settings', { item_type: 'camera', action: 'modify' })
    }

    return { ttp, handleClick, cameraType }
  }
}
</script>

<style>

</style>