<template>
  <!-- The tours window (roadmap item 48; modules/tours): Help > Tours..., the start screen's Tours, and once at the first
       launch ("New here?"). One tour per video tutorial: Start the tour (those written so far), its video and its
       documentation page; a finished one is ticked. -->
  <div v-if="win.visible" ref="root" class="tr-modal" tabindex="-1" @keydown.esc.stop="close" @mousedown.self="close">
    <div class="tr-box">
      <div class="tr-head">
        <span><i class="fa-solid fa-route"></i> {{ win.offer ? 'New here? Take a tour' : 'Tours' }}</span>
        <i class="fa-solid fa-xmark" @click="close"></i>
      </div>
      <div class="tr-intro">A tour shows you the editor step by step, inside biomovies: you do each step, or press <strong>Show me</strong>. Each one matches a video tutorial. It starts from the start screen with a small project of its own{{ projectOpen ? ': the project open now is closed first (you are asked to save it)' : '' }}.</div>
      <div class="tr-list">
        <div v-for="item in tours" :key="item.id" :class="['tr-item', { 'tr-soon': !item.steps }]">
          <div class="tr-text">
            <div class="tr-name">{{ item.title }} <i v-if="done.includes(item.id)" class="fa-solid fa-circle-check" title="Done"></i></div>
            <div class="tr-summary">{{ item.summary }}{{ item.minutes ? ` About ${item.minutes} minutes.` : '' }}</div>
            <div class="tr-links">
              <a :href="item.video" target="_blank"><i class="fa-brands fa-youtube"></i> Video</a>
              <a :href="item.docs" target="_blank"><i class="fa-solid fa-book"></i> Documentation</a>
            </div>
          </div>
          <button v-if="item.steps" type="button" @click="start(item.id)">{{ done.includes(item.id) ? 'Again' : 'Start the tour' }}</button>
          <span v-else class="tr-later">Video only, for now</span>
        </div>
      </div>
      <div class="tr-foot">
        <button type="button" class="tr-secondary" @click="close">{{ win.offer ? 'No, thanks' : 'Close' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, watch, nextTick, computed } from 'vue'
import { TOURS } from '@/modules/tours/tours'
import { toursWindow, startTour } from '@/modules/tours/tourEngine'
import useFlags from '@/modules/common/useFlags'

export default {
  name: 'ModalTours',
  setup() {
    const root = ref(null)
    const done = ref([])
    const { flags } = useFlags()
    const projectOpen = computed(() => !!flags.stageLoaded)

    watch(() => toursWindow.visible, async (visible) => {
      if(!visible) return
      const state = await window.ipcRenderer.invoke('tours-state')
      done.value = state?.done || []
      await nextTick()
      root.value?.focus()
    })

    const close = () => { toursWindow.visible = false }
    const start = (id) => {
      close()
      startTour(id)
    }
    return { win: toursWindow, tours: TOURS, done, root, close, start, projectOpen }
  }
}
</script>

<style scoped>
.tr-modal { position: fixed; inset: 0; z-index: 45000; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; font-family: Figtree, sans-serif; outline: none; }
.tr-box { text-align: left; width: 620px; max-width: calc(100vw - 32px); max-height: calc(100vh - 48px); display: flex; flex-direction: column; background: #26272b; color: #e8e8ea; border-radius: 10px; box-shadow: 0 10px 40px rgba(0, 0, 0, .55); overflow: hidden; }
.tr-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: #4c6b5e; color: #fff; font-weight: 600; }
.tr-head i.fa-xmark { cursor: pointer; }
.tr-intro { padding: 12px 16px 6px; font-size: 13px; line-height: 1.45; color: #c9c9cc; }
.tr-list { overflow-y: auto; padding: 4px 16px 8px; }
.tr-item { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid #3a3b40; }
.tr-item:last-child { border-bottom: none; }
.tr-text { flex: 1; min-width: 0; }
.tr-name { font-weight: 600; color: #fff; }
.tr-name i { color: #7fd18b; margin-left: 4px; }
.tr-summary { font-size: 12px; color: #b9b9bc; margin-top: 2px; }
.tr-links { display: flex; gap: 14px; margin-top: 4px; font-size: 12px; }
.tr-links a { color: #a9d3bb; text-decoration: none; }
.tr-soon .tr-name { color: #c9c9cc; }
.tr-later { font-size: 12px; color: #8a8a8e; white-space: nowrap; }
.tr-item button, .tr-foot button { font: inherit; font-size: 13px; padding: 5px 12px; border-radius: 5px; border: 1px solid #8aa596; background: #4c6b5e; color: #fff; cursor: pointer; white-space: nowrap; }
.tr-foot { display: flex; justify-content: flex-end; padding: 10px 16px; border-top: 1px solid #3a3b40; }
.tr-foot .tr-secondary { background: transparent; color: #d6d6d9; border-color: #55565b; }
</style>
