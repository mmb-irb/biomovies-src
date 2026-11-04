<template>
  <!-- Create Video > New Preview / New Movie / New GIF (menu.js showExport -> 'show-export'): the export window, over the
       editor. Settings -> rendering (live preview of the frames, progress, cancel) -> result (player, save). The video is
       made by useExport.js in memory; nothing is written until Save. While it renders the main process disables the
       project's menu items ('export-busy') and this window keeps the keyboard (the timeline's own keys included). -->
  <div v-if="visible" ref="root" class="exp-modal" tabindex="-1" @keydown.stop="onKey" @mousedown.self="close">
    <div class="exp-box">
      <div class="exp-head">
        <span><i :class="`fa-solid fa-${kindInfo.icon}`"></i> {{ kindInfo.title }}</span>
        <i v-if="state !== 'rendering'" class="fa-solid fa-xmark" @click="close"></i>
      </div>

      <div v-if="state === 'settings'" class="exp-tabs">
        <button v-for="k in KINDS" :key="k.id" type="button" :class="{ active: kind === k.id }" @click="setKind(k.id)">
          <i :class="`fa-solid fa-${k.icon}`"></i> {{ k.label }}
        </button>
      </div>

      <form v-if="state === 'settings'" class="exp-settings" @submit.prevent="start">
        <label>Size
          <select v-model="settings.size">
            <option v-for="s in sizes" :key="s.id" :value="s.id" :disabled="!s.available">{{ s.label }}{{ s.available ? '' : ' — not available here' }}</option>
          </select>
        </label>
        <label>Frame rate
          <select v-model.number="settings.every">
            <option v-for="r in frameRates" :key="r.every" :value="r.every">{{ r.label }}</option>
          </select>
        </label>
        <label v-if="format === 'mp4'">Quality
          <select v-model="settings.quality">
            <option v-for="q in QUALITIES" :key="q.id" :value="q.id">{{ q.label }}</option>
          </select>
        </label>
        <!-- 3D videos (modules/videos/stereo.js) -->
        <label v-if="format === 'mp4'">3D
          <select v-model="settings.stereo">
            <option v-for="l in STEREO_LAYOUTS" :key="l.id" :value="l.id">{{ l.label }}</option>
          </select>
        </label>
        <template v-if="stereoOn">
          <label>Depth
            <span class="exp-range">
              <input type="range" :min="DEPTH_RANGE.min" :max="DEPTH_RANGE.max" :step="DEPTH_RANGE.step" v-model.number="settings.depth" />
              <span>{{ depthLabel }}</span>
            </span>
          </label>
          <label>Screen plane
            <span class="exp-range">
              <input type="range" :min="SCREEN_PLANE_RANGE.min" :max="SCREEN_PLANE_RANGE.max" :step="SCREEN_PLANE_RANGE.step" v-model.number="settings.screenPlane" />
              <span>{{ planeLabel }}</span>
            </span>
          </label>
          <!-- the 3D still: a message instead of an empty (black) picture until it is drawn, which can take a moment in a
               trajectory project (the cursor may be moved to a fuller moment, whose frame is loaded first) -->
          <div class="exp-stereo-still">
            <canvas ref="stereoPreview" class="exp-preview" :width="PREVIEW_W * 2" :height="PREVIEW_H * 2"></canvas>
            <div v-if="!stillShown" class="exp-still-msg">
              <span v-if="stillError">The 3D still could not be drawn</span>
              <span v-else><i class="fa-solid fa-spinner fa-spin"></i> Drawing the 3D still…</span>
            </div>
          </div>
          <div class="exp-note">{{ stereoNote }}</div>
        </template>
        <!-- the part of the movie to make (exportRange.js): behind a switch, off by default (the whole movie) -->
        <ExportRange :open="visible && state === 'settings'" />
        <div class="exp-note">{{ frameCount }} frames, {{ formatSeconds(videoSeconds) }} of {{ format === 'gif' ? 'animation' : 'video' }}. The frames are drawn one by one, so the result does not depend on the computer's speed, only the time it takes (projects with trajectories are the slowest).</div>
        <div class="exp-actions">
          <button type="submit" :disabled="!sizeAvailable">Create {{ format === 'gif' ? 'GIF' : 'video' }}</button>
        </div>
      </form>

      <div v-if="state === 'rendering'" class="exp-rendering">
        <canvas ref="preview" class="exp-preview" :width="PREVIEW_W" :height="PREVIEW_H"></canvas>
        <div class="exp-bar"><div :style="{ width: `${percent}%` }"></div></div>
        <div class="exp-progress">Frame {{ progress.frame }} of {{ progress.total }}<span v-if="progress.rate"> · {{ progress.rate.toFixed(1) }} frames/s · about {{ formatSeconds(progress.remaining) }} left</span></div>
        <div class="exp-actions">
          <button type="button" class="exp-secondary" @click="cancel">Cancel</button>
        </div>
      </div>

      <div v-if="state === 'result'" class="exp-result">
        <video v-if="result.extension === 'mp4'" class="exp-preview" :src="resultUrl" controls autoplay loop muted></video>
        <img v-else class="exp-preview" :src="resultUrl" />
        <div class="exp-meta">{{ result.width }} × {{ result.height }}<span v-if="result.stereo"> · 3D {{ stereoLabel(result.stereo) }}</span> · {{ formatFps(result.fps) }} · {{ formatSeconds(result.seconds) }} · {{ formatBytes(result.data.byteLength) }} · made in {{ formatSeconds(result.elapsed) }}</div>
        <div v-if="savedPath" class="exp-saved">Saved as <span :title="savedPath">{{ savedName }}</span> <a @click="showFile">Show in folder</a></div>
        <div class="exp-actions">
          <button type="button" @click="save">{{ savedPath ? 'Save again…' : 'Save…' }}</button>
          <button type="button" class="exp-secondary" @click="backToSettings">New export</button>
          <button type="button" class="exp-secondary" @click="close">Close</button>
        </div>
      </div>

      <div v-if="error" class="exp-error">{{ error }}</div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { leaveExploration } from '@/modules/timeline/exploration'
