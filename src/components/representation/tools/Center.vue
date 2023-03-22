<template>
  <Button :disabled="!isKeyFrame" icon="fas fa-bullseye" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import mouseObserver from '@/modules/ngl/mouseObserver'
import useStage from '@/modules/ngl/useStage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
export default {
  setup() {

    const { saveOrientation } = mouseObserver()
    const { getStage } = useStage()
    const { isReprKeyframe, getProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const ttp = "Center representation"
    const stage = getStage()
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)

    const handleClick = () => {
        stage.autoView(500)
        setTimeout(() => saveOrientation(stage.viewerControls.getOrientation()), 600)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('stage', { item_type: 'center', action: 'modify' })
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