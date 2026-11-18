<template>
  <router-view/>
  <!-- the Claude Code connection's window and the lock while Claude works: on the start screen and in the editor -->
  <ClaudeCodeWorking />
  <ModalClaudeCode />
  <!-- New Project from Template (roadmap item 27) -->
  <ModalTemplates />
  <!-- updates (roadmap item 7) -->
  <ModalUpdate />
  <!-- the tours (roadmap item 48): their window, and a tour playing over the app -->
  <ModalTours />
  <TourOverlay />
</template>

<script>
import { runScriptFile } from '@/modules/commands/runner'
import { handleClaudeCodeCall, cancelClaudeCodeCall, claudeCodeScript, claudeCodeConnection, stopWork } from '@/modules/commands/claudeCode'
import { openAssistantPanel } from '@/modules/assistant/assistantPanel'
import ModalClaudeCode from '@/components/common/ModalClaudeCode'
import ClaudeCodeWorking from '@/components/common/ClaudeCodeWorking'
import ModalTemplates from '@/components/common/ModalTemplates'
import { templateWindow } from '@/modules/templates/templateWindow'
import ModalUpdate from '@/components/common/ModalUpdate'
import { updateState } from '@/modules/common/updates'
import ModalTours from '@/components/common/ModalTours'
import TourOverlay from '@/components/common/TourOverlay'
import { showTours } from '@/modules/tours/tourEngine'

export default {
  components: { ModalClaudeCode, ClaudeCodeWorking, ModalTemplates, ModalUpdate, ModalTours, TourOverlay },
  setup() {
    // Assistant > Run Script... (main-process/scripts.js): a script of the editor's commands, on the start screen or in
    // the editor, so listened to here, where it is not removed with a project (roadmap item 9)
    window.ipcRenderer.on('run-script', (payload) => runScriptFile(payload))
    // Help > Tours... (main-process/menu.js): the tours window
    // a block, not `() => showTours()`: what a handler returns goes back through the preload's bridge, and a reactive
    // object cannot be cloned there ("An object could not be cloned", Help > Tours… with a project open)
    window.ipcRenderer.on('show-tours', () => { showTours() })
    // the assistant connection (main-process/claudeCode.js: Claude Code, opencode): its calls, and what it ran for
    // Assistant > Save the Assistant's Commands as Script...
    window.ipcRenderer.on('claude-code-call', (call) => handleClaudeCodeCall(call))
    window.ipcRenderer.on('claude-code-cancel', (id) => cancelClaudeCodeCall(id))
    // Assistant > Assistant Panel (Cmd/Ctrl+L): the in-app assistant's panel, in the editor or beside the start dialog
    window.ipcRenderer.on('assistant-panel', () => openAssistantPanel())
    window.ipcRenderer.on('claude-code-get-script', () => window.ipcRenderer.invoke('claude-code-save-script', claudeCodeScript()))
    // its window (Assistant > Connection...) and its state, kept up to date; with no session left, or the
    // connection off, nobody is working: the editor is unlocked
    const setConnection = (status) => {
      Object.assign(claudeCodeConnection, status)
      if(!status.on || !status.sessions) stopWork('gone')
    }
    window.ipcRenderer.on('show-claude-code', (status) => {
      setConnection(status)
      claudeCodeConnection.visible = true
    })
    window.ipcRenderer.on('claude-code-status', setConnection)
    window.ipcRenderer.invoke('claude-code-status').then(setConnection)
    // the templates window (main-process/templateImport.js)
    window.ipcRenderer.on('show-templates', (options) => {
      Object.assign(templateWindow, { visible: true, apply: !!options?.apply, trajectory: !!options?.trajectory })
    })
    // a newer release (main-process/updates.js), and Check for Updates...'s answer in the update window
    window.ipcRenderer.on('update-available', (release) => { updateState.release = release })
    window.ipcRenderer.invoke('update-latest').then(({ release }) => { if(release) updateState.release = release })
    window.ipcRenderer.on('show-update', ({ current, release, upToDate, error }) => {
      Object.assign(updateState, { current, upToDate: !!upToDate, error: error || null, visible: true })
      if(release) updateState.release = release
    })
    // Apply Template: the project is closing for the new one
    window.ipcRenderer.on('templates-hide', () => { templateWindow.visible = false })
  }
}
</script>

<style>
#app {
  font-family: Figtree, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
  position:absolute; left:0; top:0; width:100%; height:100%; overflow: hidden;
}
</style>
