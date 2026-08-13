<template>
  <Button :icon="tooltips ? 'fa-regular fa-comment-dots': 'fa-solid fa-comment-dots'" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import useLegend from '@/modules/viewport/useLegend'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'
export default {
  setup() {

    const { getProperty, setProperty } = structureSettings()
    const { getStage } = useStage()
    const { setFlagStatus } = useFlags()
    const { updateLegend } = useLegend()
    const { useMolstarBackend } = useDevBackendFlag()

    const tooltips = computed(() => getProperty('stageTooltips'))
    const ttp = computed(() => tooltips.value ? 'Disable legend' : 'Enable legend')
    const stage = getStage()

    // `stage.setParameters({ tooltip: ... })` toggles NGL's own separate,
    // native hover-tooltip (redundant with this app's own Legend overlay,
    // which is what `legendEnabled` below actually drives) -- NGL-only,
    // meaningless under Molstar (no equivalent single "tooltip" stage
    // parameter exists there, and none is wanted -- the shared Legend overlay
    // below is fed by Molstar's own hover stream instead, see
    // MolstarViewport.vue's own bindHoverLegend wiring).
    if(!useMolstarBackend.value) stage.setParameters({ tooltip: tooltips.value })

    const handleClick = () => {
      var ttps = !tooltips.value
      setProperty('stageTooltips', ttps)
      if(!useMolstarBackend.value) stage.setParameters({ tooltip: ttps })
      setFlagStatus('legendEnabled', ttps)

      if(!ttps) updateLegend({})
    }

    return { ttp, tooltips, handleClick }
  }
}
</script>

<style>

</style>