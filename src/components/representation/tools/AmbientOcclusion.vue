<template>
  <Button :icon="`fas ${ambientOcclusion ? 'fa-circle-half-stroke' : 'fa-circle'}`" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" :disabled="!useMolstarBackend" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

// Same lazy backend-resolution seam every other tool button uses (Camera.vue,
// Background.vue) -- only `molstar/useStage` is needed here.
let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage')
        ]).then(([stageMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            setAmbientOcclusion: stageMod.default().setAmbientOcclusion
        }))
    }
    return molstarModulesPromise
}

export default {
  setup() {

    const { getProperty, setProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { useMolstarBackend } = useDevBackendFlag()

    const ambientOcclusion = computed(() => getProperty('ambientOcclusion'))
    const ttp = computed(() => (ambientOcclusion.value ? 'Disable' : 'Enable') + ' ambient occlusion (contact shading)')

    // GLOBAL rather than per-representation, unavoidably: ambient occlusion is a
    // screen-space post-process computed from the whole canvas depth buffer
    // (Canvas3DParams.postprocessing.occlusion), and Molstar's own
    // Representation.State has no occlusion field at all -- so there is no way to
    // exempt an individual representation from it. See molstar/useStage.js's
    // setAmbientOcclusion for the full reasoning, and for the transition defect
    // this switch exists to let the user opt out of.
    //
    // Molstar-only. NGL has no ambient-occlusion equivalent at all (nothing under
    // modules/ngl/ references it), so under that backend this is a no-op rather
    // than a silently partial feature -- and the button disables itself, matching
    // how Rotations.vue guards an action that cannot apply.
    const applyToMolstar = (enabled) => {
        getMolstarModules().then((m) => {
            m.setAmbientOcclusion(m.getMolstarStage(), enabled)
        })
    }

    // Re-applies the persisted value on project reopen. Tools.vue is mounted from
    // Main.vue behind `v-if="stageLoaded"`, i.e. only after the stage exists AND
    // the project JSON has already been through setStructureSettings, so this
    // setup-time call IS the load path -- exactly how Camera.vue and
    // Background.vue restore theirs.
    if(useMolstarBackend.value) applyToMolstar(ambientOcclusion.value)

    const handleClick = () => {
      const enabled = !ambientOcclusion.value
      setProperty('ambientOcclusion', enabled)
      if(useMolstarBackend.value) applyToMolstar(enabled)

      // set saved to false & update history
      setSaved(false)
      pushToHistory('settings', { item_type: 'ambientOcclusion', action: 'modify' })
    }

    return { ttp, handleClick, ambientOcclusion, useMolstarBackend }
  }
}
</script>

<style>

</style>
