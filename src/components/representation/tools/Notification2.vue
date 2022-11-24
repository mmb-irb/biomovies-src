<template>
  <Button icon="fa-solid fa-bell-concierge" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>

export default {
  setup() {

    const { ipcRenderer } = window.require("electron");

    const ttp = "Trigger background notification"

    const options = {
        title: 'Custom Notification',
        body: 'Notification from the Main process',
        silent: false,
        timeoutType: 'never'
    }

    const handleClick = () => {
        ipcRenderer.send("notification", options);
    }

    return { ttp, handleClick }
  }
}
</script>

<style>

</style>