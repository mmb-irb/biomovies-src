<template>
  <!-- New Project from Template (roadmap item 27; main-process/templateImport.js 'show-templates', App.vue): the ready-made
       templates (modules/templates/readyTemplates.js), each with a preview video of it made on an example structure, and
       a template file (.tbiomovies), with what it holds and what may not work on another structure
       (modules/templates/templateInfo.js). Use: the start screen asks for the template's structure (Home.vue). From
       Project > Apply Template... (`apply`): only the templates of the open project's kind, and Use makes a new project
       from its structure with the template (main-process/templateImport.js 'template-apply'). The look of the export
       window. -->
  <div v-if="win.visible" ref="root" class="tp-modal" tabindex="-1" @keydown.stop="onKey" @mousedown.self="close">
    <div class="tp-box">
      <div class="tp-head">
        <span><i class="fa-solid fa-shapes"></i> {{ win.apply ? 'Apply template' : 'New project from template' }}</span>
        <i class="fa-solid fa-xmark" @click="close"></i>
      </div>

      <div v-if="win.apply" class="tp-intro">A new project is made from this project's structure{{ win.trajectory ? ' and trajectory' : '' }}, with the template. This project is not changed: if it has changes, you are asked to save it first.</div>

      <div class="tp-body">
        <div class="tp-list">
          <a v-for="item in ready" :key="item.id" :class="['tp-item', { active: chosen === item.id }]" @click="choose(item.id)">
            <i :class="item.trajectory ? 'fa-solid fa-film' : 'fa-solid fa-cube'"></i><span>{{ item.name }}</span>
          </a>
          <div class="tp-sep"></div>
          <a :class="['tp-item', { active: chosen === 'file' }]" @click="choose('file')">
            <i class="fa-solid fa-file-import"></i><span>From a file…</span>
          </a>
        </div>

        <div class="tp-detail">
          <template v-if="entry">
            <div class="tp-preview">
              <video v-if="entry.preview" :key="entry.id" :src="entry.preview" autoplay muted loop playsinline></video>
              <div v-else class="tp-nopreview"><i class="fa-regular fa-image"></i><span>No preview yet</span></div>
            </div>
            <div class="tp-name">{{ entry.name }}</div>
            <div class="tp-text">{{ entry.summary }}</div>
            <div class="tp-facts">{{ entry.length }} · needs {{ entry.trajectory ? 'a structure and its trajectory' : 'a structure' }} · preview made on {{ entry.madeOn }}</div>
            <div class="tp-note">{{ entry.notes }}</div>
          </template>

          <template v-else>
            <div class="tp-text">A template you saved (Project > Export Project As Template): the movie of another project without its structure. It has no preview: what it holds is listed here.</div>
            <div class="tp-actions">
              <button type="button" class="tp-secondary" :disabled="file.busy" @click="chooseFile">{{ file.name ? 'Choose another file…' : 'Choose a file…' }}</button>
            </div>
            <template v-if="file.name">
              <div class="tp-name"><i class="fa-regular fa-file"></i> {{ file.name }}</div>
              <div v-if="file.error" class="tp-error"><i class="fa-solid fa-circle-exclamation"></i> It cannot be used. {{ file.error }}</div>
              <template v-else-if="file.info">
                <div class="tp-facts">{{ fileFacts }}</div>
                <div v-if="kindError" class="tp-error"><i class="fa-solid fa-circle-exclamation"></i> {{ kindError }}</div>
                <div v-for="(text, i) in fileWarnings" :key="i" class="tp-warn"><i class="fa-solid fa-triangle-exclamation"></i><span>{{ text }}</span></div>
                <div class="tp-note">Its cameras were set on the structure it was made with: they are scaled to the new one, not aimed at its parts.</div>
              </template>
            </template>
          </template>
        </div>
      </div>

      <div v-if="useError" class="tp-error tp-foot-error"><i class="fa-solid fa-circle-exclamation"></i> {{ useError }}</div>
      <div class="tp-foot">
        <button type="button" class="tp-secondary" @click="close">Cancel</button>
        <button type="button" :disabled="!usable || applying" @click="use"><i v-if="applying" class="fa-solid fa-spinner fa-spin"></i> {{ win.apply ? 'Apply' : 'Use this template' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, nextTick } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import { templateWindow, projectFiles } from '@/modules/templates/templateWindow'
import { READY_TEMPLATES, readyTemplate } from '@/modules/templates/readyTemplates'
import { templateFileInfo } from '@/modules/templates/templateInfo'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const SHOWN_SELECTIONS = 4

export default {
  name: 'ModalTemplates',
  setup() {
    const ipcRenderer = window.ipcRenderer
    const win = templateWindow
    const root = ref(null)
    const { getProperty } = structureSettings()
    // in the editor, those of the project's kind
    const ready = computed(() => win.apply ? READY_TEMPLATES.filter(item => item.trajectory === win.trajectory) : READY_TEMPLATES)
    // a ready-made template's id, or 'file'
    const chosen = ref(ready.value[0].id)
    const applying = ref(false)
    // the template file shown (opened in the main process until it is used or the window closes)
    const file = reactive({ busy: false, name: null, info: null, warning: null, error: null })
    const useError = ref(null)

    const clearFile = () => Object.assign(file, { busy: false, name: null, info: null, warning: null, error: null })
    watch(() => win.visible, (visible) => {
      if(!visible) return
      chosen.value = ready.value[0].id
      applying.value = false
      clearFile()
      useError.value = null
      nextTick(() => root.value?.focus())
    })

    const entry = computed(() => readyTemplate(chosen.value))
    const choose = (id) => {
      chosen.value = id
      useError.value = null
    }

    const chooseFile = async () => {
      file.busy = true
      useError.value = null
      try {
        const result = await ipcRenderer.invoke('template-file-choose')
        if(result?.cancelled) {
          clearFile()
          return
        }
        let info = null
        let error = result?.error || null
        if(!error) {
          try {
            info = templateFileInfo(result.json)
          } catch (e) {
            error = `It could not be read: ${e.message}`
            ipcRenderer.send('template-cancel')
          }
        }
        Object.assign(file, { name: result?.name || null, info, warning: result?.warning || null, error })
      } finally {
        file.busy = false
      }
    }

    const fileFacts = computed(() => {
      const info = file.info
      const items = [plural(info.clips, 'clip')]
      if(info.transitions) items.push(plural(info.transitions, 'transition'))
      if(info.fades) items.push(plural(info.fades, 'fade'))
      if(info.descriptions) items.push(plural(info.descriptions, 'description'))
      return `${items.join(', ')} · ${info.duration} s · needs ${info.trajectory ? 'a structure and its trajectory' : 'a structure'}${info.version ? ` · made with biomovies ${info.version}` : ''}`
    })
    // what may not work on another structure
    const fileWarnings = computed(() => {
      const info = file.info
      const warnings = []
      if(file.warning) warnings.push(file.warning)
      if(info.specific.length) {
        const shown = info.specific.slice(0, SHOWN_SELECTIONS).map(text => `"${text}"`).join(', ')
        const more = info.specific.length - SHOWN_SELECTIONS
        warnings.push(`${info.specific.length === 1 ? 'A selection names' : `${info.specific.length} selections name`} residues, chains or atoms of the structure it was made with (${shown}${more > 0 ? `, and ${more} more` : ''}): on another structure, a representation whose selection matches nothing is not drawn.`)
      }
      if(info.labels || info.measurements) {
        const what = [info.labels ? plural(info.labels, 'label') : null, info.measurements ? plural(info.measurements, 'measurement') : null].filter(Boolean).join(' and ')
        warnings.push(`${what} on atoms of the structure it was made with: drawn only where the new structure has those atoms.`)
      }
      if(info.trajectory && info.frames) warnings.push(`Made with a trajectory of ${info.frames} frames: on one of another length, the clips' frames are fitted to it.`)
      return warnings
    })

    // a template file of the other kind cannot be applied to the open project
    const kindError = computed(() => {
      if(!win.apply || !file.info || file.info.trajectory === win.trajectory) return null
      return file.info.trajectory ? 'It needs a trajectory, and this project has none.' : 'It is for a structure without a trajectory, and this project has one.'
    })

    const usable = computed(() => !!entry.value || (!!file.info && !file.error && !file.busy && !kindError.value))

    // the template file opened but not used is dropped in the main process
    const close = () => {
      if(applying.value) return
      if(file.info) ipcRenderer.send('template-cancel')
      win.visible = false
    }

    const use = async () => {
      if(!usable.value) return
      const builtin = entry.value ? { id: entry.value.id, name: entry.value.name, trajectory: entry.value.trajectory } : null
      if(win.apply) {
        applying.value = true
        useError.value = null
        try {
          // the window is hidden once the project closes ('templates-hide'); a save cancelled leaves it open
          const result = await ipcRenderer.invoke('template-apply', { builtin, structure: projectFiles.structure, assembly: !!getProperty('assembly'), saved: !!getProperty('saved') })
          if(result?.error) useError.value = result.error
        } finally {
          applying.value = false
        }
        return
      }
      // the other way round: a ready-made template chosen drops the file shown
      const result = await ipcRenderer.invoke('template-use', builtin)
      if(result?.error) {
        useError.value = result.error
        return
      }
      win.visible = false
    }

    // Apply Template's window goes with its project when that closes another way (Close Project, Cmd+W)
    const { flags } = useFlags()
    watch(() => flags.stageLoaded, (loaded) => {
      if(!loaded && win.visible && win.apply && !applying.value) close()
    })

    const onKey = (e) => {
      if(applying.value) return
      if(e.key === 'Escape') close()
      else if(e.key === 'Enter' && usable.value) use()
    }

    return { win, root, ready, chosen, applying, entry, file, useError, fileFacts, fileWarnings, kindError, usable, choose, chooseFile, close, use, onKey }
  }
}
</script>

<style>
/* the look of the export window (ModalExport.vue) and of the connection window (ModalClaudeCode.vue) */
.tp-modal { position: fixed; inset: 0; z-index: 45000; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; outline: none; }
.tp-box { width: 720px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow-y: auto; background: #222224; border-radius: 6px; padding: 14px 18px 16px; box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; font-size: 13px; color: #d6d6d6; }
.tp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; color: #fff; font-size: 15px; font-weight: 600; user-select: none; }
.tp-head i.fa-xmark { color: #9a9a9d; cursor: pointer; }
.tp-head i.fa-xmark:hover { color: #fff; }
.tp-head span i { margin-right: 4px; color: #b9b9bc; }
.tp-intro { margin: -4px 0 12px; font-size: 12px; color: #9a9a9d; line-height: 1.45; }
.tp-body { display: flex; gap: 16px; min-height: 330px; }
.tp-list { flex: 0 0 190px; user-select: none; }
.tp-item { display: flex; align-items: center; gap: 9px; padding: 6px 8px; border-radius: 4px; color: #d6d6d6; cursor: pointer; }
.tp-item i { width: 16px; text-align: center; color: #8aa596; }
.tp-item:hover { background: #2e2e31; }
.tp-item.active { background: #4c6b5e; color: #fff; }
.tp-item.active i { color: #fff; }
.tp-sep { height: 1px; background: #333336; margin: 6px 0; }
.tp-detail { flex: 1; min-width: 0; }
.tp-preview { position: relative; width: 100%; aspect-ratio: 16 / 9; background: #151517; border-radius: 4px; overflow: hidden; }
.tp-preview video { width: 100%; height: 100%; object-fit: contain; display: block; }
.tp-nopreview { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: #6a6a6d; }
.tp-nopreview i { font-size: 28px; }
.tp-name { margin-top: 10px; color: #fff; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tp-name i { color: #b9b9bc; margin-right: 4px; }
.tp-text { margin-top: 6px; line-height: 1.45; }
.tp-facts { margin-top: 6px; font-size: 12px; color: #b9b9bc; }
.tp-note { margin-top: 8px; font-size: 12px; color: #9a9a9d; line-height: 1.45; }
.tp-warn { display: flex; gap: 6px; margin-top: 8px; font-size: 12px; color: #e6c97a; line-height: 1.45; }
.tp-warn i { margin-top: 2px; }
.tp-error { margin-top: 8px; font-size: 12px; color: #e8a0a0; line-height: 1.45; }
.tp-actions { margin-top: 10px; }
.tp-box button { background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: 5px 12px; cursor: pointer; font-size: 13px; white-space: nowrap; }
.tp-box button:disabled { opacity: .5; cursor: default; }
.tp-box button.tp-secondary { background: #3a3a3d; }
.tp-foot { display: flex; justify-content: flex-end; gap: 6px; margin-top: 16px; }
.tp-foot-error { text-align: right; }
</style>
