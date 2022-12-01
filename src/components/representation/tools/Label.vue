<template>
  <Button icon="fa-solid fa-tags" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import useModals from '@/modules/common/useModals'
export default {
  setup() {

    const { openModal } = useModals()

    const ttp = "Open labels editor"

    const handleClick = () => {
      openModal('labels')
    }

    return { ttp, handleClick }
  }
}
</script>

<style>

</style>