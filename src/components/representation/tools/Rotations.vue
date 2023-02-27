<template>
  <Button :disabled="!isKeyFrame" icon="fa-solid fa-stop fa-rotate-by" style="--fa-rotate-angle: 45deg;" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
export default {
  setup() {

    const { isReprKeyframe, getProperty } = structureSettings()

    const ttp = "Open keyframe editor"
    const isKeyFrame = computed(() => isReprKeyframe() && getProperty('currentClip') === null)

    const handleClick = () => {
      console.log('KEyframe editor!!!!')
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