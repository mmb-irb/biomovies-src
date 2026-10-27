<template>
  <Button :icon="`fas ${cameraType === 'perspective' ? 'fa-camera-retro' : 'fa-camera'}`" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import { changeScene, applyCameraType } from '@/modules/structure/scene'

export default {
  setup() {

    const { getProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const cameraType = computed(() => getProperty('cameraType'))
    const ttp = computed(() => "Switch camera mode to " + (cameraType.value === 'perspective' ? 'orthographic' : 'perspective'))

    // the stored projection on the camera when the editor opens (structure/scene.js)
    applyCameraType()

    const handleClick = () => {
      // stored, then on the camera now (structure/scene.js, as the setScene command)
      changeScene({ camera: cameraType.value === 'perspective' ? 'orthographic' : 'perspective' })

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