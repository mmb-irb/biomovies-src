<template>
  <!-- The in-app assistant's panel (roadmap item 9, part 4, step 3; the mockup of 2026-11-09): the editor's right column
       (Main.vue, the Assistant tab) or beside the start dialog (Home.vue, `start`). The user's requests and the replies
       (each with its steps, its tokens, Undo all of it and Preview the movie), the request box, Stop while it works.
       The conversation and the loop: modules/assistant/assistantLoop.js. -->
  <section :class="['ap', { 'ap-start': start }]" aria-label="Assistant">
    <div class="ap-head">
      <span class="ap-model" :title="current.model ? `${current.model} · ${current.providerName}` : ''">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
        <template v-if="current.model">{{ current.model }} <span class="ap-faint">· {{ current.providerName }}</span></template>
        <template v-else>No model chosen</template>
      </span>
      <a href="#" class="ap-icon" title="The assistant's settings (Assistant > Connection)" @click.prevent="openSettings"><i class="fa-solid fa-gear"></i></a>
      <a v-if="assistant.messages.length && !assistant.working" href="#" class="ap-icon" title="New conversation: the assistant forgets the earlier requests" @click.prevent="newConversation"><i class="fa-solid fa-broom"></i></a>
      <a v-if="start && !assistant.working" href="#" class="ap-icon" title="Close" @click.prevent="$emit('close')"><i class="fa-solid fa-xmark"></i></a>
    </div>

    <div ref="scroller" class="ap-body">
      <!-- nothing asked yet -->
      <template v-if="!assistant.messages.length">
        <p class="ap-intro">{{ start ? 'Start a movie from a request: the assistant opens the structure and builds the movie in the editor.' : 'Ask for a movie, or for a change to this one: the assistant builds it in the editor while you watch.' }}</p>
        <template v-if="ready">
          <p class="ap-label">For example</p>
          <button v-for="example in examples" :key="example" type="button" class="ap-example" @click="useExample(example)">{{ example }}</button>
        </template>
        <div v-else class="ap-setup">
          <p>{{ current.model ? `${current.providerName} needs your key: paste it in the settings.` : 'Choose a provider and a model first (your own key; some have a free tier, and a model on this computer needs none).' }}</p>
          <button type="button" class="ap-button" @click="openSettings">Set up the assistant</button>
        </div>
      </template>

      <template v-for="(message, i) in assistant.messages" :key="i">
        <div v-if="message.role === 'user'" class="ap-user">{{ message.text }}</div>
        <div v-else class="ap-reply">
          <button v-if="message.steps.length" type="button" class="ap-steps-toggle" @click="message.open = !message.open">
            <i :class="message.open ? 'fa-solid fa-chevron-down' : 'fa-solid fa-chevron-right'"></i>
            {{ message.steps.length }} step{{ message.steps.length === 1 ? '' : 's' }}<template v-if="failed(message)"> · {{ failed(message) }} failed</template>
          </button>
          <ol v-if="message.open || (isLast(i) && assistant.working)" class="ap-steps">
            <li v-for="(step, j) in message.steps" :key="j" :class="{ 'ap-failed': step.ok === false }">
              <i :class="step.ok === null ? 'fa-solid fa-spinner fa-spin' : step.ok ? 'fa-solid fa-check' : 'fa-solid fa-xmark'"></i> {{ step.name }}
            </li>
          </ol>
          <div v-if="message.text" class="ap-text" v-html="render(message.text)"></div>
          <div v-if="isLast(i) && assistant.working" class="ap-working">
            <span v-if="assistant.streaming" class="ap-streaming">{{ tail(assistant.streaming) }}</span>
            <span v-else class="ap-faint"><i class="fa-solid fa-spinner fa-spin"></i> {{ stepText }}</span>
          </div>
          <div v-if="message.error" class="ap-error">{{ message.error }}</div>
          <template v-if="!(isLast(i) && assistant.working)">
            <div v-if="message.changed" class="ap-actions">
              <button type="button" class="ap-button ap-outline" :disabled="!canUndo(message)" :title="canUndo(message) ? 'Undo everything this request did, in one step' : (message.undone ? 'Undone' : 'Something was done after it: undo step by step (Edit > Undo)')" @click="undo(message)">
                <i class="fa-solid fa-rotate-left"></i> {{ message.undone ? 'Undone' : 'Undo all of it' }}
              </button>
              <button type="button" class="ap-button ap-outline" :disabled="!editorOpen" @click="preview">Preview the movie</button>
            </div>
            <p v-if="message.usage && message.usage.calls" class="ap-usage">This request: {{ message.usage.calls }} call{{ message.usage.calls === 1 ? '' : 's' }} to the model, about {{ tokens(message.usage) }} tokens.</p>
          </template>
        </div>
      </template>
    </div>

    <div class="ap-compose">
      <label for="ap-request" class="ap-label">Your request</label>
      <textarea id="ap-request" ref="box" v-model="panel.draft" rows="3" :disabled="assistant.working || !ready"
                :placeholder="start ? 'A PDB code, an AlphaFold model, an MDposit simulation…' : 'Ask for a change: make clip 2 longer, colour the ligand yellow…'"
                @keydown.enter.exact.prevent="send"></textarea>
      <div class="ap-send">
        <span class="ap-faint ap-hint">{{ assistant.working ? 'Esc or Stop stops it' : 'Enter sends · Shift+Enter: a new line' }}</span>
        <button v-if="assistant.working" type="button" class="ap-button ap-stop" @click="stop">Stop</button>
        <button v-else-if="ready" type="button" class="ap-button" :disabled="!panel.draft.trim()" @click="send">Send</button>
        <button v-else type="button" class="ap-button" @click="openSettings">Set up the assistant</button>
      </div>
    </div>
    <!-- what is sent to the provider, before the session's first request (until "Do not show this again") -->
    <AssistantNotice v-if="noticeOpen" :provider-name="current.providerName" :local="current.local" :pictures="current.pictures" @continue="acceptNotice" @cancel="noticeOpen = false" />
  </section>
