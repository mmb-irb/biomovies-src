<template>
  <Button :disabled="!isKeyFrame && multKfs.length < 2" icon="fas fa-bullseye" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import mouseObserver from '@/modules/ngl/mouseObserver'
import useStage from '@/modules/ngl/useStage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
export default {
  setup() {

    const { saveOrientation, saveOrientationMultiple } = mouseObserver()
    const { getStage } = useStage()
    const { isReprKeyframe, getProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const ttp = "Center representation"
    const stage = getStage()
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)
    const multKfs = computed(() => getProperty('multipleKFs'))

    const handleClick = () => {
        stage.autoView(500)
        
        // ***************************
        // ***************************
        // TODO: PROBABLY DISABLE stage.autoView(500) FOR THE CASE OF MULTIPLE KEYFRAMES
        // BUT HOW TO GET THE CENTER OF THE SCENE? CHECK IF THERE IS A WAY TO DO THAT
        // MAYBE THE BEST WAY IS TO DO stage.autoView(500), THEN DECOMPOSE MATRIX4 AND GET ONLY TRANSLATION 
        // APPLY ONLY THE TRANSLATION TO EACH KEYFRAME
        // TAKE A LOOK TO THE KEYFRAME EDITOR FOR DOING THAT
        // ***************************
        // ***************************

        setTimeout(() => {
          if(isKeyFrame.value) saveOrientation(stage.viewerControls.getOrientation())
          else if(multKfs.value.length > 1) saveOrientationMultiple(stage.viewerControls.getOrientation())
        }, 600)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('stage', { item_type: 'center', action: 'modify' })
    }

    return { 
      isKeyFrame, multKfs,
      ttp, 
      handleClick 
    }
  }
}
</script>

<style>

</style>