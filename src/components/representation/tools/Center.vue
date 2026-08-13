<template>
  <Button :disabled="!isKeyFrame /*&& multKfs.length < 2*/" icon="fas fa-bullseye" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import mouseObserver from '@/modules/ngl/mouseObserver'
import useStage from '@/modules/ngl/useStage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            // useCameraActions, not molstar/mouseObserver.js -- that module's
            // own factory transitively calls PrimeVue's useToast() (via the
            // shared representations/useRepresentations.js), which throws
            // when invoked from this lazy .then() callback instead of a real
            // component's synchronous setup() (a real crash found by the
            // user's own manual testing: "No PrimeVue Toast provided!"). See
            // useCameraActions.js's own file-level comment.
            import('@/modules/molstar/useCameraActions')
        ]).then(([stageMod, cameraActionsMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            centerView: cameraActionsMod.default().centerView
        }))
    }
    return molstarModulesPromise
}

export default {
  setup() {

    const { saveOrientation/*, saveOrientationMultiple*/ } = mouseObserver()
    const { getStage } = useStage()
    const { isReprKeyframe, getProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { useMolstarBackend } = useDevBackendFlag()

    const ttp = "Center representation"
    const stage = getStage()
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)
    //const multKfs = computed(() => getProperty('multipleKFs'))

    // Tools.vue's own Center button. Molstar's own centerView (molstar/
    // mouseObserver.js) does its own saveOrientation/setSaved/pushToHistory
    // internally (it needs the same 500ms-transition wait either way), so this
    // branch is a straight delegation, not a partial duplicate of the NGL path
    // below.
    const handleClick = () => {

        if(useMolstarBackend.value) {
            getMolstarModules().then((m) => m.centerView(m.getMolstarStage()))
            return
        }

        stage.autoView(500)

        setTimeout(() => {
          /*if(isKeyFrame.value)*/ saveOrientation(stage.viewerControls.getOrientation())
          //else if(multKfs.value.length > 1) saveOrientationMultiple(stage.viewerControls.getOrientation())
        }, 600)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('stage', { item_type: 'center', action: 'modify' })
    }

    return {
      isKeyFrame, //multKfs,
      ttp,
      handleClick
    }
  }
}
</script>

<style>

</style>