</template>

<script>
import { ref, reactive, computed, watch, nextTick, onMounted } from 'vue'
import { assistant, ask, stopAssistant, clearConversation, canUndoReply, undoReply, previewMovie } from '@/modules/assistant/assistantLoop'
import { assistantPanel } from '@/modules/assistant/assistantPanel'
import AssistantNotice from '@/components/common/AssistantNotice.vue'
import { claudeCodeConnection, claudeCodeWork } from '@/modules/commands/claudeCode'

const escapeHTML = (text) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export default {
  name: 'AssistantPanel',
  components: { AssistantNotice },
  props: { start: { type: Boolean, default: false } },
  emits: ['close'],
  setup(props) {
    const panel = assistantPanel
    const box = ref(null)
    const scroller = ref(null)
    const current = reactive({ model: '', providerName: '', pictures: false, keySaved: false, local: false, noticeHidden: false })
    // ready to take a request: a model chosen, and a key saved when the provider needs one (main-process/assistant.js
    // 'assistant-current'; a model on this computer needs none); else the panel asks to set it up
    const ready = computed(() => !!current.model && current.keySaved)
    const refresh = async () => Object.assign(current, await window.ipcRenderer.invoke('assistant-current'))
    onMounted(refresh)
    // the settings changed: the model line follows
    watch(() => claudeCodeConnection.visible, (visible) => { if(!visible) refresh() })

    const examples = computed(() => props.start
      ? ['A 20-second movie of 1HSG showing how the inhibitor sits in the protease', 'The AlphaFold model of P69905 coloured by confidence, turning slowly', 'A movie of the MDposit simulation MD-A00008 playing its trajectory']
      : ['Make the first clip turn more slowly', 'Add a close-up of the ligand with the residues around it', 'Colour the protein by secondary structure in every clip'])

    const editorOpen = computed(() => !props.start)
    const isLast = (i) => i === assistant.messages.length - 1
    const failed = (message) => message.steps.filter(step => step.ok === false).length
    const tokens = (usage) => Math.round((usage.input + usage.output) / 1000) * 1000 >= 1000
      ? `${(Math.round((usage.input + usage.output) / 1000) * 1000).toLocaleString('en')}`
      : `${usage.input + usage.output}`
    // the last few lines of the text on the way
    const tail = (text) => text.length > 400 ? `…${text.slice(-400)}` : text
    const stepText = computed(() => claudeCodeWork.step || 'Thinking')
    // the model's text: plain, with **bold** and line breaks
    const render = (text) => escapeHTML(text).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`\n]+)`/g, '<code>$1</code>')

    // the undo history is reactive (structureHistory.js): read in the template, Undo all of it follows it
    const canUndo = (message) => canUndoReply(message)

    const scrollDown = () => nextTick(() => { if(scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight })
    watch(() => [assistant.messages.length, assistant.streaming, assistant.working], scrollDown)
    const focusBox = () => nextTick(() => box.value?.focus())
    watch(() => panel.focus, focusBox)
    onMounted(() => { scrollDown(); focusBox() })

    // "Before your first request": once a session (panel.noticeSeen), unless the user chose not to see it again
    const noticeOpen = ref(false)
    const send = async () => {
      const text = panel.draft.trim()
      if(!text || assistant.working || !ready.value) return
      if(!panel.noticeSeen) {
        await refresh()
        // the settings may have changed meanwhile (a key forgotten)
        if(!ready.value) return
        if(!current.noticeHidden) { noticeOpen.value = true; return }
      }
      panel.draft = ''
      await ask(text)
      focusBox()
    }
    const acceptNotice = async (hide) => {
      noticeOpen.value = false
      panel.noticeSeen = true
      if(hide) current.noticeHidden = await window.ipcRenderer.invoke('assistant-notice-hidden', true)
      send()
    }
    const useExample = (example) => { panel.draft = example; focusBox() }
    const stop = () => stopAssistant()
    const undo = (message) => undoReply(message)
    const preview = () => previewMovie()
    const newConversation = () => clearConversation()
    const openSettings = () => {
      claudeCodeConnection.tab = 'app'
      claudeCodeConnection.visible = true
    }

    return { panel, box, scroller, current, ready, assistant, examples, editorOpen, isLast, failed, tokens, tail, stepText, render, canUndo, send, useExample, stop, undo, preview, newConversation, openSettings, noticeOpen, acceptNotice }
  }
}
</script>

