<template>
  <!-- The trajectory settings of the clip being edited (the right panel's clip), in a floating window (roadmap item 18,
       2026-10-21). Not modal: the timeline and the stage stay usable, and the window follows the clip the panel shows.
       Opened by the panel's "Play trajectory for this clip" switch and the button next to it (TrajectoryControls.vue,
       timeline/trajectoryWindow.js); moved by its title, where it was is remembered; Esc or the cross closes it. -->
  <div v-if="visible" ref="root" class="trj-window" :style="{ left: `${pos.x}px`, top: `${pos.y}px` }">
    <div class="trj-head" @mousedown="startMove">
      <span v-if="transition" class="trj-title">
        <span class="trj-swatch" :style="{ background: transition.colorA }"></span><span class="trj-swatch trj-swatch-to" :style="{ background: transition.colorB }"></span>
        Trajectory<span class="trj-clip"> · Clip {{ transition.numberA }} → Clip {{ transition.numberB }}</span>
      </span>
      <span v-else class="trj-title">
        <span v-if="clipInfo" class="trj-swatch" :style="{ background: clipInfo.color }"></span>
        <i v-else class="fa-solid fa-film"></i>
        Trajectory<span v-if="clipInfo" class="trj-clip"> · Clip {{ clipInfo.number }}</span>
      </span>
      <i class="fa-solid fa-xmark trj-close" @mousedown.stop @click="close"></i>
    </div>

    <!-- the cursor on a transition between two clips playing their trajectories (roadmap item 19) -->
    <div v-if="transition" class="trj-body">
      <div class="trj-summary">
        <div><span>Frames</span><strong>{{ transition.frames }}</strong></div>
        <div><span>Time</span><strong>{{ seconds(transition.ms) }}</strong></div>
        <div><span>Speed</span><strong>{{ transition.speed }}</strong><em>{{ transition.speedNote }}</em></div>
      </div>
      <div :class="['trj-status', { 'trj-status-ok': !transition.mismatch }]" v-html="transition.text"></div>
      <div v-if="transition.fixes.length" class="trj-actions trj-actions-column">
        <button v-for="(fix, i) in transition.fixes" :key="i" type="button" @click="fix.run()">{{ fix.label }}</button>
      </div>
    </div>

    <div v-else-if="message" class="trj-message" v-html="message"></div>

    <div v-else class="trj-body">
      <div class="trj-line">
        <label>Range <i class="fa-regular fa-circle-question" v-tooltip.bottom="trange"></i></label>
        <!-- the numbers as in the panel's old settings: editable, with no frame -->
        <div class="trj-range-inputs">
          <InputNumber v-model="range0" :format="false" :step="1" :min="1" :max="frameCount" inputClass="trj-range-input trj-range-input-start" />
          <span>-</span>
          <InputNumber v-model="range1" :format="false" :step="1" :min="1" :max="frameCount" inputClass="trj-range-input" />
        </div>
      </div>
      <!-- the representations' slider (opacity-slider, DynamicRepresentation.vue) -->
      <Slider v-model="rangeModel" range :min="1" :max="frameCount" :step="1" class="opacity-slider trj-slider" @mousedown="startPreview" @slideend="endPreview" />
      <!-- what the clip shows, under the same frames as the slider: green the whole range, yellow the part a clip too short
           for it shows, orange how long it then stays on its last frame (the frames it would go on to meanwhile) -->
      <div v-if="coverage" class="trj-coverage" :title="coverage.tip">
        <span v-for="(segment, i) in coverage.segments" :key="i" :class="['trj-cover', `trj-cover-${segment.kind}`]" :style="{ left: segment.left, width: segment.width }"></span>
      </div>
      <div class="trj-hint">Drag a handle to see its frame on the stage.</div>

      <div class="trj-pair">
        <div>
          <label>Step <i class="fa-regular fa-circle-question" v-tooltip.bottom="tstep"></i></label>
          <InputNumber v-model="stepModel" showButtons :step="1" :min="1" :max="500" inputClass="trj-num-wide" class="trj-stepper" />
        </div>
        <div>
          <label>Timeout <i class="fa-regular fa-circle-question" v-tooltip.bottom="ttimeout"></i></label>
          <InputNumber v-model="timeoutModel" showButtons :step="1" :min="1" :max="500" inputClass="trj-num-wide" class="trj-stepper" />
        </div>
      </div>

      <div class="trj-column">
        <label>Play in reverse <i class="fa-regular fa-circle-question" v-tooltip.bottom="tbounce"></i></label>
        <InputSwitch v-model="bounceModel" />
      </div>
      <!-- the atoms between frames while a frame is held (roadmap item 49) -->
      <div class="trj-column">
        <label>Smooth between frames <i class="fa-regular fa-circle-question" v-tooltip.bottom="tsmooth"></i></label>
        <InputSwitch v-model="smoothModel" />
      </div>

      <div class="trj-summary">
        <div><span>Clip</span><strong>{{ seconds(clipMs) }}</strong></div>
        <div><span>Trajectory</span><strong>{{ seconds(needMs) }}</strong><em>{{ frames }} frames</em></div>
        <div><span>Speed</span><strong>{{ speed }}</strong><em>frames / s</em></div>
      </div>
      <div :class="['trj-status', { 'trj-status-ok': fits }]" v-html="status"></div>

      <div class="trj-actions">
        <button type="button" :disabled="fits" @click="fit"><i class="fa-solid fa-arrows-left-right-to-line"></i> Fit the clip to the trajectory</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useToast } from 'primevue/usetoast'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import useRepresentations from '@/modules/representations/useRepresentations'
