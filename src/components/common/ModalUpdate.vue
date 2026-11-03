<template>
  <!-- Updates (roadmap item 7; main-process/updates.js, modules/common/updates.js): biomovies > Check for Updates..., the
       start screen's Update and the status bar's mark. A newer release: its notes, its file for this computer downloaded
       to the Downloads folder (progress, Cancel), then Quit and Install (biomovies quits, asking to save an open project,
       and opens the disk image); without a file for this computer, its release page. Else: this is the latest, or why
       GitHub could not be asked. The look of the export window. -->
  <div v-if="state.visible" ref="root" class="up-modal" tabindex="-1" @keydown.stop="onKey" @mousedown.self="close">
    <div class="up-box">
      <div class="up-head">
        <span><i class="fa-solid fa-circle-arrow-up"></i> Update</span>
        <i class="fa-solid fa-xmark" @click="close"></i>
      </div>

      <template v-if="state.error">
        <div class="up-error"><i class="fa-solid fa-circle-exclamation"></i> Could not check for updates: {{ state.error }}.</div>
        <div class="up-foot"><button type="button" @click="close">OK</button></div>
      </template>

      <template v-else-if="!state.release">
        <div class="up-text"><i class="fa-solid fa-circle-check up-ok"></i> You have the latest version of biomovies ({{ state.current }}).</div>
        <div class="up-foot"><button type="button" @click="close">OK</button></div>
      </template>

      <template v-else>
        <div class="up-title">biomovies {{ state.release.version }} is available <span>(you have {{ state.current }})</span></div>
        <div class="up-notes" v-html="notes"></div>

        <template v-if="state.release.asset">
          <div v-if="download.state === 'downloading'" class="up-progress">
            <div class="up-bar"><div :style="{ width: `${percent}%` }"></div></div>
            <span>{{ mb(download.received) }} of {{ mb(download.total || state.release.asset.size) }} MB</span>
          </div>
          <div v-if="download.state === 'done'" class="up-text up-small">Saved to {{ download.path }}. Quit and Install closes biomovies (asking to save an open project) and opens the disk image: drag biomovies to Applications, replacing the old one. If macOS does not open the new version, right-click it in Applications and choose Open.</div>
          <div v-if="download.state === 'error'" class="up-error"><i class="fa-solid fa-circle-exclamation"></i> The download failed: {{ download.error }}.</div>
          <div v-if="installError" class="up-error"><i class="fa-solid fa-circle-exclamation"></i> {{ installError }}</div>
        </template>
        <div v-else class="up-text up-small">There is no file of this version for this computer: download it from its release page.</div>

        <div class="up-foot">
          <button type="button" class="up-secondary" @click="close">Later</button>
          <button v-if="!state.release.asset" type="button" @click="openPage">Open the release page</button>
          <button v-else-if="download.state === 'downloading'" type="button" class="up-secondary" @click="cancel">Cancel download</button>
          <button v-else-if="download.state === 'done'" type="button" @click="install">Quit and install</button>
          <button v-else type="button" @click="start">Download ({{ mb(state.release.asset.size) }} MB)</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, nextTick } from 'vue'
import { updateState, notesHtml } from '@/modules/common/updates'

export default {
  name: 'ModalUpdate',
  setup() {
    const ipcRenderer = window.ipcRenderer
    const state = updateState
    const download = state.download
    const root = ref(null)
    const installError = ref(null)

    watch(() => state.visible, (visible) => {
      if(!visible) return
      installError.value = null
      nextTick(() => root.value?.focus())
    })

    ipcRenderer.on('update-progress', ({ received, total }) => {
      if(download.state !== 'downloading') return
      download.received = received
      download.total = total
    })

    const notes = computed(() => notesHtml(state.release?.notes))
    const percent = computed(() => download.total ? Math.min(100, Math.round(download.received / download.total * 100)) : 0)
    const mb = (bytes) => Math.round((bytes || 0) / 1e6)

    // the download goes on with the window closed (Later); the window shows it when opened again
    const start = async () => {
      Object.assign(download, { state: 'downloading', received: 0, total: state.release.asset.size, path: null, error: null })
      const result = await ipcRenderer.invoke('update-download')
      if(result?.path) Object.assign(download, { state: 'done', path: result.path })
      else if(result?.cancelled) download.state = 'idle'
      else Object.assign(download, { state: 'error', error: result?.error || 'unknown error' })
    }
    const cancel = () => ipcRenderer.send('update-cancel')
    const install = async () => {
      installError.value = null
      const result = await ipcRenderer.invoke('update-install', download.path)
      if(result?.error) {
        installError.value = result.error
        download.state = 'idle'
      }
    }
    const openPage = () => {
      window.open(state.release.url, '_blank')
    }

    const close = () => { state.visible = false }
    const onKey = (e) => { if(e.key === 'Escape') close() }

    return { state, download, root, installError, notes, percent, mb, start, cancel, install, openPage, close, onKey }
  }
}
</script>

<style>
/* the look of the export window (ModalExport.vue) and of the connection window (ModalClaudeCode.vue) */
.up-modal { position: fixed; inset: 0; z-index: 45000; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; outline: none; }
.up-box { width: 560px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow-y: auto; background: #222224; border-radius: 6px; padding: 14px 18px 16px; box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; font-size: 13px; color: #d6d6d6; }
.up-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; color: #fff; font-size: 15px; font-weight: 600; user-select: none; }
.up-head i.fa-xmark { color: #9a9a9d; cursor: pointer; }
.up-head i.fa-xmark:hover { color: #fff; }
.up-head span i { margin-right: 4px; color: #b9b9bc; }
.up-title { color: #fff; font-weight: 600; }
.up-title span { color: #9a9a9d; font-weight: normal; }
.up-notes { margin-top: 10px; max-height: 300px; overflow-y: auto; background: #1a1a1c; border: 1px solid #333336; border-radius: 4px; padding: 4px 12px 8px; font-size: 12px; line-height: 1.45; user-select: text; }
.up-notes h4 { margin: 10px 0 4px; color: #e6e6e6; font-size: 13px; }
.up-notes ul { margin: 0; padding-left: 18px; }
.up-notes li { margin: 3px 0; }
.up-notes p { margin: 6px 0; }
.up-notes code { color: #e6e6e6; background: #2a2a2d; border-radius: 3px; padding: 0 3px; }
.up-text { margin-top: 10px; line-height: 1.45; }
.up-small { font-size: 12px; color: #9a9a9d; }
.up-ok { color: #8fcf9a; margin-right: 4px; }
.up-error { margin-top: 10px; font-size: 12px; color: #e8a0a0; line-height: 1.45; }
.up-progress { display: flex; align-items: center; gap: 10px; margin-top: 12px; font-size: 12px; color: #b9b9bc; }
.up-bar { flex: 1; height: 6px; background: #3a3a3d; border-radius: 3px; overflow: hidden; }
.up-bar div { height: 100%; background: #4c6b5e; transition: width .1s; }
.up-box button { background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: 5px 12px; cursor: pointer; font-size: 13px; white-space: nowrap; }
.up-box button.up-secondary { background: #3a3a3d; }
.up-foot { display: flex; justify-content: flex-end; gap: 6px; margin-top: 16px; }
</style>
