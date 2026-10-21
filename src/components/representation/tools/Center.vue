<template>
  <Button :disabled="!isKeyFrame /*&& multKfs.length < 2*/" icon="fas fa-bullseye" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import { exploration } from '@/modules/timeline/exploration'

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

    const { isReprKeyframe, getProperty } = structureSettings()

    const ttp = "Center representation"
    // a single clip keyframe, or exploration mode (modules/timeline/exploration.js: the camera is moved, not saved)
    const isKeyFrame = computed(() => (isReprKeyframe() && getProperty('currentClip') === null) || exploration.on)
    //const multKfs = computed(() => getProperty('multipleKFs'))

    // Tools.vue's own Center button. Molstar's centerView (molstar/useCameraActions.js)
    // does its own saveOrientation/setSaved/pushToHistory internally (it needs the
    // 500ms-transition wait), so this is a straight delegation.
    const handleClick = () => {
        getMolstarModules().then((m) => m.centerView(m.getMolstarStage()))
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