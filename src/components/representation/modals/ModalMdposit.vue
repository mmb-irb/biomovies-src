<template>
  <!-- Project > Load Trajectory from MDposit (menu.js 'show-mdposit-trajectory'): the MDposit form in trajectory mode,
       over the editor, styled like the start dialog. When the download works the main process attaches the trajectory
       like Project > Load Trajectory ('attach-trajectory', MolstarViewport.vue), so the dialog just closes. -->
  <div v-if="visible" class="mdp-modal" @mousedown.self="close">
    <div class="mdp-modal-box">
      <div class="mdp-modal-head">
        <span>Load trajectory from MDposit</span>
        <i class="fa-solid fa-xmark" @click="close"></i>
      </div>
      <MdpositForm ref="form" mode="trajectory" @done="visible = false" />
    </div>
  </div>
</template>

<script>
import { ref } from 'vue'
import MdpositForm from '@/components/common/MdpositForm'

export default {
  name: 'ModalMdposit',
  components: { MdpositForm },
  setup() {
    const ipcRenderer = window.ipcRenderer
    const visible = ref(false)
    const form = ref(null)

    ipcRenderer.on('show-mdposit-trajectory', () => { visible.value = true })

    // closing cancels a download in progress (MdpositForm cancels it when unmounted)
    const close = () => { visible.value = false }

    return { visible, form, close }
  }
}
</script>

<style>
.mdp-modal { position: fixed; inset: 0; z-index: 1100; background: rgba(0, 0, 0, .35); display: flex; align-items: center; justify-content: center; }
.mdp-modal-box { width: 380px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow-y: auto; background: #222224; border-radius: 6px; padding: 14px 18px 16px; box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; }
.mdp-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; color: #fff; font-size: 15px; font-weight: 600; user-select: none; }
.mdp-modal-head i { color: #9a9a9d; cursor: pointer; }
.mdp-modal-head i:hover { color: #fff; }
</style>
