<template>
  <Button 
  :disabled="!isKeyFrame" 
  :icon="`${rotationsEnabled ? 'fa-regular fa-square' :  'fa-solid fa-square'} fa-rotate-by`" 
  style="--fa-rotate-angle: 45deg;" 
  class="p-shadow-2" 
  v-tooltip.right="rotationsEnabled ? ttp[1] : ttp[0]" 
  @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
//import structureStorage from '@/modules/structure/structureStorage'
import mouseObserver from '@/modules/ngl/mouseObserver'
import useStage from '@/modules/ngl/useStage'
//import useComponents from '@/modules/ngl/useComponents'

export default {
  setup() {

    const { flags, setFlagStatus } = useFlags()
    const { isReprKeyframe, getProperty/*, getKeyframe*/ } = structureSettings()
    //const { getKeyframeOrientation } = structureStorage()
    const { saveOrientation } = mouseObserver()
    const { getStage } = useStage()
    //const { currentComponentName } = useComponents()

    const rotationsEnabled = computed(() => flags.rotationsEnabled)
    const ttp = ["Open keyframe editor", "Close keyframe editor"]
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)

    

    const stage = getStage()
    //const currCompName = computed(() => currentComponentName.value)

    //let degrees = 1

    const handleClick = () => {
      console.log('KEyframe editor!!!!')
      const rots = !rotationsEnabled.value
      setFlagStatus('rotationsEnabled', rots)
    }


    // TODO: CLEAN!!!!

    const handleClickOK = () => {

      //
      //var currFK = getKeyframe()
      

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

      /*var comp = stage.getComponentsByName(currCompName.value).list[0]
      //comp.setRotation( [degrees * (Math.PI / 180), 0, 0 ] );
      comp.setRotation( [degrees * (Math.PI / 180), 0, 0 ] );

      degrees ++

      const dec_rot = getNewRotation(stage.compList[0].matrix)
      

      //console.log(orientation)
      //console.log(comp.quaternion)
      const new_or = getNewOrientation(orientation, dec_rot)
      console.log(new_or)
      saveOrientation(new_or)*/

      //var comp = stage.getComponentsByName(currCompName.value).list[0]
      //stage.animationControls.spinComponent(comp, [1,0,0], Math.PI / 180, 0)
      stage.viewerControls.spin([1,0,0], Math.PI / 180)

      //var orientation = getKeyframeOrientation(currFK)

      //console.log(stage.viewerControls.getOrientation())
      saveOrientation(stage.viewerControls.getOrientation())


      /*stage.loadFile("rcsb://4cup", { defaultRepresentation: true }).then(function () {
        var n = 0
        setInterval(() =>  {
          stage.compList[0].setRotation( [n++, 0, 0 ])
          console.log(stage.compList[0].matrix)
        }, 1000)
      })*/

      //setTimeout(() => saveOrientation(stage.viewerControls.getOrientation()), 600)
      //stage.animationControls.orient(stage.viewerControls.getOrientation(), 0);
      //setTimeout(() => saveOrientation(new_orientation.matrix), 600)

    }

    return { 
      isKeyFrame, rotationsEnabled,
      ttp, 
      handleClick 
    }
  }
}
</script>

<style>

</style>