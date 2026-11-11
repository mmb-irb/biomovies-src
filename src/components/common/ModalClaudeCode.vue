<template>
  <!-- Assistant > Connection... (main-process/claudeCode.js 'show-claude-code'), on the start screen and in the editor
       (App.vue): turning the connection on and off, with the sessions connected by assistant, Claude Code's, Claude
       Desktop's, opencode's and VS Code's Copilot's (kept up to date, 'claude-code-status'). For each assistant, only what there is to do: when it does
       not have the biomovies tools (or they run a copy of biomovies that is gone), a button that gives them, and, if that
       fails, the command to run or the lines to paste; for opencode once it has them, whether it gets pictures (its
       models often read text only). The same look as the export window. -->
  <div v-if="connection.visible" ref="root" class="cc-modal" tabindex="-1" @keydown.stop="onKey" @mousedown.self="close">
    <div :class="['cc-box', { 'cc-wide': tab === 'app' }]">
      <div class="cc-head">
        <span><i class="fa-solid fa-wand-magic-sparkles"></i> Assistant</span>
        <i class="fa-solid fa-xmark" @click="close"></i>
      </div>
      <!-- the assistant in biomovies (its model: AssistantSettings.vue), and the assistants of other apps -->
      <div class="cc-tabs" role="tablist">
        <button type="button" role="tab" :aria-selected="tab === 'app'" :class="{ on: tab === 'app' }" @click="tab = 'app'">In biomovies</button>
        <button type="button" role="tab" :aria-selected="tab === 'apps'" :class="{ on: tab === 'apps' }" @click="tab = 'apps'" title="Claude Code, Claude Desktop, opencode, VS Code's Copilot and other apps that use MCP">Other apps (MCP)</button>
      </div>
      <AssistantSettings v-if="tab === 'app'" @close="close" />
      <template v-else>
      <div class="cc-row">
        <span class="cc-label">Connection</span>
        <button type="button" :class="['cc-switch', { on: connection.on }]" :disabled="turning" @click="turn">
          <span></span>
        </button>
        <span class="cc-state">{{ connection.on ? 'On' : 'Off' }}</span>
      </div>
      <div :class="['cc-status', statusKind]"><i :class="statusIcon"></i> {{ statusText }}</div>

      <div class="cc-note">While it is on, Claude Code, Claude Desktop, opencode or VS Code's Copilot can make and change movies here when you ask them.</div>

      <div v-if="connection.setup.claudeCode !== 'added' || added.claudeCode" class="cc-setup">
        <div class="cc-section">Claude Code</div>
        <div v-if="!added.claudeCode || !added.claudeCode.ok" class="cc-note">{{ connection.setup.claudeCode === 'gone' ? 'Its biomovies tools run a copy of biomovies that is no longer there.' : 'It does not have the biomovies tools yet.' }}</div>
        <div class="cc-actions">
          <button type="button" :disabled="adding.claudeCode" @click="add('claudeCode')"><i v-if="adding.claudeCode" class="fa-solid fa-spinner fa-spin"></i> {{ connection.setup.claudeCode === 'gone' ? 'Update Claude Code' : 'Add to Claude Code' }}</button>
        </div>
        <div v-if="added.claudeCode" :class="['cc-result', added.claudeCode.ok ? 'ok' : 'error']">{{ added.claudeCode.message }}</div>
        <template v-if="added.claudeCode && !added.claudeCode.ok">
          <div class="cc-note">Instead, run this in a terminal where the <code>claude</code> command works:</div>
          <div class="cc-command">
            <code>{{ connection.command }}</code>
            <button type="button" class="cc-secondary" @click="copy('claudeCode')">{{ copied === 'claudeCode' ? 'Copied' : 'Copy' }}</button>
          </div>
        </template>
      </div>

      <!-- Claude Desktop: its chats, Cowork and Code tab (main-process/claudeDesktop.js); Add only with it closed -->
      <div v-if="connection.setup.claudeDesktop && connection.setup.claudeDesktop !== 'absent' && (connection.setup.claudeDesktop !== 'added' || added.claudeDesktop)" class="cc-setup">
        <div class="cc-section">Claude Desktop</div>
        <div v-if="!added.claudeDesktop || !added.claudeDesktop.ok" class="cc-note">{{ connection.setup.claudeDesktop === 'gone' ? 'Its biomovies tools run a copy of biomovies that is no longer there.' : 'Its chats, Cowork and Code tab do not have the biomovies tools yet. Quit Claude Desktop before adding them: it reads them when it starts.' }}</div>
        <div class="cc-actions">
          <button type="button" :disabled="adding.claudeDesktop" @click="add('claudeDesktop')"><i v-if="adding.claudeDesktop" class="fa-solid fa-spinner fa-spin"></i> {{ connection.setup.claudeDesktop === 'gone' ? 'Update Claude Desktop' : 'Add to Claude Desktop' }}</button>
        </div>
        <div v-if="added.claudeDesktop" :class="['cc-result', added.claudeDesktop.ok ? 'ok' : 'error']">{{ added.claudeDesktop.message }}</div>
        <div v-if="added.claudeDesktop && !added.claudeDesktop.ok && !added.claudeDesktop.retry" class="cc-command">
          <code class="cc-lines">{{ connection.claudeDesktopSnippet }}</code>
          <button type="button" class="cc-secondary" @click="copy('claudeDesktop')">{{ copied === 'claudeDesktop' ? 'Copied' : 'Copy' }}</button>
        </div>
      </div>

      <div v-if="connection.setup.opencode !== 'absent' || added.opencode" class="cc-setup">
        <div class="cc-section">opencode</div>
        <template v-if="connection.setup.opencode !== 'added' || added.opencode">
          <div v-if="!added.opencode || !added.opencode.ok" class="cc-note">{{ connection.setup.opencode === 'gone' ? 'Its biomovies tools run a copy of biomovies that is no longer there.' : 'It does not have the biomovies tools yet.' }}</div>
          <div class="cc-actions">
            <button type="button" :disabled="adding.opencode" @click="add('opencode')"><i v-if="adding.opencode" class="fa-solid fa-spinner fa-spin"></i> {{ connection.setup.opencode === 'gone' ? 'Update opencode' : 'Add to opencode' }}</button>
          </div>
          <div v-if="added.opencode" :class="['cc-result', added.opencode.ok ? 'ok' : 'error']">{{ added.opencode.message }}</div>
          <div v-if="added.opencode && !added.opencode.ok" class="cc-command">
            <code class="cc-lines">{{ connection.opencodeSnippet }}</code>
            <button type="button" class="cc-secondary" @click="copy('opencode')">{{ copied === 'opencode' ? 'Copied' : 'Copy' }}</button>
          </div>
        </template>
        <template v-if="connection.setup.opencode === 'added'">
          <div class="cc-row cc-gap">
            <span class="cc-label">Pictures</span>
            <button type="button" :class="['cc-switch', { on: connection.pictures.opencode }]" :disabled="switching" @click="turnPictures">
              <span></span>
            </button>
            <span class="cc-state">{{ connection.pictures.opencode ? 'On' : 'Off' }}</span>
          </div>
          <div class="cc-note">{{ connection.pictures.opencode ? 'opencode gets the pictures of the movie it checks: for a model that sees images.' : 'opencode gets the measurements of the movie it checks (cut, small, under a text), not its pictures: for a model that reads text only.' }}</div>
        </template>
      </div>

      <div v-if="connection.setup.vscode && connection.setup.vscode !== 'absent' && (connection.setup.vscode !== 'added' || added.vscode)" class="cc-setup">
        <div class="cc-section">VS Code (Copilot)</div>
        <div v-if="!added.vscode || !added.vscode.ok" class="cc-note">{{ connection.setup.vscode === 'gone' ? 'Its biomovies tools run a copy of biomovies that is no longer there.' : 'Its chat (Copilot, in Agent mode) does not have the biomovies tools yet.' }}</div>
        <div class="cc-actions">
          <button type="button" :disabled="adding.vscode" @click="add('vscode')"><i v-if="adding.vscode" class="fa-solid fa-spinner fa-spin"></i> {{ connection.setup.vscode === 'gone' ? 'Update VS Code' : 'Add to VS Code' }}</button>
        </div>
        <div v-if="added.vscode" :class="['cc-result', added.vscode.ok ? 'ok' : 'error']">{{ added.vscode.message }}</div>
        <div v-if="added.vscode && !added.vscode.ok" class="cc-command">
          <code class="cc-lines">{{ connection.vscodeSnippet }}</code>
          <button type="button" class="cc-secondary" @click="copy('vscode')">{{ copied === 'vscode' ? 'Copied' : 'Copy' }}</button>
        </div>
      </div>

      <div class="cc-actions cc-end">
        <button type="button" class="cc-secondary" @click="close">Close</button>
      </div>
      </template>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { claudeCodeConnection } from '@/modules/commands/claudeCode'
