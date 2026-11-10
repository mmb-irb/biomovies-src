<template>
  <!-- An assistant (Claude Code, opencode) working on a request (commands/claudeCode.js claudeCodeWork): the start screen or the editor behind a
       dim layer that takes the mouse and the keyboard, so nothing changes the movie while Claude builds it (the menu is
       locked too: main-process/menuLock.js). The movie stays in sight; the card is at the top, out of the stage's
       middle. Claude is stopped from Claude Code itself (Esc): during a call biomovies is told, and the editor is freed
       after the command running; between two calls it is not, so while it waits the card counts down to the unlock and
       Esc here unlocks it at once. When it stops, the card says why for a few seconds, without the layer. -->
  <!-- the in-app assistant's panel stays usable (a hole in the layer: its steps, Stop) -->
  <div v-if="work.working" ref="root" class="ccw-overlay" :style="holeStyle" tabindex="-1" @keydown.stop="onKey" @wheel.prevent @contextmenu.prevent></div>
  <!-- a click on the card keeps the keyboard on the layer (else it would go to the editor's own keys) -->
  <div v-if="work.working || work.notice" :class="['ccw-card', { 'ccw-notice': !work.working }]" @mousedown.prevent>
    <template v-if="work.working">
      <ProgressSpinner strokeWidth="5" animationDuration=".8s" class="ccw-spinner" />
      <div class="ccw-text">
        <div class="ccw-title">{{ work.assistant }} is working</div>
        <div v-if="work.title" class="ccw-request">{{ work.title }}</div>
        <!-- while it waits, what the assistant's last call did first: "Checked the movie: 2 issues found · waiting for Claude Code… 4 s" -->
        <div class="ccw-step"><template v-if="work.last">{{ work.last }} · {{ work.inApp ? 'thinking' : `waiting for ${work.assistant}` }}</template><template v-else>{{ work.step }}</template>…<span v-if="waited >= 1"> {{ waited }} s</span></div>
        <!-- the in-app assistant: Esc stops its request -->
        <div v-if="work.inApp" class="ccw-hint">Esc stops it.</div>
        <div v-else-if="waited >= HINT_AFTER" class="ccw-hint">If you stopped {{ work.assistant }}, press Esc to unlock the editor now (it unlocks by itself in {{ left }} s).</div>
      </div>
    </template>
    <template v-else>
      <i class="fa-solid fa-circle-info ccw-icon"></i>
      <div class="ccw-text"><div class="ccw-message">{{ work.notice }}</div></div>
    </template>
  </div>
</template>

<script>
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { claudeCodeWork, unlockWhileWaiting, stopInAppWork } from '@/modules/commands/claudeCode'

// seconds of waiting for Claude before the card says how to unlock
const HINT_AFTER = 10

export default {
  name: 'ClaudeCodeWorking',
  setup() {
    const work = claudeCodeWork
    const root = ref(null)
    // seconds since Claude's last call ended, and until the editor unlocks by itself
    const waited = ref(0)
    const left = ref(0)
    const tick = () => {
      const now = Date.now()
      waited.value = work.waitingSince === null ? 0 : Math.floor((now - work.waitingSince) / 1000)
      left.value = work.idleAt === null ? 0 : Math.max(0, Math.ceil((work.idleAt - now) / 1000))
    }
    // the in-app assistant's panel (AssistantPanel.vue), left out of the layer
    const hole = ref(null)
    const findHole = () => {
      const panel = work.working && work.inApp ? document.querySelector('.ap') : null
      const rect = panel?.getBoundingClientRect()
      hole.value = rect && rect.width > 0 ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null
    }
    const holeStyle = computed(() => {
      const h = hole.value
      if(!h) return {}
      return { clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${h.left}px ${h.top}px, ${h.right}px ${h.top}px, ${h.right}px ${h.bottom}px, ${h.left}px ${h.bottom}px, ${h.left}px ${h.top}px)` }
    })
    const ticker = setInterval(() => { tick(); findHole() }, 500)
    watch(() => [work.working, work.inApp], () => nextTick(findHole))
    onBeforeUnmount(() => clearInterval(ticker))
    watch(() => work.waitingSince, tick)

    // the keyboard here, not in a field of the editor (also after a project was created behind)
    const takeFocus = () => nextTick(() => {
      if(work.working && root.value && document.activeElement !== root.value) root.value.focus()
    })
    watch(() => [work.working, work.step], takeFocus)

    const onKey = (e) => {
      // Tab would reach the editor's fields behind
      if(e.key === 'Tab') e.preventDefault()
      // the in-app assistant stops (its request); an external one's wait ends
      if(e.key === 'Escape') { if(work.inApp) stopInAppWork(); else unlockWhileWaiting() }
    }

    return { work, root, waited, left, HINT_AFTER, onKey, holeStyle }
  }
}
</script>

<style>
/* over the start screen and the editor, under the connection window (ModalClaudeCode.vue) and the project loader */
.ccw-overlay { position: fixed; inset: 0; z-index: 40000; background: rgba(0, 0, 0, .3); outline: none; cursor: progress; }
.ccw-card {
  position: fixed; z-index: 40001; top: 48px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 14px; width: 520px; max-width: calc(100vw - 32px); box-sizing: border-box;
  padding: 14px 18px; background: #222224; color: #d6d6d6; border-radius: 6px; box-shadow: 0 12px 40px rgba(0, 0, 0, .5);
  text-align: left; cursor: progress;
}
/* the message after it stopped: the editor is free, the card lets the mouse through */
.ccw-card.ccw-notice { pointer-events: none; animation: ccw-fade 6s forwards; }
@keyframes ccw-fade { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
.ccw-spinner.p-progress-spinner { width: 32px; height: 32px; margin: 0; flex: 0 0 auto; }
.ccw-spinner .p-progress-spinner-circle { stroke: #8aa596 !important; }
.ccw-icon { flex: none; font-size: 22px; color: #8aa596; }
.ccw-text { flex: 1; min-width: 0; }
.ccw-title { font-size: 14px; color: #e6e6e6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ccw-request { margin-top: 3px; font-size: 13px; color: #c9d6cf; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ccw-step { margin-top: 3px; font-size: 12px; color: #9a9a9d; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ccw-hint { margin-top: 6px; font-size: 12px; color: #c9b77a; line-height: 1.4; }
.ccw-message { font-size: 13px; color: #e6e6e6; line-height: 1.45; }
</style>
