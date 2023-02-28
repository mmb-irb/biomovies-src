<template>
  <Button :disabled="!isKeyFrame" icon="fa-solid fa-stop fa-rotate-by" style="--fa-rotate-angle: 45deg;" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import mouseObserver from '@/modules/ngl/mouseObserver'
import useStage from '@/modules/ngl/useStage'
import matrixUtils from '@/modules/utils/matrix'
export default {
  setup() {

    const { isReprKeyframe, getProperty, getKeyframe } = structureSettings()
    const { getKeyframeOrientation } = structureStorage()
    const { saveOrientation } = mouseObserver()
    const { getStage } = useStage()
    const { rotateTest } = matrixUtils()

    const ttp = "Open keyframe editor"
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)

    const stage = getStage()

    const handleClick = () => {
      console.log('KEyframe editor!!!!')

      //
      var currFK = getKeyframe()
      var orientation = getKeyframeOrientation(currFK)

      //console.log(orientation)
      // get KF orientation and pass to function:
      const new_orientation = rotateTest(orientation)
      //console.log(new_orientation)

      // ****************
      // ****************
      // test how to apply multiple times!!!!!!
      // ****************
      // ****************

      stage.animationControls.orient(new_orientation, 200);
      saveOrientation(new_orientation)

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