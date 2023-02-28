<template>
  <Button :icon="letterboxing ? 'fa-solid fa-arrows-left-right-to-line fa-rotate-90': 'fa-solid fa-grip-lines'" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed, ref } from 'vue'
import useFlags from '@/modules/common/useFlags'
export default {
  setup() {

    const { setFlagStatus } = useFlags()

    const letterboxing = ref(false)
    const ttp = computed(() => letterboxing.value ? 'Disable letterboxing' : 'Enable letterboxing')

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