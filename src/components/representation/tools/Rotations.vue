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

export default {
  setup() {

    const { flags, setFlagStatus } = useFlags()
    const { isReprKeyframe, getProperty } = structureSettings()

    const rotationsEnabled = computed(() => flags.rotationsEnabled)
    const ttp = ["Open keyframe editor", "Close keyframe editor"]
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)

    const handleClick = () => {
      console.log('KEyframe editor!!!!')
      const rots = !rotationsEnabled.value
      setFlagStatus('rotationsEnabled', rots)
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