<style>
.ap { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--black-background); color: var(--light-text); font-size: 13px; text-align: left; }
.ap-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--table-odd, #333); }
.ap-model { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.ap-model i { margin-right: 4px; opacity: .7; }
.ap-faint { opacity: .6; }
.ap-icon, .ap-icon:hover { color: var(--light-text); opacity: .7; text-decoration: none; }
.ap-icon:hover { opacity: 1; }
.ap-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.ap-intro { margin: 0; line-height: 1.5; opacity: .85; }
.ap-label { margin: 6px 0 0; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; opacity: .6; }
.ap-example { text-align: left; font: inherit; color: var(--light-text); background: var(--table-odd, #2c2c2c); border: 1px solid rgba(128, 128, 128, .3); border-radius: 8px; padding: 9px 10px; cursor: pointer; }
.ap-example:hover { border-color: #6b9080; }
.ap-setup p { margin: 0 0 8px; line-height: 1.5; opacity: .85; }
.ap-user { align-self: flex-end; max-width: 88%; background: rgba(128, 128, 128, .22); border-radius: 12px 12px 2px 12px; padding: 8px 10px; white-space: pre-wrap; line-height: 1.45; }
.ap-reply { display: flex; flex-direction: column; gap: 8px; }
.ap-steps-toggle { align-self: flex-start; font: inherit; font-size: 12px; color: var(--light-text); opacity: .8; background: transparent; border: 1px solid rgba(128, 128, 128, .35); border-radius: 12px; padding: 3px 10px; cursor: pointer; }
.ap-steps-toggle i { margin-right: 4px; font-size: 10px; }
.ap-steps { margin: 0; padding-left: 4px; list-style: none; font-size: 12px; opacity: .85; display: flex; flex-direction: column; gap: 3px; }
.ap-steps i { width: 14px; color: #8fcf9a; }
.ap-steps .ap-failed i { color: #e8a0a0; }
.ap-text { white-space: pre-wrap; line-height: 1.5; }
.ap-text code { font-size: 12px; background: rgba(128, 128, 128, .2); padding: 0 3px; border-radius: 3px; }
.ap-working { font-size: 12px; }
.ap-streaming { white-space: pre-wrap; opacity: .7; }
.ap-error { color: #e8a0a0; font-size: 12px; line-height: 1.45; }
.ap-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.ap-usage { margin: 0; font-size: 12px; opacity: .65; background: rgba(128, 128, 128, .12); border-radius: 6px; padding: 6px 8px; }
.ap-compose { padding: 10px 12px; border-top: 1px solid var(--table-odd, #333); display: flex; flex-direction: column; gap: 6px; }
.ap-compose textarea { resize: none; font: inherit; color: var(--input-color, #f2f2f2); background: var(--input-background, #333); border: 1px solid rgba(128, 128, 128, .45); border-radius: 8px; padding: 8px; }
.ap-send { display: flex; align-items: center; gap: 8px; }
.ap-hint { flex: 1; font-size: 11px; }
.ap-button { font: inherit; font-weight: 600; border: 0; border-radius: 6px; padding: 6px 14px; background: #6b9080; color: #fff; cursor: pointer; }
.ap-button:disabled { opacity: .45; cursor: default; }
.ap-button.ap-outline { background: transparent; border: 1px solid rgba(128, 128, 128, .5); color: var(--light-text); font-weight: 500; padding: 5px 10px; }
.ap-button.ap-stop { background: #a35b5b; }
</style>
