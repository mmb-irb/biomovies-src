<template>
  <!-- The export window's "Part of the movie" (ModalExport.vue; modules/videos/exportRange.js), behind a switch (off by
       default: the whole movie; the part chosen is kept while it is off): the clips' row in small
       (clips in their timeline colours with their numbers where they fit, transitions and fades slimmer, descriptions in
       a thin row under them; a block's name, as the assistant gives it, on the mouse), two handles for the start and the
       end, outside them greyed. A handle snaps to the edges of the items near it (Alt: anywhere); the stage behind shows
       its moment while it is dragged. A click on a block takes that block, Shift+click extends to it. The wheel or a pinch
       zooms around the mouse, a sideways swipe moves along, a double click on an empty part shows the whole movie again;
       zoomed, a bar above shows where the view is. The From and To fields take a clip number or seconds. -->
  <div class="exr">
    <div class="exr-head">
      <div class="exr-switch"><InputSwitch v-model="state.enabled" /> <span @click="state.enabled = !state.enabled">Export only a part of the movie</span></div>
      <a v-if="state.enabled && !range.whole" @click="reset">Whole movie <i class="fa-solid fa-rotate-left"></i></a>
    </div>

    <template v-if="state.enabled">

    <div v-if="zoomed" ref="overview" class="exr-overview" @pointerdown="overviewDown" @pointermove="overviewMove" @pointerup="overviewUp">
      <div class="exr-overview-part" :style="spanStyle(range.from, range.to, 0, last)"></div>
      <div class="exr-overview-view" :style="spanStyle(view.start, view.end, 0, last)"></div>
    </div>

    <div ref="strip" class="exr-strip" @wheel.prevent="onWheel" @dblclick="onDoubleClick">
      <div class="exr-row exr-items">
        <div v-for="item in shownItems" :key="item.id" :class="['exr-block', `exr-${item.kind}`]" :style="blockStyle(item)" :title="item.title" @click="pick(item, $event)">
          <span v-if="item.kind === 'clip' && fits(item)">{{ item.number }}</span>
        </div>
      </div>
      <div class="exr-row exr-descs">
        <div v-for="item in shownDescriptions" :key="item.id" class="exr-block exr-desc" :style="blockStyle(item)" :title="item.title" @click="pick(item, $event)"></div>
      </div>
      <div class="exr-shade" :style="spanStyle(view.start, range.from, view.start, view.end)"></div>
      <div class="exr-shade" :style="spanStyle(range.to, view.end, view.start, view.end)"></div>
      <div v-for="side in ['from', 'to']" v-show="inView(range[side])" :key="side" :class="['exr-handle', `exr-handle-${side}`]" :style="{ left: `${pct(range[side])}%` }"
           :title="side === 'from' ? 'Start: drag (Alt: without snapping to the clips)' : 'End: drag (Alt: without snapping to the clips)'"
           @pointerdown.stop="grab(side, $event)" @pointermove="drag" @pointerup="release" @pointercancel="release" @dblclick.stop>
        <span></span>
      </div>
    </div>

    <div class="exr-line">
      <span>From</span>
      <input v-model="fields.from" type="text" spellcheck="false" title="A clip number (37: its start) or seconds (12.4 or 12 s)" @keydown.enter.prevent="apply('from')" @blur="apply('from')" />
      <span>to</span>
      <input v-model="fields.to" type="text" spellcheck="false" title="A clip number (37: its end) or seconds (12.4 or 12 s)" @keydown.enter.prevent="apply('to')" @blur="apply('to')" />
    </div>
    <div class="exr-summary">{{ summary }}</div>
    <div v-if="inputError" class="exr-error">{{ inputError }}</div>
    </template>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, nextTick } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import { timelineItems, descriptionItems } from '@/modules/commands/context'
import { exportRange, clearExportRange, effectiveRange, onStep, itemEdges, snapToEdge, momentIn, readRangeInput, rangeFieldText } from '@/modules/videos/exportRange'
import { moveTimelineTo } from '@/modules/videos/useExport'

