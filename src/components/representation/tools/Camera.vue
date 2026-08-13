<template>
  <Button :icon="`fas ${cameraType === 'perspective' ? 'fa-camera-retro' : 'fa-camera'}`" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import useStage from '@/modules/ngl/useStage'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useCamera')
        ]).then(([stageMod, cameraMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            getCameraSnapshot: cameraMod.default().getCameraSnapshot,
            setCameraSnapshot: cameraMod.default().setCameraSnapshot
        }))
    }
    return molstarModulesPromise
}

export default {
  setup() {

    const { getProperty, setProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { getStage } = useStage()
    const { useMolstarBackend } = useDevBackendFlag()

    const cameraType = computed(() => getProperty('cameraType'))
    const ttp = computed(() => "Switch camera mode to " + (cameraType.value === 'perspective' ? 'orthographic' : 'perspective'))
    const stage = getStage()

    // Molstar's own Camera.Snapshot already carries `mode` ('perspective'/
    // 'orthographic', the same two string values `cameraType` already uses --
    // matrixToSnapshot/applyOrientationToMolstar, Phase 7f-ii, already rely on
    // this for per-keyframe playback). Switching the LIVE camera's mode right
    // now, not just the mode a future keyframe-orientation apply would use,
    // just means re-requesting the current snapshot with `mode` overridden --
    // `requestCameraReset`'s own durationMs: 0 (setCameraSnapshot's default)
    // applies it instantly, matching NGL's own stage.setParameters (also
    // instant, no transition).
    const setMolstarCameraType = (camT) => {
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            m.setCameraSnapshot(plugin, { ...m.getCameraSnapshot(plugin), mode: camT })
        })
    }

    if(useMolstarBackend.value) setMolstarCameraType(cameraType.value)
    else stage.setParameters({ cameraType: cameraType.value })

    const handleClick = () => {
      var camT = cameraType.value === 'perspective' ? 'orthographic' : 'perspective'
      setProperty('cameraType', camT)
      if(useMolstarBackend.value) setMolstarCameraType(camT)
      else stage.setParameters({ cameraType: camT })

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