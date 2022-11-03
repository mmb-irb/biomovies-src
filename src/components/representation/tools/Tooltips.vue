<template>
  <Button :icon="tooltips ? 'fa-regular fa-comment-dots': 'fa-solid fa-comment-dots'" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useStage from '@/modules/ngl/useStage'
export default {
  setup() {

    const { getProperty, setProperty } = structureSettings()
    const { getStage } = useStage()

    const tooltips = computed(() => getProperty('stageTooltips'))
    const ttp = computed(() => tooltips.value ? 'Disable stage tooltips' : 'Enable stage tooltips')
    const stage = getStage()

    stage.setParameters({ tooltip: tooltips.value })

    const handleClick = () => {
      var ttps = !tooltips.value
      setProperty('stageTooltips', ttps)
      stage.setParameters({ tooltip: ttps })
    }

    return { ttp, tooltips, handleClick }
  }
}
</script>

<style>

</style>