import useTimeline, { isTimelinePlaying, previewClipFrame } from '@/modules/timeline/useTimeline'
import { trajectoryWindow, closeTrajectoryWindow } from '@/modules/timeline/trajectoryWindow'
import { timelineRevision, cursorItem } from '@/modules/timeline/cursorClip'
import { trajectoryPlayback, clipFrameCoverage } from '@/modules/timeline/trajectoryFrames'
import { changeClipTrajectory } from '@/modules/timeline/clipTrajectory'
import { transitionFixes, lastFrameOfRange } from '@/modules/timeline/transitionFrames'
import { transitionNoticeRequest } from '@/modules/timeline/transitionNotice'
import { removeTimelineNotice } from '@/components/custom/timelineNoticeBus'
import { exportState } from '@/modules/videos/useExport'

const STEP_MS = globals.timeline.step
const WIDTH = 330
const MARGIN = 8
const POSITION_KEY = 'biomovies.trajectoryWindow.position'

export default {
  setup() {

    const ipcRenderer = window.ipcRenderer
    const toast = useToast()
    const { checkTimer, getAllRepresentations, getTrajectoryClip, getTrajectoryStatus, getClipColors, getTransitionTrajectory } = structureStorage()
    const { timeline, timelineModel, getProperty, getKeyframeC, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { currentRepresentationName } = useRepresentations()
    const { fitToTimeline, setFrameActions } = useTimeline()

    const root = ref(null)
    const seconds = (ms) => `${(Math.round(ms / 10) / 100).toFixed(2)} s`
    const visible = computed(() => trajectoryWindow.open && !!getProperty('isTraj'))

    // the clip the right panel edits (Controls.vue): a clip, nothing while a description is selected
    const clip = computed(() => {
      const id = currentRepresentationName.value
      if(!id || getKeyframeC() !== null) return null
      return (getAllRepresentations() || []).some(entry => entry.id === id && entry.type === 'clip') ? id : null
    })
    const clipInfo = computed(() => {
      if(!clip.value) return null
      void timelineRevision.value
      const colors = getClipColors()
      return { number: [...colors.keys()].indexOf(clip.value) + 1, color: colors.get(clip.value) }
    })
    const settingsFit = computed(() => {
      if(!clip.value) return null
      try {
        return getTrajectoryClip(clip.value)?.settingsFit || null
      } catch (e) {
        return null
      }
    })
    const playing = computed(() => isTimelinePlaying())
    const plays = computed(() => !!clip.value && !!getTrajectoryStatus(clip.value))

    const message = computed(() => {
      if(playing.value) return 'The timeline is <strong>playing</strong>: stop it to set the trajectory of a clip.'
      if(!clip.value) return 'Place the timeline <strong>cursor</strong> on a <strong>clip</strong> to set its trajectory.'
      if(!plays.value || !settingsFit.value) return `<strong>Clip ${clipInfo.value?.number}</strong> does not play its trajectory: switch on <strong>Play trajectory for this clip</strong> at the bottom of the right panel.`
      return null
    })

    // ---- the settings (timeline/clipTrajectory.js changeClipTrajectory: stored, then on the timeline and the stage) ----

    const redrawMoment = () => {
      const t = timeline.object.getTime()
      setFrameActions(checkTimer(t), t)
    }

    const frameCount = computed(() => settingsFit.value?.frameCount || 1)
    const range = computed(() => {
      const r = settingsFit.value?.range || [1, 1]
      return [Math.max(1, r[0] || 1), Math.min(frameCount.value, r[1] || 1)]
    })

    // the range handle being dragged shows its frame on the stage (previewClipFrame), until it is let go
    let previewing = false
    let lastRange = null
    let rangeHistoryTimer
    const changeRange = (value) => {
      let r = [Math.round(value[0]), Math.round(value[1])]
      r = [Math.max(1, Math.min(r[0], r[1])), Math.min(frameCount.value, Math.max(r[0], r[1]))]
      const prev = lastRange || range.value
      // while a handle is dragged, the stage shows its frame instead of the moment
      changeClipTrajectory(clip.value, { range: r }, { moment: !previewing })
      lastRange = r
      if(previewing) {
        const moved = r[0] !== prev[0] ? r[0] : (r[1] !== prev[1] ? r[1] : null)
        if(moved !== null) previewClipFrame(clip.value, moved)
      }
      clearTimeout(rangeHistoryTimer)
      rangeHistoryTimer = setTimeout(() => {
        setSaved(false)
        pushToHistory('trajectories', { item_type: 'range', action: 'modify' })
      }, globals.timeOutHistory)
    }
    const startPreview = () => {
      previewing = true
      lastRange = [...range.value]
      window.addEventListener('mouseup', endPreview, { once: true })
    }
    const endPreview = () => {
      if(!previewing) return
      previewing = false
      lastRange = null
      redrawMoment()
    }
    const rangeModel = computed({ get: () => [...range.value], set: val => changeRange(val) })
    const range0 = computed({ get: () => range.value[0], set: val => { if(typeof val === 'number') changeRange([val, range.value[1]]) } })
    const range1 = computed({ get: () => range.value[1], set: val => { if(typeof val === 'number') changeRange([range.value[0], val]) } })

    const changeProp = (prop, value, itemType) => {
      changeClipTrajectory(clip.value, { [prop]: value })
      setSaved(false)
      pushToHistory('trajectories', { item_type: itemType, action: 'modify' })
    }
    const stepModel = computed({ get: () => settingsFit.value?.step || 1, set: val => { if(val) changeProp('step', val, 'step') } })
    const timeoutModel = computed({ get: () => settingsFit.value?.timeout || 1, set: val => { if(val) changeProp('timeout', val, 'timeout') } })
    const bounceModel = computed({ get: () => !!settingsFit.value?.bounce, set: val => changeProp('bounce', val, 'bounce') })
    const smoothModel = computed({ get: () => !!settingsFit.value?.smooth, set: val => changeProp('smooth', val, 'smooth') })

    // ---- a transition between two clips playing their trajectories (roadmap item 19) ----

    // what the trajectory does in it (timeline/transitionFrames.js), and the one-click fixes of a clear change of speed:
    // start the second clip, or end the first, at the frame that keeps the clips' speed. The app never changes a range
    // by itself: these are offered, here and in a notice when the cursor stops on the transition.
    const clipNumbers = () => {
      const colors = getClipColors()
      const order = [...colors.keys()]
      return { number: (id) => order.indexOf(id) + 1, color: (id) => colors.get(id) }
    }
    const applyRange = (target, range) => {
      changeClipTrajectory(target, { range })
      setSaved(false)
      pushToHistory('trajectories', { item_type: 'range', action: 'modify' })
    }
    const describeTransition = (t) => {
      const { number, color } = clipNumbers()
      const nA = number(t.from)
      const nB = number(t.to)
      const plan = t.plan
      const ms = t.bStart - t.aEnd
      const ratio = plan.ratio
      let text
      if(plan.kind === 'backwards') {
        text = `The trajectory starts again: Clip ${nB} starts at frame <strong>${t.fB}</strong>, before the frame Clip ${nA} ends on (<strong>${t.fA}</strong>), so the transition cross-fades the two frames instead of playing.`
      } else if(plan.mismatch === 'stop') {
        text = `Both clips meet at frame <strong>${t.fA}</strong>: the trajectory stands still for ${seconds(ms)}. At the clips' speed it would go through about ${Math.abs(plan.expected)} frames.`
      } else if(plan.mismatch === 'slow') {
        text = `The trajectory slows down to about <strong>${Math.round(ratio * 100)}%</strong> of the clips' speed: ${Math.abs(t.fB - t.fA)} frames in ${seconds(ms)}, where it would go through about ${Math.abs(plan.expected)}.`
      } else if(plan.mismatch === 'fast') {
        text = `The trajectory goes about <strong>${Math.round(ratio * 10) / 10}×</strong> faster than the clips: ${Math.abs(t.fB - t.fA)} frames in ${seconds(ms)}, where it would go through about ${Math.abs(plan.expected)}.`
      } else {
        text = t.fA === t.fB
          ? `The trajectory stays on frame <strong>${t.fA}</strong> during the transition.`
          : `The trajectory keeps playing through the transition, at the clips' speed.`
      }
      // a first clip too short for its range ends before its last frame: the transition starts from where it ended
      const lastA = lastFrameOfRange(t.settingsA)
      if(t.fA !== lastA) text += ` Clip ${nA} ends at frame <strong>${t.fA}</strong>, before the end of its range (${lastA}): the clip is shorter than its trajectory needs.`
      const fixes = []
      if(plan.mismatch) {
        const options = transitionFixes(t, plan)
        if(options.startB.range) fixes.push({ label: `Start Clip ${nB} at frame ${options.startB.frame}`, run: () => applyRange(t.to, options.startB.range) })
        if(options.endA.range) fixes.push({ label: `End Clip ${nA} at frame ${options.endA.frame}`, run: () => applyRange(t.from, options.endA.range) })
      }
      // 'backwards' with no fix in the trajectory (99 then 1): what would keep it moving
      if(plan.mismatch === 'backwards' && !fixes.length) text += ` To keep it moving, start Clip ${nB} at a later frame or end Clip ${nA} at an earlier one (at the clips' speed the transition goes through about ${Math.abs(plan.expected)} frames).`
      const speedValue = ms > 0 ? Math.abs(t.fB - t.fA) / (ms / 1000) : 0
      return {
        id: t.trans, from: t.from, to: t.to, numberA: nA, numberB: nB, colorA: color(t.from), colorB: color(t.to),
        frames: plan.kind === 'backwards' ? `${t.fA} | ${t.fB}` : `${t.fA} → ${t.fB}`,
        ms,
        speed: plan.kind === 'backwards' ? '–' : Math.round(speedValue * 10) / 10,
        speedNote: plan.kind === 'backwards' ? 'cross-fade' : 'frames / s',
        mismatch: plan.mismatch, text, fixes,
        // the same situation (to tell it in a notice only once)
        key: [t.trans, t.fA, t.fB, t.sA, t.sB, plan.span].join(':')
      }
    }
    const transition = computed(() => {
      if(playing.value) return null
      void timelineRevision.value
      const item = cursorItem.value
      if(!item || item.kind !== 'transition') return null
      const t = getTransitionTrajectory(item.id)
      return t ? describeTransition(t) : null
    })

    // the notice: when the cursor stops on such a transition with a clear change of speed, once for each situation in
    // a session ("Keep it" leaves it as it is); and every time the transition is clicked (transitionNotice.js)
    const told = new Set()
    // the transition of the notice shown last: the notice goes as soon as its change of speed is fixed (a range changed
    // here or in the panel), also when the fix is not one of its buttons
    const toldAbout = ref(null)
    const tell = (t) => {
      toldAbout.value = t.id
      const summary = { stop: 'The trajectory stops in this transition', slow: 'The trajectory slows down in this transition', fast: 'The trajectory speeds up in this transition', backwards: 'The trajectory starts again in this transition' }[t.mismatch]
      toast.add({
        severity: 'warn',
        summary,
        detail: t.text,
        group: 'timeline',
        life: 20000,
        tag: `transition:${t.id}`,
        actions: [...t.fixes, { label: 'Keep it', plain: true, run: () => {} }]
      })
    }
    const toldStillApplies = computed(() => {
      void timelineRevision.value
      return !!toldAbout.value && !!getTransitionTrajectory(toldAbout.value)?.plan.mismatch
    })
    watch(toldStillApplies, (applies) => {
      if(applies || !toldAbout.value) return
      removeTimelineNotice(`transition:${toldAbout.value}`)
      toldAbout.value = null
    })
    watch(() => transition.value?.key, () => {
      const t = transition.value
      // not while a video is made (it moves the cursor through every transition)
      if(!t || !t.mismatch || told.has(t.key) || exportState.running) return
      told.add(t.key)
      tell(t)
    })
    watch(transitionNoticeRequest, (request) => {
      if(!request || playing.value || exportState.running) return
      const t = getTransitionTrajectory(request.id)
      if(!t || !t.plan.mismatch) return
      const described = describeTransition(t)
      told.add(described.key)
      tell(described)
    })

    // ---- the numbers ----

    // the clip's keyframes as drawn (their times change while dragged; timelineRevision follows the redraws)
    const clipTimes = computed(() => {
      void timelineRevision.value
      const row = timelineModel.rows.find(item => item.id === getProperty('currentFile'))
      const kfs = (row?.keyframes || []).filter(kf => kf.clip === clip.value).map(kf => kf.val).sort((a, b) => a - b)
      return kfs.length >= 2 ? [kfs[0], kfs[kfs.length - 1]] : [0, 0]
    })
    const clipMs = computed(() => clipTimes.value[1] - clipTimes.value[0])
    const frames = computed(() => range.value[1] - range.value[0] + 1)
    // how the clip plays its range (trajectoryFrames.js trajectoryPlayback, as the setTrajectory command tells it):
    // the time the settings need, the speed, whether the clip's length fits
    const playback = computed(() => settingsFit.value ? trajectoryPlayback({ ...settingsFit.value, range: range.value }, clipTimes.value[0], clipTimes.value[1]) : null)
    // the line under the slider (clipFrameCoverage): its segments, in % of the slider's width, and what they mean
    const coverage = computed(() => {
      if(!settingsFit.value) return null
      const c = clipFrameCoverage({ ...settingsFit.value, range: range.value }, clipTimes.value[0], clipTimes.value[1])
      const span = Math.max(1, frameCount.value - 1)
      const at = (frame) => (frame - 1) / span * 100
      const segment = (kind, [a, b]) => ({ kind, left: `${at(a)}%`, width: `max(3px, ${at(b) - at(a)}%)` })
      const frames = ([a, b]) => a === b ? `frame ${a}` : `frames ${a} to ${b}`
      const segments = [segment(c.state === 'short' ? 'cut' : 'whole', c.shown)]
      let tip = c.state === 'short'
        ? `The clip shows ${frames(c.shown)} of the range (${range.value[0]} to ${range.value[1]}): it is too short for the rest.`
        : `The clip shows the whole range (${frames(c.shown)}).`
      if(c.hold) {
        segments.push(segment('hold', c.hold))
        const last = settingsFit.value.bounce ? c.shown[0] : c.shown[1]
        tip += ` Then it stays on frame ${last} for the rest of the clip, as long as ${frames(c.hold)} would take.`
      }
      return { segments, tip }
    })
    const needMs = computed(() => playback.value?.needMs || 0)
    const speed = computed(() => playback.value?.speed || 0)
    const fits = computed(() => playback.value?.state === 'fits')
    const status = computed(() => {
      const p = playback.value
      if(!p) return ''
      if(p.state === 'fits') return `The clip plays the whole range, from frame <strong>${p.first}</strong> to <strong>${p.last}</strong>.`
      if(p.state === 'holds') return `Frame <strong>${p.last}</strong> is reached after ${seconds(p.needMs)} and stays for the last <strong>${seconds(p.restMs)}</strong> of the clip.`
      return `The clip ends at frame <strong>${p.endFrame}</strong>: it needs <strong>${seconds(p.shortMs)}</strong> more to reach frame ${p.last}.`
    })

    // "Fit the clip to the trajectory" (useTimeline.js fitToTimeline). It replaces the "Fit clip in timeline" switch,
    // which could not keep its promise when the next item was too close; the stored `fit` flag is no longer read. When
    // the next item is in the way, the user is asked to make room: everything after the clip moves later (the
    // setTrajectory command's ripple, commands/timelineCommands.js), the descriptions left too short removed, named in
    // the question first (roadmap item 23). One undo step.
    const fitted = () => {
      redrawMoment()
      setSaved(false)
      pushToHistory('trajectories', { item_type: 'fit', action: 'modify' })
    }
    const fit = async () => {
      const result = fitToTimeline(clip.value, needMs.value)
      if(result.fitted) return fitted()
      const [start, end] = clipTimes.value
      const delta = (playback.value?.fitMs || needMs.value) - (end - start)
      const [{ ripple }, { descriptionItems, clearStaleSelection, nameItem }, { planDescriptionsWarp }] = await Promise.all([
        import('@/modules/commands/timelineCommands'),
        import('@/modules/commands/context'),
        import('@/modules/timeline/ripple')
      ])
      const descriptions = descriptionItems()
      const lost = planDescriptionsWarp(descriptions.map(item => ({ id: item.id, start: item.start, end: item.end })), end, delta).removed
      const lostNames = descriptions.filter(item => lost.includes(item.id)).map(nameItem)
      const ok = await ipcRenderer.invoke('confirm-dialog', {
        title: 'Fit the clip to the trajectory',
        message: `Move everything after ${seconds(end)} later by ${seconds(delta)}?`,
        detail: `With these settings the trajectory needs ${seconds(result.needed)}, but the next item leaves room for ${seconds(Math.max(0, result.room))} from the start of the clip. Moving what follows makes room for it.${lostNames.length ? `\n\nThese descriptions would become too short and be removed: ${lostNames.join(', ')}.` : ''}\n\nOne undo reverts it.`,
        ok: 'Move and fit'
      })
      if(!ok) return
      ripple(end, delta)
      clearStaleSelection()
      fitted()
    }

    // ---- tooltips ----

    const platform = reactive({ ctrl: 'Ctrl', alt: 'Alt' })
    ipcRenderer.invoke('platform').then(p => {
      platform.ctrl = p?.isMac ? '⌘' : 'Ctrl'
      platform.alt = p?.isMac ? '⌥' : 'Alt'
    }).catch(() => {})
    const trange = computed(() => `The frames of the trajectory the clip plays. Shortcuts:\n ${platform.ctrl}+${platform.alt}+1 / 2: first frame down / up,\n ${platform.ctrl}+${platform.alt}+3 / 4: last frame down / up`)
    const tstep = 'Number of frames between playing steps'
    const ttimeout = `Timeline steps (${STEP_MS} ms each) between playing steps`
    const tbounce = 'Play the range from its last frame to its first one'
    const tsmooth = 'When the clip holds each frame for a moment (a timeout above 1), move the atoms from one frame to the next instead: smoother. In straight lines: best with frames close in time, and with molecules made whole across periodic boundaries'

    // the range shortcuts (Ctrl / Cmd + Alt + 1 to 4, background.js 'traj-range')
    ipcRenderer.on('traj-range', (type, inc) => {
      if(!visible.value || message.value) return
      const r = [...range.value]
      r[type === 'i' ? 0 : 1] += inc
      if(r[0] <= r[1]) changeRange(r)
    })

    // ---- the window: moved by its title, kept inside the editor, where it was is remembered ----

    const pos = reactive({ x: 0, y: 0 })
    const clamp = () => {
      const h = root.value?.offsetHeight || 300
      pos.x = Math.max(MARGIN, Math.min(pos.x, window.innerWidth - WIDTH - MARGIN))
      pos.y = Math.max(MARGIN, Math.min(pos.y, window.innerHeight - h - MARGIN))
    }
    const place = () => {
      let saved = null
      try {
        saved = JSON.parse(window.localStorage.getItem(POSITION_KEY) || 'null')
      } catch (e) {
        saved = null
      }
      if(saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
        pos.x = saved.x
        pos.y = saved.y
      } else {
        // by default at the right of the stage, under the tools' height
        const stage = document.querySelector('#split-stg')?.getBoundingClientRect()
        pos.x = stage ? stage.right - WIDTH - 16 : window.innerWidth - WIDTH - 360
        pos.y = stage ? stage.top + 16 : 80
      }
      nextTick(clamp)
    }
    const remember = () => {
      try {
        window.localStorage.setItem(POSITION_KEY, JSON.stringify({ x: pos.x, y: pos.y }))
      } catch (e) {
        // no storage (private window): the default place next time
      }
    }
    let moving = null
    const onMove = (e) => {
      if(!moving) return
      pos.x = moving.x + e.clientX - moving.startX
      pos.y = moving.y + e.clientY - moving.startY
      clamp()
    }
    const endMove = () => {
      moving = null
      window.removeEventListener('mousemove', onMove)
      remember()
    }
    const startMove = (e) => {
      if(e.button !== 0) return
      e.preventDefault()
      moving = { x: pos.x, y: pos.y, startX: e.clientX, startY: e.clientY }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', endMove, { once: true })
    }

    const close = () => closeTrajectoryWindow()

    // Esc closes it (before exploration mode's Esc, Timeline.vue), unless a dialog is open or a field outside it is
    // being typed in
    const onKey = (e) => {
      if(e.key !== 'Escape' || !visible.value) return
      if(document.querySelector('.p-dialog-mask, .exp-modal')) return
      const tag = e.target?.tagName
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable
      if(inField && !root.value?.contains(e.target)) return
      e.stopPropagation()
      close()
    }

    watch(visible, (open) => { if(open) place() })
    const onResize = () => { if(visible.value) clamp() }
    onMounted(() => {
      window.addEventListener('keydown', onKey, true)
      window.addEventListener('resize', onResize)
      if(visible.value) place()
    })
    onBeforeUnmount(() => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('mousemove', onMove)
      clearTimeout(rangeHistoryTimer)
      closeTrajectoryWindow()
    })

    return {
      root, visible, pos, startMove, close,
      clipInfo, message, transition,
      frameCount, rangeModel, range0, range1, startPreview, endPreview, coverage,
      stepModel, timeoutModel, bounceModel, smoothModel,
      clipMs, needMs, frames, speed, fits, status, seconds, fit,
      trange, tstep, ttimeout, tbounce, tsmooth
    }
  }
}
</script>

