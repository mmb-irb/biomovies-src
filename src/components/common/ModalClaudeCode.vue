<template>
  <!-- Assistant > Claude Code Connection... (main-process/claudeCode.js 'show-claude-code'), on the start screen and in
       the editor (App.vue): turning the connection on and off, with the Claude Code sessions connected (kept up to date,
       'claude-code-status'). Only when Claude Code does not have the biomovies tools (or they run a copy of biomovies
       that is gone): a button that gives them, and, if that fails, the command to run in a terminal. The same look as
       the export window. -->
  <div v-if="connection.visible" ref="root" class="cc-modal" tabindex="-1" @keydown.stop="onKey" @mousedown.self="close">
    <div class="cc-box">
      <div class="cc-head">
        <span><i class="fa-solid fa-wand-magic-sparkles"></i> Claude Code</span>
        <i class="fa-solid fa-xmark" @click="close"></i>
      </div>

      <div class="cc-row">
        <span class="cc-label">Connection</span>
        <button type="button" :class="['cc-switch', { on: connection.on }]" :disabled="turning" @click="turn">
          <span></span>
        </button>
        <span class="cc-state">{{ connection.on ? 'On' : 'Off' }}</span>
      </div>
      <div :class="['cc-status', statusKind]"><i :class="statusIcon"></i> {{ statusText }}</div>

      <div class="cc-note">While it is on, Claude Code (in VS Code or a terminal) can make and change movies here when you ask it.</div>

      <template v-if="connection.setup !== 'added' || added">
        <div class="cc-setup">
          <div v-if="!added || !added.ok" class="cc-note">{{ connection.setup === 'gone' ? 'Claude Code\'s biomovies tools run a copy of biomovies that is no longer there.' : 'Claude Code does not have the biomovies tools yet.' }}</div>
          <div class="cc-actions">
            <button type="button" :disabled="adding" @click="add"><i v-if="adding" class="fa-solid fa-spinner fa-spin"></i> {{ connection.setup === 'gone' ? 'Update Claude Code' : 'Add to Claude Code' }}</button>
          </div>
          <div v-if="added" :class="['cc-result', added.ok ? 'ok' : 'error']">{{ added.message }}</div>
          <template v-if="added && !added.ok">
            <div class="cc-note">Instead, run this in a terminal where the <code>claude</code> command works:</div>
            <div class="cc-command">
              <code>{{ connection.command }}</code>
              <button type="button" class="cc-secondary" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
            </div>
          </template>
        </div>
      </template>

      <div class="cc-actions cc-end">
        <button type="button" class="cc-secondary" @click="close">Close</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, nextTick } from 'vue'
import { claudeCodeConnection } from '@/modules/commands/claudeCode'

export default {
  name: 'ModalClaudeCode',
  setup() {
    const ipcRenderer = window.ipcRenderer
    const connection = claudeCodeConnection
    const root = ref(null)
    const turning = ref(false)
    const adding = ref(false)
    // the last "Add to Claude Code" while the window is open: { ok, message }
    const added = ref(null)
    const copied = ref(false)
    let copiedTimer = null

    watch(() => connection.visible, (visible) => {
      if(!visible) return
      added.value = null
      copied.value = false
      nextTick(() => root.value?.focus())
    })

    const statusKind = computed(() => connection.error ? 'error' : connection.on && connection.sessions ? 'ok' : '')
    const statusIcon = computed(() => connection.error ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle')
    const statusText = computed(() => {
      if(connection.error) return `It could not be turned on: ${connection.error}.`
      if(!connection.on) return 'Claude Code cannot use biomovies.'
      if(connection.sessions) return `${connection.sessions} Claude Code session${connection.sessions === 1 ? ' is' : 's are'} connected.`
      return 'No Claude Code session is connected.'
    })

    const turn = async () => {
      turning.value = true
      try {
        Object.assign(connection, await ipcRenderer.invoke('claude-code-turn', !connection.on))
      } finally {
        turning.value = false
      }
    }

    // also turns the connection on (main-process/claudeCode.js addToClaudeCode)
    const add = async () => {
      adding.value = true
      added.value = null
      try {
        const { setup, ...result } = await ipcRenderer.invoke('claude-code-add')
        added.value = result
        connection.setup = setup
      } catch(e) {
        added.value = { ok: false, message: `It could not be added: ${e.message || e}` }
      } finally {
        adding.value = false
      }
    }

    const copy = async () => {
      await ipcRenderer.invoke('claude-code-copy')
      copied.value = true
      clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => { copied.value = false }, 2000)
    }

    const close = () => {
      connection.visible = false
    }

    const onKey = (e) => {
      if(e.key === 'Escape') close()
    }

    return { connection, root, turning, adding, added, copied, statusKind, statusIcon, statusText, turn, add, copy, close, onKey }
  }
}
</script>

<style>
/* the look of the export window (ModalExport.vue); over the start screen and the editor, and over Claude Code's working
   overlay (ClaudeCodeWorking.vue), under the project loader (LoaderProject.vue) */
.cc-modal { position: fixed; inset: 0; z-index: 45000; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; outline: none; }
.cc-box { width: 460px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow-y: auto; background: #222224; border-radius: 6px; padding: 14px 18px 16px; box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; font-size: 13px; color: #d6d6d6; }
.cc-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; color: #fff; font-size: 15px; font-weight: 600; user-select: none; }
.cc-head i.fa-xmark { color: #9a9a9d; cursor: pointer; }
.cc-head i.fa-xmark:hover { color: #fff; }
.cc-head span i { margin-right: 4px; color: #b9b9bc; }
.cc-row { display: flex; align-items: center; gap: 10px; }
.cc-label { width: 80px; color: #b9b9bc; }
.cc-state { color: #e6e6e6; }
.cc-box button { background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: 5px 12px; cursor: pointer; font-size: 13px; white-space: nowrap; }
.cc-box button:disabled { opacity: .5; cursor: default; }
.cc-box button.cc-secondary { background: #3a3a3d; }
/* the switch: grey when off, green when on */
.cc-box button.cc-switch { position: relative; width: 36px; height: 20px; border-radius: 10px; background: #4a4a4d; padding: 0; transition: background .15s; }
.cc-box button.cc-switch span { position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: #9a9a9d; transition: left .15s, background .15s; }
.cc-box button.cc-switch.on { background: #4c6b5e; }
.cc-box button.cc-switch.on span { left: 19px; background: #fff; }
.cc-status { margin: 8px 0 0 90px; font-size: 12px; color: #9a9a9d; }
.cc-status i { font-size: 8px; vertical-align: middle; margin-right: 4px; }
.cc-status.ok { color: #8fcf9a; }
.cc-status.error { color: #e8a0a0; }
.cc-status.error i { font-size: 12px; }
.cc-note { margin-top: 10px; font-size: 12px; color: #9a9a9d; line-height: 1.45; }
.cc-note code { color: #d6d6d6; }
.cc-setup { margin-top: 14px; padding-top: 4px; border-top: 1px solid #333336; }
.cc-actions { display: flex; gap: 6px; margin-top: 10px; }
.cc-actions.cc-end { justify-content: flex-end; margin-top: 16px; }
.cc-result { margin-top: 6px; font-size: 12px; }
.cc-result.ok { color: #8fcf9a; }
.cc-result.error { color: #e8a0a0; }
.cc-command { display: flex; gap: 6px; align-items: flex-start; margin-top: 6px; }
.cc-command code { flex: 1; min-width: 0; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; padding: 5px 8px; font-size: 11px; color: #b9b9bc; word-break: break-all; user-select: all; }
</style>
