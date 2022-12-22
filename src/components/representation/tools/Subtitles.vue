<template>
  <Button icon="fa-solid fa-message" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import useModals from '@/modules/common/useModals'
export default {
  setup() {

    const { openModal } = useModals()

    const ttp = "Descriptions (TODO)"

    const handleClick = () => {
      console.log('Open modal edit subtitles')
      //openModal('labels')
    }

    return { ttp, handleClick }
  }
}
</script>

<style>

</style>