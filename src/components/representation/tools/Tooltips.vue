<template>
  <Button :icon="tooltips ? 'fa-regular fa-comment-dots': 'fa-solid fa-comment-dots'" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import useLegend from '@/modules/viewport/useLegend'
export default {
  setup() {

    const { getProperty, setProperty } = structureSettings()
    const { setFlagStatus } = useFlags()
    const { updateLegend } = useLegend()

    const tooltips = computed(() => getProperty('stageTooltips'))
    const ttp = computed(() => tooltips.value ? 'Disable legend' : 'Enable legend')

    const handleClick = () => {
      var ttps = !tooltips.value
      setProperty('stageTooltips', ttps)
      setFlagStatus('legendEnabled', ttps)

      if(!ttps) updateLegend({})
    }

    return { ttp, tooltips, handleClick }
  }
}
</script>

<style>

</style>