import AssistantSettings from '@/components/common/AssistantSettings'


// "1 Claude Code session and 2 opencode sessions"
const sessionsText = (assistants) => {
  const parts = Object.entries(assistants).map(([name, n]) => `${n} ${name} session${n === 1 ? '' : 's'}`)
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

export default {
  name: 'ModalClaudeCode',
  components: { AssistantSettings },
  setup() {
    const ipcRenderer = window.ipcRenderer
    const connection = claudeCodeConnection
    const root = ref(null)
    const turning = ref(false)
    const switching = ref(false)
    // per assistant ('claudeCode', 'opencode', 'vscode'): adding now, the last Add while the window is open ({ ok, message })
    const adding = reactive({ claudeCode: false, claudeDesktop: false, opencode: false, vscode: false })
    const added = reactive({ claudeCode: null, claudeDesktop: null, opencode: null, vscode: null })
    // which was copied a moment ago
    const copied = ref(null)
    // the tab shown (claudeCode.js claudeCodeConnection.tab: the panel opens the window on 'app')
    const tab = computed({ get: () => connection.tab, set: (value) => { connection.tab = value } })
    let copiedTimer = null

    watch(() => connection.visible, (visible) => {
      if(!visible) return
      added.claudeCode = null
      added.claudeDesktop = null
      added.opencode = null
      added.vscode = null
      copied.value = null
      nextTick(() => root.value?.focus())
    })

    const statusKind = computed(() => connection.error ? 'error' : connection.on && connection.sessions ? 'ok' : '')
    const statusIcon = computed(() => connection.error ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle')
    const statusText = computed(() => {
      if(connection.error) return `It could not be turned on: ${connection.error}.`
      if(!connection.on) return 'No assistant can use biomovies.'
      if(connection.sessions) return `${sessionsText(connection.assistants || {})} ${connection.sessions === 1 ? 'is' : 'are'} connected.`
      return 'No assistant session is connected.'
    })

    const turn = async () => {
      turning.value = true
      try {
        Object.assign(connection, await ipcRenderer.invoke('claude-code-turn', !connection.on))
      } finally {
        turning.value = false
      }
    }

    const turnPictures = async () => {
      switching.value = true
      try {
        Object.assign(connection, await ipcRenderer.invoke('assistant-pictures', !connection.pictures.opencode))
      } finally {
        switching.value = false
      }
    }

    // also turns the connection on (main-process/claudeCode.js addToClaudeCode, addToOpencode)
    const add = async (assistant) => {
      adding[assistant] = true
      added[assistant] = null
      try {
        const { setup, ...result } = await ipcRenderer.invoke({ claudeDesktop: 'claude-desktop-add', opencode: 'opencode-add', vscode: 'vscode-add' }[assistant] || 'claude-code-add')
        added[assistant] = result
        connection.setup = setup
      } catch(e) {
        added[assistant] = { ok: false, message: `It could not be added: ${e.message || e}` }
      } finally {
        adding[assistant] = false
      }
    }

    const copy = async (assistant) => {
      await ipcRenderer.invoke({ claudeDesktop: 'claude-desktop-copy', opencode: 'opencode-copy', vscode: 'vscode-copy' }[assistant] || 'claude-code-copy')
      copied.value = assistant
      clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => { copied.value = null }, 2000)
    }

    const close = () => {
      connection.visible = false
    }

    const onKey = (e) => {
      if(e.key === 'Escape') close()
    }
    // Esc also when the window has lost the keyboard (a button it holds is disabled while it works, e.g. the switch
    // while the connection turns on: the focus goes to the page, and Esc used to do nothing)
    const onPageKey = (e) => {
      if(connection.visible && e.key === 'Escape') close()
    }
    onMounted(() => window.addEventListener('keydown', onPageKey))
    onBeforeUnmount(() => window.removeEventListener('keydown', onPageKey))

    return { connection, root, tab, turning, switching, adding, added, copied, statusKind, statusIcon, statusText, turn, turnPictures, add, copy, close, onKey }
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
.cc-box.cc-wide { width: 640px; }
.cc-tabs { display: flex; gap: 18px; border-bottom: 1px solid #3a3a3d; margin-bottom: 14px; }
.cc-box .cc-tabs button { background: transparent; border-radius: 0; padding: 0 0 8px; color: #9a9a9d; font-weight: 600; border-bottom: 2px solid transparent; }
.cc-box .cc-tabs button.on { color: #fff; border-bottom-color: #6b9080; }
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
.cc-section { margin-top: 8px; color: #e6e6e6; font-weight: 600; }
.cc-row.cc-gap { margin-top: 8px; }
.cc-command code.cc-lines { white-space: pre; word-break: normal; overflow-x: auto; }
.cc-actions { display: flex; gap: 6px; margin-top: 10px; }
.cc-actions.cc-end { justify-content: flex-end; margin-top: 16px; }
.cc-result { margin-top: 6px; font-size: 12px; }
.cc-result.ok { color: #8fcf9a; }
.cc-result.error { color: #e8a0a0; }
.cc-command { display: flex; gap: 6px; align-items: flex-start; margin-top: 6px; }
.cc-command code { flex: 1; min-width: 0; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; padding: 5px 8px; font-size: 11px; color: #b9b9bc; word-break: break-all; user-select: all; }
</style>
