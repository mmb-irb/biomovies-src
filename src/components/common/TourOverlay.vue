<template>
  <!-- A tour playing (modules/tours/tourEngine.js, roadmap item 48): the window dimmed but for what the step is about,
       and the bubble that says what to do. The dimming takes no clicks: the user works on the app itself; only the
       bubble does. -->
  <div v-if="tour.id" class="tour-layer">
    <div v-if="tour.box" class="tour-light" :style="lightStyle"></div>
    <div v-else class="tour-dim"></div>
    <div ref="bubble" class="tour-bubble" :style="bubbleStyle" role="dialog" aria-live="polite">
      <div class="tour-head">
        <span class="tour-name">{{ tour.title }}</span>
        <span class="tour-count">{{ tour.index + 1 }} / {{ tour.count }}</span>
      </div>
      <div class="tour-title"><i v-if="tour.done" class="fa-solid fa-circle-check"></i> {{ tour.step?.title }}</div>
      <div class="tour-text">{{ tour.step?.text }}</div>
      <div v-if="tour.step?.menu" class="tour-menu"><i class="fa-solid fa-bars"></i> {{ tour.step.menu.join(' > ') }}</div>
      <div v-if="tour.step?.last" class="tour-links">
        <a :href="current?.video" target="_blank"><i class="fa-brands fa-youtube"></i> Watch the video</a>
        <a :href="current?.docs" target="_blank"><i class="fa-solid fa-book"></i> Documentation</a>
      </div>
      <div v-if="tour.done && !tour.busy" class="tour-done"><i class="fa-solid fa-circle-check"></i> Done. Press Next when you are ready.</div>
      <div v-if="tour.busy" class="tour-busy"><i class="fa-solid fa-spinner fa-spin"></i> {{ tour.busy }}</div>
      <div v-if="tour.error" class="tour-error">{{ tour.error }}</div>
      <div class="tour-actions">
        <!-- gone once pressed (while it shows, and after) -->
        <button v-if="tour.step?.showMe && !tour.done && !tour.busy" type="button" class="tour-show" @click="showMe">Show me</button>
        <span class="tour-gap"></span>
        <button v-if="tour.index > 0" type="button" class="tour-secondary" :disabled="!!tour.busy" @click="back">Back</button>
        <button v-if="tour.step?.last" type="button" @click="finishTour">Finish</button>
        <button v-else type="button" :class="{ 'tour-secondary': tour.step?.done && !tour.done, 'tour-ready': tour.done }" :disabled="!!tour.busy" @click="next">{{ tour.step?.done && !tour.done ? 'Skip' : 'Next' }}</button>
        <button type="button" class="tour-secondary" title="End the tour (Esc). What it made stays." @click="endTour">Exit</button>
      </div>
    </div>
  </div>
</template>

<script>
import { computed, ref, watch, nextTick } from 'vue'
import { tour, next, back, showMe, finishTour, endTour } from '@/modules/tours/tourEngine'
import { TOURS } from '@/modules/tours/tours'

const PAD = 6
const GAP = 14
const WIDTH = 340

export default {
  name: 'TourOverlay',
  setup() {
    const bubble = ref(null)
    const height = ref(180)
    const current = computed(() => TOURS.find(item => item.id === tour.id) || null)

    const lightStyle = computed(() => {
      const b = tour.box
      return { left: `${b.left - PAD}px`, top: `${b.top - PAD}px`, width: `${b.width + PAD * 2}px`, height: `${b.height + PAD * 2}px` }
    })

    // below the lit box, or above it, or beside it; always inside the window
    const bubbleStyle = computed(() => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const h = height.value
      const b = tour.box
      let left, top
      if(!b) {
        left = (vw - WIDTH) / 2
        top = (vh - h) / 2
      } else if(b.top + b.height + PAD + GAP + h < vh) {
        left = b.left + b.width / 2 - WIDTH / 2
        top = b.top + b.height + PAD + GAP
      } else if(b.top - PAD - GAP - h > 0) {
        left = b.left + b.width / 2 - WIDTH / 2
        top = b.top - PAD - GAP - h
      } else {
        left = b.left + b.width + PAD + GAP + WIDTH < vw ? b.left + b.width + PAD + GAP : b.left - PAD - GAP - WIDTH
        top = b.top + b.height / 2 - h / 2
      }
      left = Math.max(12, Math.min(left, vw - WIDTH - 12))
      top = Math.max(12, Math.min(top, vh - h - 12))
      return { left: `${left}px`, top: `${top}px`, width: `${WIDTH}px` }
    })

    // the bubble's height, for placing it, once its step is drawn
    watch(() => [tour.index, tour.busy, tour.error, tour.done, tour.id], async () => {
      await nextTick()
      if(bubble.value) height.value = bubble.value.offsetHeight
    })

    return { tour, current, bubble, lightStyle, bubbleStyle, next, back, showMe, finishTour, endTour }
  }
}
</script>

<style scoped>
/* above every window of the app (the templates window: 45000, dialogs: 50000), as its steps point into them */
.tour-layer { position: fixed; inset: 0; z-index: 60000; pointer-events: none; font-family: Figtree, sans-serif; }
.tour-dim { position: absolute; inset: 0; background: rgba(0, 0, 0, .35); }
.tour-light { position: absolute; border: 2px solid #f2c94c; border-radius: 8px; box-shadow: 0 0 0 9999px rgba(0, 0, 0, .45); transition: all .25s ease; }
.tour-bubble { text-align: left; position: absolute; pointer-events: auto; background: #26272b; color: #e8e8ea; border: 1px solid #8aa596; border-radius: 10px; padding: 12px 14px 10px; box-shadow: 0 8px 28px rgba(0, 0, 0, .5); transition: left .25s ease, top .25s ease; }
.tour-head { display: flex; justify-content: space-between; font-size: 11px; color: #8aa596; text-transform: uppercase; letter-spacing: .04em; }
.tour-title { margin: 6px 0 4px; font-size: 15px; font-weight: 600; color: #fff; }
.tour-title i { color: #7fd18b; }
.tour-text { font-size: 13px; line-height: 1.45; }
.tour-menu { margin-top: 8px; display: inline-block; padding: 3px 8px; border-radius: 4px; background: #3a3b40; font-size: 12px; }
.tour-links { display: flex; gap: 14px; margin-top: 10px; font-size: 13px; }
.tour-links a { color: #a9d3bb; text-decoration: none; }
.tour-done { margin-top: 8px; font-size: 12px; color: #7fd18b; }
.tour-busy { margin-top: 8px; font-size: 12px; color: #c9c9cc; }
.tour-error { margin-top: 8px; font-size: 12px; color: #e8a0a0; }
.tour-actions { display: flex; align-items: center; gap: 6px; margin-top: 12px; }
.tour-gap { flex: 1; }
.tour-actions button { font: inherit; font-size: 13px; padding: 4px 11px; border-radius: 5px; border: 1px solid #8aa596; background: #4c6b5e; color: #fff; cursor: pointer; }
.tour-actions button:disabled { opacity: .5; cursor: default; }
.tour-actions .tour-secondary { background: transparent; color: #d6d6d9; border-color: #55565b; }
.tour-actions .tour-ready { background: #3f8a52; border-color: #7fd18b; }
.tour-actions .tour-show { background: #f2c94c; border-color: #f2c94c; color: #26272b; font-weight: 600; }
</style>