<style>
  .trj-window {
    position: fixed; z-index: 900; width: 330px;
    background: var(--notice-panel); border: 1px solid var(--notice-border); border-radius: 6px;
    box-shadow: 0 10px 32px rgba(0, 0, 0, .45);
    color: var(--notice-text); font-size: 13px; text-align: left;
  }
  .trj-head {
    display: flex; justify-content: space-between; align-items: center; gap: .5rem;
    padding: .55rem .75rem; border-bottom: 1px solid var(--notice-border);
    cursor: move; user-select: none; font-weight: 600;
  }
  .trj-title { display: flex; align-items: center; gap: .45rem; min-width: 0; }
  .trj-title i { color: var(--notice-sub); }
  .trj-clip { font-weight: 400; color: var(--notice-sub); }
  .trj-swatch { width: 12px; height: 12px; border-radius: 3px; flex: none; }
  .trj-close { color: var(--notice-sub); cursor: pointer; padding: .1rem .2rem; }
  .trj-close:hover { color: var(--notice-text); }
  .trj-message { padding: .9rem .9rem 1rem; color: var(--notice-sub); line-height: 1.45; }
  .trj-message strong { color: var(--notice-text); }
  .trj-body { padding: .7rem .9rem .85rem; display: flex; flex-direction: column; gap: .45rem; }
  .trj-body label { color: var(--notice-sub); user-select: none; }
  .trj-body label i { font-size: 11px; }
  .trj-line { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
  .trj-range-inputs { display: flex; align-items: center; color: var(--notice-text); font-weight: 700; }
  .trj-window .p-inputtext { font-size: .75rem; padding: .2rem; background: var(--input-background); border-color: var(--common-grey); color: var(--input-color); }
  .trj-window .p-inputtext.trj-range-input { width: 2.8rem; height: 1rem; padding: .1rem; font-size: 13px; font-weight: 700; background: transparent; border-color: transparent; color: var(--notice-text); text-align: left; }
  .trj-window .p-inputtext.trj-range-input.trj-range-input-start { text-align: right; }
  .trj-window .p-inputtext.trj-range-input:enabled:focus { box-shadow: 0 0 0 .1rem rgba(119, 127, 136, .2); }
  .trj-range-inputs span { margin: 0 .15rem; }
  .trj-window .trj-num-wide { width: 100%; }
  .trj-window .opacity-slider.trj-slider { margin: .45rem 5% .2rem; }
  .trj-column { display: flex; flex-direction: column; align-items: flex-start; gap: .3rem; }
  .trj-hint { font-size: 11px; color: var(--notice-sub); }
  .trj-coverage { position: relative; height: 5px; margin: .1rem 5% .35rem; }
  .trj-cover { position: absolute; top: 0; height: 5px; border-radius: 3px; }
  .trj-cover-whole { background: #4caf50; }
  .trj-cover-cut { background: #e6b800; }
  .trj-cover-hold { background: #f28e2b; }
  .trj-pair { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; margin-top: .2rem; }
  .trj-pair > div { display: flex; flex-direction: column; gap: .25rem; min-width: 0; }
  .trj-pair .p-inputnumber.trj-stepper { width: 100%; height: 1.5rem; }
  .trj-pair .trj-stepper .p-inputnumber-button-group .p-button.p-button-icon-only { width: 1.6rem; }
  .trj-summary {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: .4rem; margin-top: .35rem;
    padding: .5rem .55rem; border: 1px solid var(--notice-border); border-radius: 5px;
  }
  .trj-summary div { display: flex; flex-direction: column; min-width: 0; }
  .trj-summary span { font-size: 11px; color: var(--notice-sub); }
  .trj-summary strong { font-size: 14px; }
  .trj-summary em { font-style: normal; font-size: 11px; color: var(--notice-sub); }
  .trj-status { font-size: 12px; line-height: 1.4; color: var(--notice-warn); }
  .trj-status.trj-status-ok { color: var(--notice-info); }
  .trj-actions { display: flex; justify-content: flex-end; margin-top: .2rem; }
  .trj-actions button {
    background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: .35rem .8rem;
    cursor: pointer; font-size: 13px; white-space: nowrap;
  }
  .trj-actions button i { margin-right: .3rem; }
  .trj-actions button:disabled { opacity: .45; cursor: default; }
  .trj-actions.trj-actions-column { flex-direction: column; align-items: stretch; gap: .35rem; }
  .trj-swatch.trj-swatch-to { margin-left: -.3rem; }
</style>
