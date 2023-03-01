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
import useComponents from '@/modules/ngl/useComponents'

import { Vector3 } from 'three'

export default {
  setup() {

    const { isReprKeyframe, getProperty, getKeyframe } = structureSettings()
    const { getKeyframeOrientation } = structureStorage()
    const { saveOrientation } = mouseObserver()
    const { getStage } = useStage()
    const { rotateTest, rotateTest2, getNewOrientation } = matrixUtils()
    const { currentComponentName } = useComponents()

    const ttp = "Open keyframe editor"
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)

    let degrees = 1

    const handleClick = () => {
      console.log('KEyframe editor!!!!')

      //
      var currFK = getKeyframe()
      var orientation = getKeyframeOrientation(currFK)

      //console.log(orientation)
      // get KF orientation and pass to function:
      //const new_orientation = rotateTest(orientation)
      //console.log(new_orientation)

      // ****************
      // ****************
      // test how to apply multiple times!!!!!!
      // ****************
      // ****************

      //stage.animationControls.orient(new_orientation, 200);

      /*var comp = stage.getComponentsByName(currCompName.value).list[0]
      stage.animationControls.spinComponent(comp, new Vector3( 0, 1, 0 ), Math.PI / 2, 1000)*/

      //console.log(stage)

      //stage.animationControls.spinComponent(comp, [1,0,0], Math.PI / 2, 5)

      //const new_orientation = rotateTest2(orientation, degrees)

      //console.log(new_orientation.rotation)

      //stage.animationControls.rotate(new_orientation.rotation, 500);
      //stage.viewerControls.rotate(new_orientation.rotation);

      //stage.viewer.rotate(new Vector3( 0, 1, 0 ),  Math.PI / 2)

      //saveOrientation(stage.viewerControls.getOrientation())

      var comp = stage.getComponentsByName(currCompName.value).list[0]
      //comp.setRotation( [degrees * (Math.PI / 180), 0, 0 ] );
      comp.setRotation( [1, 0, 0 ] );

      degrees ++

      //console.log(orientation)
      //console.log(comp.quaternion)
      const new_or = getNewOrientation(orientation, comp.quaternion)
      //console.log(new_or)
      saveOrientation(new_or)

      //setTimeout(() => saveOrientation(stage.viewerControls.getOrientation()), 600)
      //stage.animationControls.orient(stage.viewerControls.getOrientation(), 0);
      //setTimeout(() => saveOrientation(new_orientation.matrix), 600)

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