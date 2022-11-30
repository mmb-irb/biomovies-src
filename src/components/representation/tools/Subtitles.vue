<template>
  <Button icon="fa-solid fa-closed-captioning" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import useModals from '@/modules/common/useModals'
export default {
  setup() {

    const { openModal } = useModals()

    const ttp = "Subtitles (TODO)"

    const handleClick = () => {
      //openModal('labels')
    }

    return { ttp, handleClick }
  }
}
</script>

<style>

</style>