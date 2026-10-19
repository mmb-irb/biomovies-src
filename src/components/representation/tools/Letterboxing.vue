<template>
  <!-- KEEP IN SYNC: the default (off) icon is also in EditorBackdrop.vue's copy of the tools strip -->
  <Button :icon="letterboxing ? 'fa-solid fa-arrows-left-right-to-line': 'fa-solid fa-grip-lines-vertical'" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed, ref } from 'vue'
import useFlags from '@/modules/common/useFlags'
export default {
  setup() {

    const { setFlagStatus } = useFlags()

    const letterboxing = ref(false)
    // the side mattes of LetterboxingMattes.vue: what a video leaves out of the stage
    const ttp = computed(() => letterboxing.value ? 'Hide the video frame' : 'Show the video frame (the sides of the stage a video leaves out)')

    const handleClick = () => {
        letterboxing.value = !letterboxing.value

        setFlagStatus('letterboxingEnabled', letterboxing.value)
    }

    return { 
      ttp, letterboxing,
      handleClick 
    }
  }
}
</script>

<style>

</style>