import globals from '@/globals'
import { VIDEO_SIZES, GIF_SIZES, FRAME_RATES, QUALITIES, EXPORT_PRESETS, getFrameTimes, getEncodableSizes, renderVideo, renderStereoPreview, stereoPreviewTime, moveTimelineTo, cancelExport } from '@/modules/videos/useExport'
import structureSettings from '@/modules/structure/structureSettings'
import { STEREO_LAYOUTS, STEREO_DEFAULTS, DEPTH_RANGE, SCREEN_PLANE_RANGE } from '@/modules/videos/stereo'
import { exportRange, rangeToExport } from '@/modules/videos/exportRange'
import ExportRange from '@/components/representation/modals/ExportRange'

const KINDS = [
  { id: 'preview', label: 'Preview', title: 'Create Preview', icon: 'video' },
  { id: 'movie', label: 'Movie', title: 'Create Movie', icon: 'film' },
  { id: 'gif', label: 'GIF', title: 'Create GIF', icon: 'photo-film' }
]
const PREVIEW_W = 480
const PREVIEW_H = 270

// settings chosen per kind, kept while the app runs
const lastSettings = {}

export default {
  name: 'ModalExport',
  components: { ExportRange },
  setup() {
    const ipcRenderer = window.ipcRenderer
    const visible = ref(false)
    const root = ref(null)
    const preview = ref(null)
    // settings | rendering | result
    const state = ref('settings')
    const kind = ref('movie')
    const settings = reactive({ size: null, every: 1, quality: 'high', stereo: STEREO_DEFAULTS.layout, depth: STEREO_DEFAULTS.depth, screenPlane: STEREO_DEFAULTS.screenPlane })
    const stereoPreview = ref(null)
    const encodable = ref({})
    const error = ref(null)
    const progress = reactive({ frame: 0, total: 0, rate: 0, remaining: 0 })
    const result = ref(null)
    const resultUrl = ref(null)
    const savedPath = ref(null)
    const savedName = computed(() => savedPath.value ? savedPath.value.split(/[\\/]/).pop() : '')

    const kindInfo = computed(() => KINDS.find(k => k.id === kind.value))
    const format = computed(() => EXPORT_PRESETS[kind.value].format)
    const sizes = computed(() => format.value === 'gif'
      ? GIF_SIZES.map(s => ({ ...s, available: true }))
      : VIDEO_SIZES.map(s => ({ ...s, available: !!encodable.value[s.id] })))
    const sizeAvailable = computed(() => !!sizes.value.find(s => s.id === settings.size && s.available))
    const frameRates = computed(() => FRAME_RATES[format.value])
    const frameCount = computed(() => visible.value ? getFrameTimes(settings.every, exportRange.enabled ? exportRange : null).length : 0)
    const videoSeconds = computed(() => frameCount.value * globals.timeline.step * settings.every / 1000)
    const percent = computed(() => progress.total ? Math.round(100 * progress.frame / progress.total) : 0)

    const setKind = (id) => {
      if(kind.value && settings.size) lastSettings[kind.value] = { ...settings }
      kind.value = id
      const preset = lastSettings[id] || EXPORT_PRESETS[id]
      settings.size = preset.size
      settings.every = preset.every
      settings.quality = preset.quality || 'high'
      settings.stereo = preset.stereo || STEREO_DEFAULTS.layout
      settings.depth = preset.depth ?? STEREO_DEFAULTS.depth
      settings.screenPlane = preset.screenPlane ?? STEREO_DEFAULTS.screenPlane
    }

    // ---- 3D (modules/videos/stereo.js) ----
    const stereoOn = computed(() => format.value === 'mp4' && settings.stereo !== 'off')
    const stereoLabel = (id) => (STEREO_LAYOUTS.find(l => l.id === id)?.label || '').replace(/ \(.*\)$/, '').toLowerCase()
    const depthLabel = computed(() => `${settings.depth.toFixed(2)}×`)
    const planeLabel = computed(() => settings.screenPlane < -0.02 ? 'nearer' : settings.screenPlane > 0.02 ? 'farther' : 'centered')
    const stereoNote = computed(() => {
      const how = {
        'sbs-half': 'Each eye is squeezed to half the width, as 3D TVs and VR headsets expect: set the TV or the player to side by side 3D. About as long to make as a normal video.',
        'sbs-full': 'Each eye keeps the full size, so the video is twice as wide. About twice as long to make.',
        'tb-half': 'Each eye is squeezed to half the height: set the TV or the player to top and bottom 3D. About as long to make as a normal video.',
        anaglyph: 'Watch with red / cyan glasses, on any screen; colours change a little. About twice as long to make.'
      }[settings.stereo] || ''
      return `${how} What is in front of the screen plane comes out of the screen, what is behind it goes in; captions stay on the screen plane.`
    })
    // the sizes that can be encoded depend on the layout (side by side full width doubles the width)
    const loadEncodable = async () => {
      const layout = format.value === 'mp4' ? settings.stereo : 'off'
      const sizesFor = await getEncodableSizes(layout)
      if(layout !== (format.value === 'mp4' ? settings.stereo : 'off')) return
      encodable.value = sizesFor
      if(format.value === 'mp4' && !encodable.value[settings.size]) {
        const ok = VIDEO_SIZES.filter(s => encodable.value[s.id])
        if(ok.length) settings.size = ok[0].id
      }
    }
    // A moment in 3D, redrawn when a setting changes: the cursor's, or the middle of the nearest clip when the cursor
    // shows little or nothing (the start of a fade in, a transition, an empty part); the cursor is then moved there
    // while the window is open, and put back when it closes.
    const { timeline } = structureSettings()
    let previewMovedFrom = null
    let previewTimer = null
    let previewBusy = false
    let previewAgain = false
    // the still's canvas is made again with the 3D settings (v-if): a message on it until its first still is drawn
    const stillShown = ref(false)
    const stillError = ref(false)
    watch(stereoPreview, () => {
      stillShown.value = false
      stillError.value = false
    })
    const drawStereoPreview = async () => {
      if(!visible.value || state.value !== 'settings' || !stereoOn.value) return
      if(previewBusy) {
        previewAgain = true
        return
      }
      previewBusy = true
      try {
        await nextTick()
        const time = stereoPreviewTime()
        const now = timeline.object?.getTime()
        if(time !== now && previewMovedFrom === null) previewMovedFrom = now
        const target = stereoPreview.value
        if(await renderStereoPreview({ layout: settings.stereo, depth: settings.depth, screenPlane: settings.screenPlane }, target, { time }) && target === stereoPreview.value) {
          stillShown.value = true
          stillError.value = false
        }
      } catch(e) {
        console.warn('[export] 3D preview:', e)
        const target = stereoPreview.value
        target?.getContext('2d')?.clearRect(0, 0, target.width, target.height)
        stillShown.value = false
        stillError.value = true
      } finally {
        previewBusy = false
      }
      if(previewAgain) {
        previewAgain = false
        drawStereoPreview()
      }
    }
    const redrawStereoPreview = () => {
      clearTimeout(previewTimer)
      previewTimer = setTimeout(drawStereoPreview, 120)
    }
    const restoreCursor = () => {
      if(previewMovedFrom === null) return
      moveTimelineTo(previewMovedFrom)
      previewMovedFrom = null
    }
    watch(() => [settings.stereo, settings.depth, settings.screenPlane, visible.value, state.value], redrawStereoPreview)
    watch(() => [settings.stereo, format.value], loadEncodable)

    const clearResult = () => {
      if(resultUrl.value) URL.revokeObjectURL(resultUrl.value)
      resultUrl.value = null
      result.value = null
      savedPath.value = null
    }

    ipcRenderer.on('show-export', async (id) => {
      if(state.value === 'rendering') return
      // the export drives the timeline: exploration mode (timeline/exploration.js) is left, the camera back on the cursor
      await leaveExploration()
      clearResult()
      error.value = null
      state.value = 'settings'
      setKind(id)
      visible.value = true
      nextTick(() => root.value?.focus())
      // the size of the preset may not be encodable here (or in its 3D layout): take the first one that is
      await loadEncodable()
    })

    const start = async () => {
      const size = sizes.value.find(s => s.id === settings.size)
      if(!size || !size.available) return
      lastSettings[kind.value] = { ...settings }
      error.value = null
      clearResult()
      Object.assign(progress, { frame: 0, total: frameCount.value, rate: 0, remaining: 0 })
      state.value = 'rendering'
      await nextTick()
      const pctx = preview.value?.getContext('2d')
      const t0 = performance.now()
      try {
        const stereo = stereoOn.value ? { layout: settings.stereo, depth: settings.depth, screenPlane: settings.screenPlane } : null
        result.value = await renderVideo({ format: format.value, width: size.width, height: size.height, every: settings.every, quality: settings.quality, stereo, range: rangeToExport() }, (i, total, canvas) => {
          // fitted: side by side full width is twice as wide
          if(pctx) {
            const scale = Math.min(PREVIEW_W / canvas.width, PREVIEW_H / canvas.height)
            const dw = canvas.width * scale
            const dh = canvas.height * scale
            if(dw < PREVIEW_W || dh < PREVIEW_H) pctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H)
            pctx.drawImage(canvas, (PREVIEW_W - dw) / 2, (PREVIEW_H - dh) / 2, dw, dh)
          }
          const elapsed = (performance.now() - t0) / 1000
          progress.frame = i + 1
          progress.total = total
          progress.rate = elapsed > 0 ? (i + 1) / elapsed : 0
          progress.remaining = progress.rate ? (total - i - 1) / progress.rate : 0
        })
        resultUrl.value = URL.createObjectURL(new Blob([result.value.data], { type: result.value.mimeType }))
        state.value = 'result'
      } catch(e) {
        state.value = 'settings'
        if(!e.cancelled) {
          console.error('[export]', e)
          error.value = `The ${format.value === 'gif' ? 'GIF' : 'video'} could not be made: ${e.message || e}`
        }
      }
      nextTick(() => root.value?.focus())
    }

    const cancel = () => cancelExport()

    const save = async () => {
      error.value = null
      try {
        const suffix = STEREO_LAYOUTS.find(l => l.id === result.value.stereo)?.suffix || ''
        const filePath = await ipcRenderer.invoke('export-save', { data: result.value.data, extension: result.value.extension, suffix })
        if(filePath) savedPath.value = filePath
      } catch(e) {
        error.value = `Could not save the file: ${e.message || e}`
      }
    }

    const showFile = () => ipcRenderer.send('export-show-file', savedPath.value)

    const backToSettings = async () => {
      if(!savedPath.value && !(await ipcRenderer.invoke('confirm-warning', 'The last export has not been saved. Discard it?'))) return
      clearResult()
      state.value = 'settings'
    }

    const close = async () => {
      if(state.value === 'rendering') return
      if(state.value === 'result' && !savedPath.value && !(await ipcRenderer.invoke('confirm-warning', `The ${result.value.extension === 'gif' ? 'GIF' : 'video'} has not been saved. Close and discard it?`))) return
      clearResult()
      error.value = null
      visible.value = false
      // the 3D still moved the cursor to a fuller moment: back where it was
      restoreCursor()
    }

    const onKey = (e) => {
      if(e.key === 'Escape') close()
    }

    // a project closed while the window is open (the menu is disabled while rendering, so only settings/result)
    onBeforeUnmount(() => {
      cancelExport()
      clearResult()
    })

    watch(format, () => {
      if(!sizes.value.find(s => s.id === settings.size)) settings.size = EXPORT_PRESETS[kind.value].size
    })

    const formatSeconds = (s) => {
      if(!isFinite(s)) return '–'
      if(s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`
      const m = Math.floor(s / 60)
      return `${m} min ${Math.round(s - m * 60)} s`
    }
    const formatFps = (fps) => `${+fps.toFixed(1)} fps`
    const formatBytes = (b) => b < 1e6 ? `${(b / 1e3).toFixed(0)} kB` : `${(b / 1e6).toFixed(1)} MB`

    return {
      KINDS, QUALITIES, PREVIEW_W, PREVIEW_H,
      STEREO_LAYOUTS, DEPTH_RANGE, SCREEN_PLANE_RANGE, stereoPreview, stereoOn, stereoLabel, depthLabel, planeLabel, stereoNote,
      stillShown, stillError,
      visible, root, preview, state, kind, kindInfo, format, settings, sizes, sizeAvailable, frameRates, frameCount, videoSeconds,
      progress, percent, result, resultUrl, savedPath, savedName, error,
      setKind, start, cancel, save, showFile, backToSettings, close, onKey,
      formatSeconds, formatFps, formatBytes
    }
  }
}
</script>

<style>
/* same look as the MDposit form (MdpositForm.vue) and the start dialog */
.exp-modal { position: fixed; inset: 0; z-index: 1100; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; outline: none; }
.exp-box { width: 520px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow-y: auto; background: #222224; border-radius: 6px; padding: 14px 18px 16px; box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; font-size: 13px; color: #d6d6d6; }
.exp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; color: #fff; font-size: 15px; font-weight: 600; user-select: none; }
.exp-head i.fa-xmark { color: #9a9a9d; cursor: pointer; }
.exp-head i.fa-xmark:hover { color: #fff; }
.exp-head span i { margin-right: 4px; color: #b9b9bc; }
.exp-tabs { display: flex; gap: 4px; margin-bottom: 10px; }
.exp-tabs button { flex: 1; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; color: #b9b9bc; padding: 5px 8px; cursor: pointer; font-size: 13px; }
.exp-tabs button.active { background: #3a3a3d; color: #fff; border-color: #8aa596; }
.exp-tabs button i { margin-right: 3px; }
.exp-settings { display: flex; flex-direction: column; gap: 4px; }
.exp-settings label { display: grid; grid-template-columns: 80px 1fr; align-items: center; gap: 8px; margin-top: 4px; color: #b9b9bc; }
.exp-settings select { background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; color: #e6e6e6; padding: 5px 8px; font-size: 13px; min-width: 0; }
.exp-settings select:focus { outline: none; border-color: #8aa596; }
.exp-note { margin-top: 6px; font-size: 12px; color: #77777a; }
.exp-range { display: flex; align-items: center; gap: 8px; min-width: 0; }
.exp-range input[type=range] { flex: 1; min-width: 0; accent-color: #8aa596; }
.exp-range span { flex: none; width: 64px; font-size: 12px; color: #b9b9bc; }
.exp-stereo-still { position: relative; margin-top: 6px; }
.exp-still-msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #b9b9bc; pointer-events: none; }
.exp-still-msg i { margin-right: 5px; }
.exp-actions { display: flex; gap: 6px; margin-top: 10px; }
.exp-actions button { background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: 5px 12px; cursor: pointer; font-size: 13px; white-space: nowrap; }
.exp-actions button:disabled { opacity: .5; cursor: default; }
.exp-actions button.exp-secondary { background: #3a3a3d; }
.exp-preview { display: block; width: 100%; aspect-ratio: 16 / 9; background: #000; border-radius: 3px; }
.exp-bar { height: 6px; margin-top: 10px; background: #151517; border-radius: 3px; overflow: hidden; }
.exp-bar div { height: 100%; background: #8aa596; transition: width .2s; }
.exp-progress, .exp-meta { margin-top: 6px; font-size: 12px; color: #b9b9bc; }
.exp-saved { margin-top: 4px; font-size: 12px; color: #8fcf9a; display: flex; gap: 6px; white-space: nowrap; }
.exp-saved span { overflow: hidden; text-overflow: ellipsis; }
.exp-saved a { color: #c9d6cf; cursor: pointer; text-decoration: underline; flex-shrink: 0; }
.exp-error { margin-top: 8px; font-size: 12px; color: #e8a0a0; }
</style>
