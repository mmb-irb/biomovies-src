<template>
  <Button icon="fa-solid fa-bell-concierge" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>

export default {
  setup() {

    const ttp = "Trigger render notification"

    const options = {
        title: 'Custom Notification',
        body: 'Notification from the Renderer process',
        silent: false,
        timeoutType: 'never'
    }

    const handleClick = () => {
        new Notification(options.title, options)
    }

    return { ttp, handleClick }
  }
}
</script>

<style>

</style>