// the shortest stretch the strip zooms to (ms), and the snapping distance (px)
const MIN_VIEW = 1000
const SNAP_PX = 6

export default {
  name: 'ExportRange',
  // `open`: the export window shows its settings (the movie is read again each time)
  props: ['open'],
  setup(props) {
    const storage = structureStorage()
    const { timeline } = structureSettings()
    const step = globals.timeline.step
    const strip = ref(null)
    const overview = ref(null)
    const items = ref([])
    const descriptions = ref([])
    const clips = ref([])
    const edges = ref([])
    const last = ref(0)
    const width = ref(480)
    const view = reactive({ start: 0, end: 0 })
    const fields = reactive({ from: '', to: '' })
    const inputError = ref(null)

    const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`

    const load = () => {
      let listed
      try {
        listed = timelineItems()
      } catch(e) {
        listed = { items: [], clips: [] }
      }
      const colors = storage.getClipColors()
      const named = (item) => `${item.kind[0].toUpperCase()}${item.kind.slice(1)} ${item.number}`
      const clipNumber = (id) => listed.clips.find(entry => entry.id === id)?.number ?? '?'
      items.value = listed.items.map(item => {
        let detail = ''
        if(item.kind === 'transition') detail = ` (clip ${clipNumber(item.entry.init)} → clip ${clipNumber(item.entry.end)})`
        if(item.kind === 'fade') detail = item.side === 'in' ? ` (into clip ${clipNumber(item.entry.end)})` : ` (out of clip ${clipNumber(item.entry.init)})`
        return { id: item.id, kind: item.kind, number: item.number, start: item.start, end: item.end, color: colors.get(item.id) || null, title: `${named(item)}${detail}: ${seconds(item.start)} to ${seconds(item.end)}` }
      })
      clips.value = items.value.filter(item => item.kind === 'clip')
      let described = []
      try {
        described = descriptionItems()
      } catch(e) {
        described = []
      }
      descriptions.value = described.map(item => ({ id: item.id, kind: 'description', number: item.number, start: item.start, end: item.end, title: `Description ${item.number}: ${seconds(item.start)} to ${seconds(item.end)}` }))
      last.value = storage.getLastKeyframe() || 0
      edges.value = itemEdges([...items.value, ...descriptions.value], last.value)
      view.start = 0
      view.end = last.value
      inputError.value = null
      measure()
    }
    // the strip's width in pixels (snapping, the numbers that fit), once it is shown
    const measure = () => nextTick(() => {
      if(strip.value?.clientWidth) width.value = strip.value.clientWidth
    })
    watch(() => props.open, (open) => { if(open) load() }, { immediate: true })
    watch(() => exportRange.enabled, (enabled) => { if(enabled) measure() })

    // the range as it applies now (the movie may have changed since it was chosen)
    const range = computed(() => effectiveRange(exportRange, last.value, step))
    const setRange = (from, to) => {
      const next = effectiveRange({ from, to }, last.value, step)
      exportRange.from = next.whole ? null : next.from
      exportRange.to = next.whole ? null : next.to
    }
    const reset = () => {
      clearExportRange({ keepSwitch: true })
      inputError.value = null
    }

    const span = computed(() => Math.max(1, view.end - view.start))
    const zoomed = computed(() => last.value > 0 && span.value < last.value - 1)
    const pct = (t) => (t - view.start) / span.value * 100
    const inView = (t) => t >= view.start && t <= view.end
    // a stretch from a to b on a bar showing lo to hi, cut to it
    const spanStyle = (a, b, lo, hi) => {
      const length = Math.max(1, hi - lo)
      const left = Math.max(0, Math.min(1, (a - lo) / length))
      const right = Math.max(0, Math.min(1, (b - lo) / length))
      return { left: `${left * 100}%`, width: `${Math.max(0, right - left) * 100}%` }
    }
    const blockStyle = (item) => {
      const style = { left: `${pct(item.start)}%`, width: `${(item.end - item.start) / span.value * 100}%` }
      if(item.color) style.background = item.color
      return style
    }
    const overlapsView = (item) => item.end >= view.start && item.start <= view.end
    const shownItems = computed(() => items.value.filter(overlapsView))
    const shownDescriptions = computed(() => descriptions.value.filter(overlapsView))
    // the clip's number where its block is wide enough for it
    const fits = (item) => (item.end - item.start) / span.value * width.value >= 6 + 7 * String(item.number).length

    // ---- the handles ----
    const timeAt = (clientX) => {
      const rect = strip.value.getBoundingClientRect()
      return view.start + (clientX - rect.left) / Math.max(1, rect.width) * span.value
    }
    let dragging = null
    let cursorBefore = null
    let stageFrame = null
    const showOnStage = (time) => {
      cancelAnimationFrame(stageFrame)
      stageFrame = requestAnimationFrame(() => moveTimelineTo(time))
    }
    const grab = (side, e) => {
      if(e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      dragging = side
      cursorBefore = timeline.object?.getTime() ?? null
      inputError.value = null
    }
    const drag = (e) => {
      if(!dragging) return
      let t = timeAt(e.clientX)
      if(!e.altKey) t = snapToEdge(t, edges.value, span.value / Math.max(1, width.value), SNAP_PX)
      t = onStep(t, step)
      const { from, to } = range.value
      if(dragging === 'from') {
        t = Math.min(Math.max(0, t), to - step)
        setRange(t, to)
      } else {
        t = Math.max(Math.min(last.value, t), from + step)
        setRange(from, t)
      }
      showOnStage(t)
    }
    const release = () => {
      if(!dragging) return
      dragging = null
      cancelAnimationFrame(stageFrame)
      if(cursorBefore !== null) moveTimelineTo(cursorBefore)
      cursorBefore = null
    }

    // a click on a block: that block; Shift+click: from the part chosen to it
    const pick = (item, e) => {
      inputError.value = null
      if(e.shiftKey && !range.value.whole) setRange(Math.min(range.value.from, item.start), Math.max(range.value.to, item.end))
      else setRange(item.start, item.end)
    }

    // ---- zoom and move along ----
    const setView = (start, length) => {
      length = Math.min(last.value, Math.max(Math.min(MIN_VIEW, last.value), length))
      start = Math.min(Math.max(0, start), last.value - length)
      view.start = start
      view.end = start + length
    }
    const onWheel = (e) => {
      if(!(last.value > 0)) return
      if(e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        // a pinch comes as a wheel with Ctrl, in smaller steps
        const factor = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0025))
        const at = timeAt(e.clientX)
        const length = Math.min(last.value, Math.max(Math.min(MIN_VIEW, last.value), span.value * factor))
        setView(at - (at - view.start) * length / span.value, length)
      } else {
        setView(view.start + e.deltaX * span.value / Math.max(1, width.value), span.value)
      }
    }
    const onDoubleClick = (e) => {
      if(e.target.closest('.exr-block')) return
      setView(0, last.value)
    }
    // the bar above: the view moved to where it is pressed (and dragged)
    let movingView = false
    const viewToOverview = (e) => {
      const rect = overview.value.getBoundingClientRect()
      const t = (e.clientX - rect.left) / Math.max(1, rect.width) * last.value
      setView(t - span.value / 2, span.value)
    }
    const overviewDown = (e) => {
      if(e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      movingView = true
      viewToOverview(e)
    }
    const overviewMove = (e) => { if(movingView) viewToOverview(e) }
    const overviewUp = () => { movingView = false }

    // ---- the fields ----
    watch(() => [range.value.from, range.value.to, clips.value], () => {
      fields.from = rangeFieldText(range.value.from, 'from', clips.value)
      fields.to = rangeFieldText(range.value.to, 'to', clips.value)
    }, { immediate: true })
    const apply = (side) => {
      const shown = rangeFieldText(range.value[side], side, clips.value)
      if(fields[side].trim() === shown) return
      const read = readRangeInput(fields[side], side, clips.value, step)
      if(read.error) {
        inputError.value = read.error
        return
      }
      inputError.value = null
      const { from, to } = range.value
      if(side === 'from') {
        if(read.time >= to) {
          inputError.value = `The start must be before the end (${seconds(to)}).`
          return
        }
        setRange(read.time, to)
      } else {
        if(read.time <= from) {
          inputError.value = `The end must be after the start (${seconds(from)}).`
          return
        }
        setRange(from, read.time)
      }
      // what was typed, shown as the field writes it
      fields[side] = rangeFieldText(range.value[side], side, clips.value)
    }

    const summary = computed(() => {
      const { from, to, whole } = range.value
      if(whole) return `The whole movie, ${seconds(last.value)}.`
      const where = (t, side) => {
        const moment = momentIn(t, items.value, side)
        return moment ? ` (${moment})` : ''
      }
      return `From ${seconds(from)}${where(from, 'from')} to ${seconds(to)}${where(to, 'to')}: ${seconds(to - from)}.`
    })

    return {
      state: exportRange, strip, overview, view, range, last, zoomed, fields, inputError, summary, shownItems, shownDescriptions,
      pct, inView, spanStyle, blockStyle, fits, grab, drag, release, pick, onWheel, onDoubleClick, overviewDown, overviewMove,
      overviewUp, apply, reset
    }
  }
}
</script>

<style>
/* the export window's look (ModalExport.vue) */
.exr { margin-top: 10px; user-select: none; }
.exr-head { display: flex; justify-content: space-between; align-items: center; color: #b9b9bc; }
.exr-switch { display: flex; align-items: center; gap: 8px; }
.exr-switch span { cursor: pointer; }
.exr-switch .p-inputswitch { flex: none; transform: scale(.8); transform-origin: left center; margin-right: -6px; }
.exr-head a { font-size: 12px; color: #c9d6cf; cursor: pointer; }
.exr-head a:hover { color: #fff; }
.exr-head a i { font-size: 10px; margin-left: 2px; }
.exr-overview { position: relative; height: 8px; margin-top: 6px; background: #151517; border-radius: 2px; cursor: pointer; }
.exr-overview-part { position: absolute; top: 0; bottom: 0; background: #4c6b5e; }
.exr-overview-view { position: absolute; top: -1px; bottom: -1px; border: 1px solid #e6e6e6; border-radius: 2px; box-sizing: border-box; min-width: 3px; }
.exr-strip { position: relative; height: 40px; margin-top: 4px; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; overflow: hidden; }
.exr-row { position: absolute; left: 0; right: 0; }
.exr-items { top: 5px; height: 20px; }
.exr-descs { top: 29px; height: 5px; }
.exr-block { position: absolute; top: 0; bottom: 0; box-sizing: border-box; border-right: 1px solid #151517; cursor: pointer; overflow: hidden; }
.exr-clip { border-radius: 2px; }
.exr-clip span { display: block; text-align: center; font-size: 11px; line-height: 20px; color: #151517; font-weight: 600; }
.exr-transition, .exr-fade { top: 3px; bottom: 3px; background: #77777a; }
.exr-desc { background: #77777a; border-radius: 2px; }
.exr-shade { position: absolute; top: 0; bottom: 0; background: rgba(21, 21, 23, .72); pointer-events: none; }
.exr-handle { position: absolute; top: 0; bottom: 0; width: 13px; margin-left: -6px; cursor: ew-resize; touch-action: none; }
.exr-handle::before { content: ''; position: absolute; top: 0; bottom: 0; left: 5px; width: 3px; background: #8aa596; border-radius: 1px; }
.exr-handle span { position: absolute; top: 13px; left: 2px; width: 9px; height: 14px; background: #8aa596; border-radius: 2px; }
.exr-line { display: flex; align-items: center; gap: 6px; margin-top: 6px; color: #b9b9bc; font-size: 12px; }
.exr-line input { width: 64px; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; color: #e6e6e6; padding: 3px 6px; font-size: 12px; }
.exr-line input:focus { outline: none; border-color: #8aa596; }
.exr-summary { margin-top: 4px; font-size: 12px; color: #9a9a9d; }
.exr-error { margin-top: 4px; font-size: 12px; color: #e8a0a0; }
</style>
