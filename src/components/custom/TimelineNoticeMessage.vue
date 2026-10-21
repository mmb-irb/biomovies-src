<template>
  <div
    :class="['tml-notice-message', `tml-notice-${message.severity || 'info'}`, { 'tml-notice-paused': paused }]"
    role="alert"
    aria-live="assertive"
    aria-atomic="true"
    @mouseenter="pause"
    @mouseleave="resume"
  >
    <i :class="['tml-notice-icon', icon]"></i>
    <div class="tml-notice-text">
      <span class="tml-notice-summary">{{ summary }}</span>
      <span class="tml-notice-detail" v-html="message.detail"></span>
    </div>
    <!-- choices offered by the notice (message.actions: { label, run }); each closes it -->
    <div v-if="message.actions && message.actions.length" class="tml-notice-actions">
      <button v-for="(action, i) in message.actions" :key="i" type="button" :class="['tml-notice-action', { 'tml-notice-action-plain': action.plain }]" @click="onAction(action)">{{ action.label }}</button>
    </div>
    <button v-if="message.closable !== false" class="tml-notice-close" type="button" aria-label="Close" @click="onCloseClick">
      <i class="fa-solid fa-xmark"></i>
    </button>
    <!-- what is left of its life; stops while the pointer is on the notice -->
    <i v-if="message.life" class="tml-notice-life" :style="{ animationDuration: `${message.life}ms` }"></i>
  </div>
</template>

<script>
import ToastMessage from "primevue/toast/ToastMessage.vue";
import { noticeIcon } from "@/components/custom/noticeIcons";

export default {
  extends: ToastMessage,
  data() {
    return { paused: false }
  },
  // (ToastMessage's own mounted starts the close timer)
  mounted() {
    this.lifeStart = Date.now()
    this.lifeLeft = this.message.life || 0
  },
  computed: {
    icon() {
      return noticeIcon(this.message.severity)
    },
    // the summary runs into the detail on one line: ends with a full stop
    summary() {
      const text = String(this.message.summary || '').trim()
      return /[.!?:]$/.test(text) ? text : `${text}.`
    }
  },
  methods: {
    // reading it: the notice stays while the pointer is on it, and gets the rest of its life back when it leaves
    pause() {
      if(!this.closeTimeout) return
      this.clearCloseTimeout()
      this.lifeLeft -= Date.now() - this.lifeStart
      this.paused = true
    },
    onAction(action) {
      try {
        if(typeof action.run === 'function') action.run()
      } finally {
        this.onCloseClick()
      }
    },
    resume() {
      if(!this.paused) return
      this.paused = false
      this.lifeStart = Date.now()
      this.closeTimeout = setTimeout(() => this.close(), Math.max(this.lifeLeft, 0))
    }
  }
};
</script>

<style>
  .tml-notice-message {
    position: relative; display: flex; align-items: flex-start; gap: .55rem;
    padding: .4rem .6rem .45rem .75rem; font-size: 12px; line-height: 1.4; user-select: none;
    border-top: 1px solid; box-shadow: 0 -3px 8px rgba(0, 0, 0, .18);
  }
  .tml-notice-icon { font-size: 13px; margin-top: 1px; flex: none; }
  .tml-notice-text { flex: 1; min-width: 0; color: var(--notice-text); }
  .tml-notice-summary { font-weight: 700; margin-right: .3rem; }
  .tml-notice-detail strong { font-weight: 700; }
  .tml-notice-actions { display: flex; gap: .35rem; flex: none; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
  .tml-notice-action { background: transparent; border: 1px solid currentColor; border-radius: 4px; padding: .05rem .5rem; font-size: 12px; line-height: 1.5; cursor: pointer; color: var(--notice-text); white-space: nowrap; }
  .tml-notice-action:hover { background: rgba(127, 127, 127, .18); }
  .tml-notice-action.tml-notice-action-plain { border-color: transparent; color: var(--notice-sub); }
  .tml-notice-close { flex: none; background: transparent; border: none; padding: 0 .2rem; cursor: pointer; color: var(--notice-sub); font-size: 12px; line-height: 1.4; }
  .tml-notice-close:hover { color: var(--notice-text); }
  .tml-notice-close:focus-visible { outline: 1px solid var(--notice-sub); border-radius: 2px; }
  .tml-notice-life { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; transform-origin: left center; animation-name: tml-notice-life; animation-timing-function: linear; animation-fill-mode: forwards; }
  .tml-notice-paused .tml-notice-life { animation-play-state: paused; }
  @keyframes tml-notice-life { from { transform: scaleX(1); } to { transform: scaleX(0); } }
  @media (prefers-reduced-motion: reduce) { .tml-notice-life { display: none; } }

  .tml-notice-warn { background: var(--notice-warn-bg); border-color: var(--notice-warn-line); }
  .tml-notice-warn .tml-notice-icon, .tml-notice-warn .tml-notice-summary { color: var(--notice-warn); }
  .tml-notice-warn .tml-notice-life { background: var(--notice-warn); }
  .tml-notice-info, .tml-notice-success { background: var(--notice-info-bg); border-color: var(--notice-info-line); }
  .tml-notice-info .tml-notice-icon, .tml-notice-info .tml-notice-summary,
  .tml-notice-success .tml-notice-icon, .tml-notice-success .tml-notice-summary { color: var(--notice-info); }
  .tml-notice-info .tml-notice-life, .tml-notice-success .tml-notice-life { background: var(--notice-info); }
  .tml-notice-error { background: var(--notice-error-bg); border-color: var(--notice-error-line); }
  .tml-notice-error .tml-notice-icon, .tml-notice-error .tml-notice-summary { color: var(--notice-error); }
  .tml-notice-error .tml-notice-life { background: var(--notice-error); }
</style>
