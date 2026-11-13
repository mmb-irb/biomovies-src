<template>
  <div id="timeline">
    <!-- KEEP IN SYNC: the start screen draws a still copy of this timeline (toolbar, outline column, canvas) (src/components/common/EditorBackdrop.vue). When adding, removing or reordering a toolbar button, or changing sizes or colours, update it there as well. -->
    <div class="tml-toolbar">

      <div id="timer">{{ toolbarTimer }}</div>

      <ButtonNew />
      <Button icon="fa-solid fa-trash-can" :disabled="!remClip.status" class="p-button-rounded p-button-text toolbar-button" id="btn-remove" v-tooltip.top="remove" v-on:dblclick="deleteClip" />
      <Button icon="fa-solid fa-scissors" :disabled="!splitEnabled" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="split" @click="splitItem" />
      <Button icon="fa-solid fa-object-group" :disabled="!joinEnabled" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="join" @click="joinItems" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-rotate-right" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="reset" @click="resetTimeline" />
      <Button :icon="panning ? 'fa-solid fa-hand-back-fist' : 'fa-solid fa-hand'" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="panning ? pan[1]: pan[0]" @click="panTimeline" />
      <Button :icon="'fa-solid fa-magnifying-glass'" :class="`p-button-rounded p-button-text toolbar-button ${zooming ? 'zoom-selected' : ''}`" v-tooltip.top="zooming ? zoom[1]: zoom[0]" @click="zoomTimeline" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-layer-group fa-rotate-by" :disabled="multKfs.length < 2" style="--fa-rotate-angle: -90deg;" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="orient[0]" @click="sameClipReorientation(3)" />
      <Button icon="fa-solid fa-layer-group fa-rotate-by" :disabled="multKfs.length < 2" style="--fa-rotate-angle: 90deg;" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="orient[1]" @click="sameClipReorientation(4)" />
      <Button icon="fa-solid fa-arrows-to-circle" :disabled="multKfs.length < 2" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="orient[2]" @click="sameClipReorientation(5)" />
      <Button icon="fa-solid fa-check-to-slot" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="select_all" @click="selectAllKfs()" />
      <Button icon="fa-brands fa-staylinked fa-rotate-by" style="--fa-rotate-angle: -45deg;" class="p-button-rounded p-button-text toolbar-button" :disabled="multKfsPush.length != 2" v-tooltip.top="reassociate" @click="linkTransition()" />
      <Button icon="fa-solid fa-square-arrow-up-right fa-rotate-by" :disabled="multKfsPush.length < 1 && multKfsPushC.length < 1" style="--fa-rotate-angle: -135deg;" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="push[0]" @click="pushFrames(-1)" @mousedown="initPushFrames(-1)" @mouseup="endPushFrames" />      
      <Button icon="fa-solid fa-square-arrow-up-right fa-rotate-by" :disabled="multKfsPush.length < 1 && multKfsPushC.length < 1" style="--fa-rotate-angle: 45deg;" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="push[1]" @click="pushFrames(1)" @mousedown="initPushFrames(1)" @mouseup="endPushFrames" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-backward-fast" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="first" @click="fastTimeline(-1)" />
      <Button icon="fa-solid fa-backward-step" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="previous" @click="stepTimeline(-1)" @mousedown="initStepTimeline(-1)" @mouseup="endStepTimeline" />
      <Button :icon="playing ? 'fa-solid fa-pause' : 'fa-solid fa-play'" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="playing ? play[1] : play[0]" @click="playTimeline" />
      <Button icon="fa-solid fa-forward-step" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="next" @click="stepTimeline(1)" @mousedown="initStepTimeline(1)" @mouseup="endStepTimeline" />
      <Button icon="fa-solid fa-forward-fast" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="last" @click="fastTimeline(1)" />

      <!--<div id="frame-btn">
        <SelectButton v-model="frameRate" :options="frameOptions"  optionLabel="name" @change="changeFrameRate" />
      </div>-->

      <!-- the cursor's place among the frames the clip shows, over how many it shows (a range cut by a short clip: the
           frames that fit); the trajectory's own frame number in the tooltip -->
      <div v-if="isTraj == 'true' && modelFitFrames && trjIsActive" class="numfr" v-tooltip.top="clipFrames ? clipFrames.tip : ''">{{ clipFrames ? clipFrames.position : currTrjFrame }} / {{ clipFrames ? clipFrames.count : totalTrjFrames }}</div>

      <!-- a transition between two clips playing their trajectories: the cursor's place among the frames it goes through
           (from the frame the clip before ends on to the one the clip after starts on), over how many -->
      <div v-if="isTraj == 'true' && modelFitFrames && !trjIsActive && transFrames" class="numfr" v-tooltip.top="transFrames.tip">{{ transFrames.text }}</div>

      <div v-if="isTraj == 'true' && modelFitFrames && !trjIsActive && !transFrames" class="numfr numfr-disabled">{{ currTrjFrame }} / {{ totalTrjFrames }} </div>

      <!--<div id="fit-traj" v-if="isTraj == 'true'">
        <label><a href="#" target="_blank" style="color:#fff" v-tooltip.top="modelFitFrames ? tfit[1] : tfit[0]"><i class="fa-regular fa-circle-question"></i></a>&nbsp;Fit trajectory</label>
        <InputSwitch v-model="modelFitFrames" />
      </div>-->

    </div>
    <div id="tml-content">
      <div class="tml-outline">
        <div class="tml-outline-header" id="tml-outline-header"></div>
        <!--<div class="tml-outline-scroll-container" id="tml-outline-scroll-container" onwheel="outlineMouseWheel(arguments[0])">-->
        <div class="tml-outline-scroll-container" id="tml-outline-scroll-container">
          <div class="tml-outline-items" id="tml-outline-container"></div>
        </div>
      </div>
      <div id="tml" ></div>
    </div>
    <!-- exploration mode (modules/timeline/exploration.js): the timeline is paused under this veil -->
    <div v-if="exploring" class="tml-exploring" @mousedown.stop @wheel.stop.prevent>
      <div class="tml-exploring-card">
        <i class="fa-solid fa-binoculars tml-exploring-icon"></i>
        <div class="tml-exploring-text">
          <span class="tml-exploring-title">Exploring the stage</span>
          <span>The timeline is paused and camera moves are not saved. Labels, distances and representation changes go to the clip under the cursor.</span>
        </div>
        <!-- no tooltip while disabled (the cursor not on a keyframe of the clip) -->
        <Button label="Use this view" icon="fa-solid fa-camera" :disabled="!kfAtCursor" class="p-button-sm tml-exploring-btn tml-exploring-btn-outline" v-tooltip.top="{ value: useViewTip, disabled: !kfAtCursor }" @click="useView" />
        <Button label="Back to timeline" icon="fa-solid fa-arrow-rotate-left" class="p-button-sm tml-exploring-btn" v-tooltip.top="'Back to the timeline and its camera (Esc)'" @click="leaveExploring" />
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, onMounted, onBeforeUnmount, reactive, toRefs } from 'vue'
import globals from '@/globals'
//import { Timeline } from 'animation-timeline-js'
import commonUtils from '@/modules/utils/common'
import useTimeline from '@/modules/timeline/useTimeline'
import useFlags from '@/modules/common/useFlags'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useTransitions from '@/modules/representations/useTransitions'
import useCaptions from '@/modules/captions/useCaptions'
import ButtonNew from '@/components/timeline/ButtonNew'
import installKeyframeGlyphs from '@/modules/timeline/keyframeGlyphs'
import installTimelineLook from '@/modules/timeline/timelineLook'
import installTimelineZoom from '@/modules/timeline/timelineZoom'
import installTrajectoryTooltip from '@/modules/timeline/trajectoryTooltip'
import { requestTransitionNotice } from '@/modules/timeline/transitionNotice'
import { installCursorItemRefresh, resetCursorRest, timelineRevision } from '@/modules/timeline/cursorClip'
import { clipFrameCoverage } from '@/modules/timeline/trajectoryFrames'
import { exploration, leaveExploration, keyframeAtCursor, useExploredView, resetExploration } from '@/modules/timeline/exploration'
import { toggleExploration } from '@/modules/timeline/useTimeline'
import { stageWindowStatus } from '@/modules/structure/stageWindowState'
import { followCursor, stageWindowIdle } from '@/modules/structure/stageWindowSync'
import { KEYS } from '@/modules/common/shortcutKeys'
export default {
  components: { ButtonNew },
  props: ["isProject", "isTraj"],
  setup(props) {

    const ipcRenderer = window.ipcRenderer

    const { convertMsToMinutesSecondsMs } = commonUtils()
    const { /*storedRepresentations,*/ getAllKeyframes, getAlignableKeyframes, getRowKeyframes, getLastKeyframe, getKeyframeInfo, getAllRepresentations, getJoinableClips, getJoinableCaptions, /*mapFrames,*/ checkTimer, checkTimerC, getTrajectoryStatus, getTrajectorySettingsPropFit, getTrajectoryClip, getTransitionTrajectory } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { timeline, timelineModel, setKeyframe, getKeyframe, getFirstKeyframe, getProperty, setProperty, setSaved, getControlFrames } = structureSettings()
    const { /*removeRepresentation,*/ playerStatus, /*setFrameActions,*/ onTimeChanged, onSelected, onMouseDown, onDoubleClick, onDrag, finishMultiDrag, createRows, moveTimelineIntoTheBounds, moveFrames, recalculateAllMaxMin, applyOrientationToMolstar, updateRemoveFromSelection/*, moveFramesC*/ } = useTimeline()
    const { setFlagStatus } = useFlags()
    const { currentRepresentationName, removeClip, splitClip, joinClips, reorientFrames, associateClipTrans /*reorientClip, getRepresentationByName, setCurrentRepresentation*/ } = useRepresentations()
    const { removeTransition } = useTransitions()
    const { removeCaption, splitCaption, joinCaptions, selectedWholeCaption } = useCaptions()
    //const { setComponentVisibility } = useComponents()

    const tooltips = reactive({
      remove: 'Click twice to remove selected clip or transition',
      split: `Split the selected clip or description in two at the timeline cursor\n(double click it, or ${KEYS.ctrl} + click, where it must be cut)`,
      join: 'Join two consecutive clips, or descriptions, in one\n(select the last keyframe of one, then Shift + click the first keyframe of the next one)',
      reset: `Reset timeline`,
      pan: [`Enable pan mode`, `Disable pan mode`],
      zoom: [`Enable zoom`, `Disable zoom`],
      orient: [`Align all keyframes of the selection with the first one`, `Align all keyframes of the selection with the last one`, `Align all keyframes of the selection with the one under the timeline cursor\n(click it first, then Shift + click the others)`],
      select_all: 'Select all keyframes',
      reassociate: 'Associate transition to clip',
      push: [`Move selected\nkeyframes to left`, `Move selected\nkeyframes to right`],
      first: `Go to the first frame`,
      previous: `Go to the previous frame`,
      play: [`Play timeline`, `Pause timeline`],
      next: `Go to the next frame`,
      last: `Go to the last frame`,
      tfit: ["Enable to adjust the trajectory frames to the timeline. Click for more information.", "Disable to mismatch the trajectory frames and the timeline. Click for more information."]
    })


    const currRepr = computed(() => currentRepresentationName.value)
    const currKF = computed(() => getKeyframe())
    //const remClip = computed(() => removeRepresentation)
    const remClip = computed(() => getProperty('removeClip'))
    // Split: a whole description selected (Ctrl + click, which also puts the cursor where it was clicked;
    // useCaptions.js splitCaption), or else a whole clip, as for removing it; not a transition, and not two keyframes of
    // different items (kfPair)
    const splitEnabled = computed(() => {
      if(selectedWholeCaption()) return true
      const clip = getProperty('currentClip')
      if(!clip || getProperty('kfPair')) return false
      return getAllRepresentations().some(item => item.id === clip && item.type === 'clip')
    })
    const splitItem = () => selectedWholeCaption() ? splitCaption() : splitClip()
    // Join: the last keyframe of a clip and the first of the clip right after it (structureStorage getJoinableClips), or
    // the same with two descriptions and no clip keyframe selected (getJoinableCaptions)
    const joinableCaptions = () => !(getProperty('multipleKFsPush') || []).length && getJoinableCaptions(getProperty('multipleKFsPushC')) !== null
    const joinEnabled = computed(() => getJoinableClips(getProperty('multipleKFsPush')) !== null || joinableCaptions())
    const joinItems = () => joinableCaptions() ? joinCaptions() : joinClips()
    const multKfs = computed(() => getProperty('multipleKFs'))
    const multKfsPush = computed(() => getProperty('multipleKFsPush') ? getProperty('multipleKFsPush') : [])
    const multKfsPushC = computed(() => getProperty('multipleKFsPushC') ? getProperty('multipleKFsPushC') : [])
    const fitFrames = computed(() => getProperty('fitFrames'))
    const currTrjFrame = computed(() => getControlFrames('currentTrajectoryFrame'))
    // `currTimelineClip.value` can be a real two-clip transition's own id
    // (`setControlFrames('currentTimelineClip', ...)` sets it to
    // `moment.representation` unconditionally, transitions included, the
    // instant the cursor is anywhere within one -- not gated on trajectories-
    // in-transitions ever actually running). A transition built from two
    // clips stores its trajectory as separate `init_traj`/`end_traj` blocks
    // (structureStorage.js's own `insertTransitionToRepresentations`), not the
    // single `.trajectory` every clip/fade has -- `getTrajectorySettingsPropFit`
    // assumes the latter unconditionally and throws on the former. Guarded the
    // same way the sibling `trjIsActive` computed right below already guards
    // its own equivalent read (`getTrajectoryStatus`) -- a real, pre-existing
    // gap in this same file, not new, just never crashed before because
    // nothing else here read trajectory info this way yet.
    const trjRange = computed(() => {
      //getControlFrames('currentTrajectoryRange')
      const clp = currTimelineClip.value ? currTimelineClip.value : globals.representations.first_name
      try {
        return getTrajectorySettingsPropFit(clp, 'range')
      } catch(e) {
        return [0, 0]
      }
    })
    // Phase 7h-ii follow-up: was `getFrameCount()` (ngl/useTrajectories.js),
    // reading NGL's own live player object directly -- unconditionally crashed
    // ("Cannot read properties of null (reading 'traj')") the moment a real
    // trajectory loaded under the Molstar backend, since no NGL player is ever
    // created there. Reads the exact same frameCount out of storage
    // (`settingsFit.frameCount`, kept correct for BOTH backends by
    // loadFileToStage's own trajectory branch on either side, Phase 7h-i)
    // instead of NGL's live object -- same try/catch guard as `trjRange`
    // above, for the same reason (a transition's own id has no plain
    // `.trajectory`).
    const totalTrjFrames = computed(() => {
      const clp = currTimelineClip.value ? currTimelineClip.value : globals.representations.first_name
      try {
        return getTrajectorySettingsPropFit(clp, 'frameCount')
      } catch(e) {
        // a transition (no trajectory of its own): the trajectory's frames, as a clip has them
        return getAllRepresentations().find(item => item.type === 'clip' && item.trajectory?.settingsFit?.frameCount)?.trajectory.settingsFit.frameCount || 0
      }
    })
    const currTimelineClip = computed(() => getControlFrames('currentTimelineClip'))
    const trjIsActive = computed(() => {
      //const clp = currTimelineClip.value ? currTimelineClip.value : globals.representations.first_name
      try {
        return getTrajectoryStatus(currTimelineClip.value)
      } catch(e) {
        return false
      }
    })

    // what the clip under the cursor shows of its range (trajectoryFrames.js clipFrameCoverage), from its keyframes as
    // drawn (timelineRevision follows the redraws)
    const clipFrames = computed(() => {
      void timelineRevision.value
      const clp = currTimelineClip.value
      if(!clp || !trjIsActive.value) return null
      let settingsFit
      try {
        settingsFit = getTrajectoryClip(clp)?.settingsFit
      } catch(e) {
        return null
      }
      if(!settingsFit?.range) return null
      const row = timelineModel.rows.find(item => item.id === getProperty('currentFile'))
      const times = (row?.keyframes || []).filter(kf => kf.clip === clp).map(kf => kf.val).sort((a, b) => a - b)
      if(times.length < 2) return null
      const coverage = clipFrameCoverage(settingsFit, times[0], times[times.length - 1])
      const frame = currTrjFrame.value
      const shownText = coverage.shown[0] === coverage.shown[1] ? `frame ${coverage.shown[0]}` : `frames ${coverage.shown[0]} to ${coverage.shown[1]}`
      return {
        position: coverage.positionOf(frame),
        count: coverage.count,
        tip: `Trajectory frame ${frame} of ${settingsFit.frameCount || totalTrjFrames.value}; the clip shows ${coverage.count} frame${coverage.count > 1 ? 's' : ''} (${shownText})`
      }
    })

    // the same on a transition between two clips playing their trajectories (structureStorage getTransitionTrajectory,
    // timeline/transitionFrames.js): the frames from fA to fB; 'backwards' shows two frames cross-fading
    const transFrames = computed(() => {
      void timelineRevision.value
      const clp = currTimelineClip.value
      let t = null
      try {
        t = clp ? getTransitionTrajectory(clp) : null
      } catch(e) {
        t = null
      }
      if(!t) return null
      const of = t.settingsA.frameCount || totalTrjFrames.value
      if(t.plan.kind === 'backwards') {
        return { text: `${t.fA} ⇄ ${t.fB}`, tip: `Trajectory frames ${t.fA} and ${t.fB} of ${of} cross-fade: the clip after starts again` }
      }
      const count = Math.abs(t.fB - t.fA) + 1
      const frame = currTrjFrame.value
      const position = Math.min(count, Math.max(1, Math.abs(frame - t.fA) + 1))
      const shownText = count === 1 ? `frame ${t.fA}` : `frames ${t.fA} to ${t.fB}`
      return {
        text: `${position} / ${count}`,
        tip: `Trajectory frame ${frame} of ${of}; the transition goes through ${count} frame${count > 1 ? 's' : ''} (${shownText})`
      }
    })

    const isProject = ref(props.isProject)

    const settingsTml = globals.timeline
    const settingsRepr = globals.representations

    //const frameOptions = globals.frameOptions

    let timer = ref(0)
    let playing = ref(false)
    let panning = ref(false)
    let zooming = ref(false)
    let picking = ref(false)
    //let frameRate = ref(globals.frameOptions.filter(item => item.value === getProperty('timelineStep'))[0])

    // timeline model
    //const model = settingsTml.model
    const cmodel = computed(() => timelineModel)
    // update row name with file name
    timelineModel.rows[0].id = getProperty('currentFile')
    //console.log(cmodel.value.rows[0])
    
    // custom options
    const customOptions = settingsTml.options
    const snapStep = computed(() => getProperty('timelineStep'))
    customOptions.snapStep = getProperty('timelineStep')

    // animation-timeline-js's setTime() only fires its change callback
    // (setFrameActions, which applies fade opacity/orientation/etc for that time)
    // when the value actually differs from the timeline's current one -- if the
    // editor was left sitting exactly at the requested time before an export
    // starts (most commonly t=0), the callback silently never runs and the stage
    // keeps showing whatever it was already showing. Forcing a guaranteed-different
    // value first makes the real setTime always register as a change.
    // The dummy value must land on an actually-mapped frame/keyframe of the
    // timeline (a multiple of the step, within range) -- landing in a gap makes
    // checkTimer classify it as blank ('bk'), which hides the whole component via
    // setComponentVisibility(false) right before this function restores it,
    // and that transient hide/show was clobbering the opacity we're about to set.
    // which glyph a keyframe gets: the outer keyframe of a fade in / fade out (the side with no clip), or the
    // two ends of a transition (also the clip side of a fade); null for clips and captions
    const resolveKeyframeGlyph = (keyframe) => {
      const info = getKeyframeInfo(keyframe.id)
      if(!info || info.parentKind !== 'transition') return null
      const entry = getAllRepresentations().find(item => item.id === info.parentId)
      if(!entry) return null
      if(entry.init === null && info.position === 'start') return 'fade-outer'
      if(entry.end === null && info.position === 'end') return 'fade-outer'
      return info.position === 'start' ? 'transition-start' : 'transition-end'
    }

    const forceSetTime = (time) => {
        if(timeline.object.getTime() === time) {
            const dummy = time > 0 ? time - globals.timeline.step : time + globals.timeline.step
            timeline.object.setTime(dummy)
        }
        timeline.object.setTime(time)
    }

    //let timeline
    //const timeline = timeline
    let init_zoom

    /*ipcRenderer.on("full-screen", async (event, state) => {
        if(state) document.querySelector("#timeline").style.display = 'none';
        else document.querySelector("#timeline").style.display = 'block';
    });*/

    // exploration mode (modules/timeline/exploration.js): the timeline is paused, its shortcuts do nothing
    const exploring = computed(() => exploration.on)
    // "Use this view": only with the cursor on a keyframe of the clip (worked out when the mode starts: the cursor
    // does not move while exploring)
    const kfAtCursor = ref(null)
    watch(exploring, (on) => { kfAtCursor.value = on ? keyframeAtCursor() : null })
    const useViewTip = 'Copy this camera into the keyframe under the cursor, and go back to the timeline'
    const useView = () => useExploredView()
    const leaveExploring = () => leaveExploration()
    // Esc leaves the mode, unless a dialog is open (Esc closes it first) or a field is being typed in
    const onExploringKeys = (e) => {
      if(e.key !== 'Escape' || !exploration.on) return
      const tag = e.target?.tagName
      if(tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return
      if(document.querySelector('.p-dialog-mask, .exp-modal')) return
      leaveExploration()
    }
    document.addEventListener('keydown', onExploringKeys)
    onBeforeUnmount(() => document.removeEventListener('keydown', onExploringKeys))

    ipcRenderer.on("shortcut", async (type) => {
      if(type === 'explore') {
        toggleExploration()
        return
      }
      if(exploration.on) return
      switch(type) {
        case 'reset': 
          resetTimeline()
          break;
        case 'pan': 
          panTimeline()
          break;
        case 'zoom': 
          zoomTimeline()
          break;
        case 'split-clip': 
          splitItem()
          break;
        case 'join-clips': 
          joinItems()
          break;
        case 'align-kfs-all': 
          sameClipReorientation(3)
          break;
        case 'align-kfs-all-last': 
          sameClipReorientation(4)
          break;
        case 'align-kfs-all-cursor': 
          sameClipReorientation(5)
          break;
        case 'move-left': 
          pushFrames(-1)
          break;
        case 'select-all-kfs': 
          selectAllKfs()
          break;
        case 'associate-trans-clip': 
          linkTransition()
          break;
        case 'move-right': 
          pushFrames(1)
          break;
        case 'first': 
          fastTimeline(-1)
          break;
        case 'previous': 
          stepTimeline(-1)
          break;
        case 'play': 
          playTimeline()
          break;
        case 'next': 
          stepTimeline(1)
          break;
        case 'last': 
          fastTimeline(1)
          break;
      }
    })

    // removes the wheel zoom listener (installed on mount)
    let uninstallTimelineZoom = null
    let uninstallTrajectoryTooltip = null

    onMounted(() => {

      // cleanup timeline canvas
      document.getElementById('tml-outline-container').innerHTML = ''
      document.getElementById('tml-outline-header').innerHTML = ''
      document.getElementById('tml').innerHTML = ''
      
      // if it's new project, update model with initial keyframes 
      if(isProject.value == 'false') {
        const initialKeyframes = getRowKeyframes(settingsRepr.first_name)
        cmodel.value.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...initialKeyframes)
      }

      // init timeline with options and models
      timeline.object.initialize(customOptions)
      // the bars and the keyframe colours (modules/timeline/timelineLook.js)
      installTimelineLook(timeline.object)
      // the clip under the resting cursor, which the right panel edits, worked out again on every redraw (cursorClip.js)
      installCursorItemRefresh(timeline.object)
      // transitions and fades get their own glyphs (modules/timeline/keyframeGlyphs.js)
      installKeyframeGlyphs(timeline.object, resolveKeyframeGlyph)
      // smooth Ctrl/Cmd + wheel (and pinch) zoom around the mouse, sideways swipe scrolls (modules/timeline/timelineZoom.js)
      uninstallTimelineZoom = installTimelineZoom(timeline.object, document.getElementById('tml'))
      // the frame range of a clip playing its trajectory, on hover (modules/timeline/trajectoryTooltip.js)
      // (and a click on a transition shows its notice again: modules/timeline/transitionNotice.js)
      uninstallTrajectoryTooltip = installTrajectoryTooltip(timeline.object, document.getElementById('tml'), { onTransitionClick: requestTransitionNotice })
      //console.log(cmodel.value)
      timeline.object.setModel(cmodel.value);

      // returns type of frame: keyframe (kf), frame (fr) or blank (bk)
      const moment = computed(() => checkTimer(timer.value))
      // returns type of frame for caption: keyframe (kf), frame (fr) or blank (bk)
      const momentC = computed(() => checkTimerC(timer.value))

      // TIMELINE EVENTS
      // on time change (wether via player or ticker)
      timeline.object.onTimeChanged((event) => onTimeChanged(event, timeline, moment, momentC, timer, currRepr));

      // custom when opening existing project????
      timeline.object.setTime(0)
      // select first kf according to model
      const firstKFSelected = getFirstKeyframe()
      setKeyframe(firstKFSelected)

      // if it's a project, set init orientation according to JSON input
      if(isProject.value == 'true') {
        // the drag limits saved with the project's timeline are rebuilt from the positions: an older version could have
        // saved wrong ones (structureStorage recalculateMaxMinKFGeneric)
        recalculateAllMaxMin()
        var init_orientation = timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes
                                    .filter(item => item.id === firstKFSelected)[0].orientation
        // initial camera pose of a reopened project, from the first keyframe
        applyOrientationToMolstar(init_orientation)
        //timeline.object.redraw()

        // dirty trick for "resetting" the timeline and avoid to load all the captions at the same time
        timeline.object.setTime(1)
        setTimeout(() => timeline.object.setTime(0), 1 )
      }

      // click on a frame of the timeline
      timeline.object.onSelected((obj) => onSelected(obj, timeline, moment, timer))

      timeline.object.onMouseDown((obj) => onMouseDown(obj, timeline, moment, timer))
      // a double click on a clip's or description's bar selects it whole, as Ctrl / Cmd + click (roadmap item 22)
      timeline.object.onDoubleClick((obj) => onDoubleClick(obj, timeline))

      timeline.object.onDrag((obj) => onDrag(obj, moment, momentC, timer, currKF, currRepr))
      timeline.object.onDragFinished(() => finishMultiDrag())

      // NOT WORKING (ALWAYS SELECTION BY DEFAULT)
      timeline.object.setInteractionMode(null);

      // init timeline vars
      init_zoom = timeline.object.getZoom()

      // create rows (outline block)
      const options = timeline.object.getOptions();
      // CHANGE TIMELINE OPTIONS
      /*setTimeout(() => {
        console.log(options)
        options.fillColor = '#ff0000'
        timeline.object.setOptions(options)
      }, 3000)*/
      const outlineContainer = document.getElementById('tml-outline-container');
      const headerElement = document.getElementById('tml-outline-header');
      createRows(options, outlineContainer, headerElement, cmodel)

      setFlagStatus('timelineLoaded', true)

    });

    /*onUnmounted(() => {
      console.log('unmounting??')
    })*/

    // remove representation (here??)
    const deleteClip = () => {
      //console.log(`removing representation ${remClip.value.name}`)
      // several whole items selected: transitions first (so removing their clips afterwards does not
      // leave them orphaned and warn about it), then clips, then captions, as ONE history entry
      if(remClip.value.items && remClip.value.items.length > 1) {
        const items = remClip.value.items
        for(const item of items.filter(i => i.kind === 'transition')) removeTransition(item.name, { skipHistory: true })
        for(const item of items.filter(i => i.kind === 'clip')) removeClip(item.name, { skipHistory: true })
        for(const item of items.filter(i => i.kind === 'caption')) removeCaption(item.name, { skipHistory: true })
        setProperty('multipleKFs', [])
        setProperty('multipleKFsPush', [])
        setProperty('multipleKFsPushC', [])
        setProperty('removeClip', { status: false, name: null })
        timeline.object.redraw()
        setSaved(false)
        pushToHistory('timeline', { item_type: 'selection', action: 'remove', item_name: items.map(i => i.name).join(',') })
        return
      }
      if(remClip.value.kind === 'clip') removeClip(remClip.value.name)
      else if (remClip.value.kind === 'transition') removeTransition(remClip.value.name)
      else if (remClip.value.kind === 'caption') removeCaption(remClip.value.name)
    }

    // TIMELINE MENU
    // reset timeline
    const resetTimeline = () => {
      timer.value = 0
      if(playing.value) {
        playing.value = false
        clearInterval(interval)
        playerStatus.playing = false
      }
      panning.value = false
      picking.value = false
      zooming.value = false
      //timeline.object.setScrollLeft(0)
      timeline.object.scrollLeft = 0
      timeline.object.setTime(timer.value)
      timeline.object.setZoom(init_zoom)
      timeline.object.setInteractionMode(null)
      // recalculates max and min for all kf's
      recalculateAllMaxMin()

    }

    // drag and drop timeline
    const panTimeline = () => {
      if (timeline.object) {
        // NULL NOT WORKING (ALWAYS SELECTION BY DEFAULT)
        // TODO: CHANGE WHEN ANIMATION TIMELINE 2.3.0
        //const int_mode = panning.value ? null : 'nonInteractivePan'
        const int_mode = panning.value ? null : 'pan'
        panning.value = !panning.value
        timeline.object.setInteractionMode(int_mode);
      }
    }

    const zoomTimeline = () => {
      if (timeline.object) {
        const int_mode = zooming.value ? null : 'zoom'
        zooming.value = !zooming.value
        timeline.object.setInteractionMode(int_mode);
      }
    }

    // TODO: ENABLE WHEN ANIMATION TIMELINE 2.3.0
    const selectKeyframes = () => {
      if (timeline.object) {
        const int_mode = picking.value ? null : 'pan'
        picking.value = !picking.value
        timeline.object.setInteractionMode(int_mode);
      }
    }

    // play timeline
    let interval
    // playback stopped from elsewhere (undo / redo, useTimeline.js stopTimelinePlayback; the last keyframe reached):
    // the interval is cleared at once, not on its next tick, which would still move the cursor one step
    watch(() => playerStatus.playing, (isPlaying) => {
      if(!isPlaying && playing.value) {
        playing.value = false
        clearInterval(interval)
      }
    }, { flush: 'sync' })
    const toolbarTimer = computed(() => convertMsToMinutesSecondsMs(timer.value))
    const playTimeline = () => {
      if (timeline.object) {
        if(!playing.value) {
          playing.value = true
          playerStatus.playing = true
          interval = setInterval(function () {
              // the item at the cursor still being drawn (only those near the cursor are on the stage,
              // structure/stageWindow.js): the playback waits for it, as a video buffering
              if(stageWindowStatus.waiting) {
                // nothing drawing it (it should not happen): asked for again
                if(stageWindowIdle()) followCursor(timer.value)
                return
              }
              // *******************
              //timer.value += settingsTml.step
              // *******************
              timer.value += snapStep.value
              timeline.object.setTime(timer.value)
              // check if cursor reaches timeline bounds
              moveTimelineIntoTheBounds(timeline)

              // if last frame, stop
              if(!playerStatus.playing) {
                playing.value = false
                clearInterval(interval)

              }

              //toolbarTimer.value = convertMsToMinutesSecondsMs(timer)

              /*var currentTime = timeline.object.getTime()
              row1_kfs.filter(item => {
                  if(item.val === currentTime) {
                      console.log(`Frame ${item.id} entered on time ${item.val}, launching action!`)
                  }
              })*/

          //}, settingsTml.step)
          // *******************
          }, snapStep.value)
          // *******************
        } else {
          playing.value = false
          clearInterval(interval)
          playerStatus.playing = false
        }
      }
    }

    let intervalStepTimeline
    const initStepTimeline = (direction) => {
      intervalStepTimeline = setInterval(() => {
        stepTimeline(direction)
      }, 100
      )
    }

    const endStepTimeline = () => {
      clearInterval(intervalStepTimeline)
    }

    // move one step 
    const stepTimeline = (dir) => {
      if (timeline.object && timer.value >= 0) {
        if(playing.value) {
          playing.value = false
          clearInterval(interval)
          playerStatus.playing = false
        }
        // *******************
        //timer.value += settingsTml.step*dir
        timer.value += snapStep.value*dir
        // *******************
        timeline.object.setTime(timer.value)
        // correct if timer < 0
        timer.value = (timer.value < 0) ? 0 : timer.value
        // check if cursor reaches timeline bounds
        moveTimelineIntoTheBounds(timeline)
      }
    }

    // go to first / last frame of the whole timeline
    const fastTimeline = (dir) => {
      if(playing.value) {
        playing.value = false
        clearInterval(interval)
        playerStatus.playing = false
      }
      if(dir  === -1) {
        // back to initial position and reset timer to 0
        //timeline.object.setScrollLeft(0)
        timeline.object.scrollLeft = 0
        timer.value = 0
        timeline.object.setTime(timer.value)
      } else {
        // get last keyframe
        var lastkf = getLastKeyframe()
        //timeline.object.setScrollLeft(lastkf)
        timeline.object.scrollLeft = lastkf
        timer.value = lastkf
        timeline.object.setTime(timer.value)
      }
    }

    /*const changeFrameRate = () => {
      // set new frame rate
      setProperty('timelineStep', frameRate.value.value)
      // get total representations
      // TODO: COMPUTE THIS VALUE?????
      const arr_reprs = storedRepresentations.map(item => item.id)
      // for each representation, recalculate mappedFrames
      arr_reprs.forEach(repr => {
        var kfs = storedRepresentations.filter(item => item.id === repr)[0].keyframes
        mapFrames([ { [kfs[0].val]: kfs[0].id }, { [kfs[1].val]: kfs[1].id }], repr)

        // TODO CAPTIONS
      });
      console.log(customOptions.snapStep)
      // modify and set timeline options with new snapStep
      customOptions.snapStep = frameRate.value.value
      timeline.object.setOptions(customOptions)
      console.log(customOptions.snapStep)
      // set time to 0 in order to avoid problems with the new step 
      //timeline.object.setTime(0)
      timeline.object.redraw()
      // NOW I MUST RECALCULATE THE DIFFERENCE BETWEEN REPRESENTATIONS WITH THE NEW STEP!!!!!!

      // RECALCULATE recalculateMaxMinKF??? I HAVE TO MOVE THE KF's TO THE CLOSER ONE ACCORDING TO NEW snapStep
      // SOMETHING SIMILAR TO editMapKeyframes BUT MODIFYING THE timelineModel AS WELL
    }*/

    const sameClipReorientation = (type) => {
      //reorientClip(currRepr.value, type)
      reorientFrames(type)
    }

    let intervalPushFrames
    const initPushFrames = (direction) => {
      intervalPushFrames = setInterval(() => {
        pushFrames(direction)
      }, 100
      )
    }

    const endPushFrames = () => {
      clearInterval(intervalPushFrames)
    }

    let timeOutDrag
    // one keyframe alone moves too (useTimeline.js moveFrames: the cursor goes along with it)
    const pushFrames = (direction) => {
      if(multKfsPush.value.length >= 1) moveFrames(direction, 'kfs')
      if(multKfsPushC.value.length >= 1) moveFrames(direction, 'captions')

      // set saved to false & update history
      clearTimeout(timeOutDrag)
      timeOutDrag = setTimeout(() => {
          setSaved(false)
          pushToHistory('timeline', { item_type: 'group', action: 'drag' })
      }, globals.timeOutHistory)
    }

    // "Move to Left/Right" (Cmd+Shift+Left/Right on macOS). As menu accelerators these did
    // nothing on macOS (suspected cause: the web contents treat Cmd+arrow as a text-editing
    // command before the menu sees it; the Align items already avoid it with an extra Alt), so
    // on macOS the menu items are display-only (`registerAccelerator: false`,
    // main-process/menu.js) and the keys are handled here. Windows/Linux (Ctrl) keep using the
    // menu accelerator.
    const onMoveKeys = (e) => {
      if(exploration.on) return
      if(!e.metaKey || !e.shiftKey || e.altKey || e.ctrlKey) return
      if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const tag = e.target?.tagName
      if(tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return
      e.preventDefault()
      pushFrames(e.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', onMoveKeys)
    onBeforeUnmount(() => document.removeEventListener('keydown', onMoveKeys))

    // Closing the project (Cmd+W) while the timeline plays: the playback interval outlived this component and kept
    // calling setTime on the shared `timeline.object` -- first the cleared one ("Component should be initialized
    // first" / "Context is not initialized" in a loop), then the NEXT project's, whose cursor it dragged along (empty
    // stage until the timeline was reset). Stop every interval and the shared playing state when the timeline goes.
    onBeforeUnmount(() => {
      if(uninstallTimelineZoom) uninstallTimelineZoom()
      if(uninstallTrajectoryTooltip) uninstallTrajectoryTooltip()
      resetCursorRest()
      resetExploration()
      clearInterval(interval)
      clearInterval(intervalStepTimeline)
      clearInterval(intervalPushFrames)
      playing.value = false
      playerStatus.playing = false
    })

    const modelFitFrames = computed({
      get: () => fitFrames.value,
      set: val => {
        setProperty('fitFrames', val)
      }
    })

    const selectAllKfs = () => {
      console.log("select all keyframes")
      const allKfs = getAlignableKeyframes(getAllKeyframes(true))
      setProperty('multipleKFs', allKfs)
      setProperty('selectedKeyframe', null)
      setProperty('currentKeyframe', null)
      timeline.object.selectAllKeyframes()
      // every clip is selected, so "remove" must end up disabled (the timeline always keeps one clip)
      updateRemoveFromSelection(timeline.object.getSelectedKeyframes().map(item => item.id))
    } 

    const linkTransition = () => {

      if(multKfsPush.value.length === 2) associateClipTrans(multKfsPush.value[0], multKfsPush.value[1])

    }

    return {
      exploring, kfAtCursor, useViewTip, useView, leaveExploring,
      ...toRefs(tooltips),
      currTrjFrame, totalTrjFrames, trjRange, currTimelineClip, trjIsActive, clipFrames, transFrames,
      deleteClip, splitItem, splitEnabled, joinItems, joinEnabled, remClip, multKfs, multKfsPush, multKfsPushC,
      resetTimeline,
      panTimeline, panning, zoomTimeline, zooming,
      selectKeyframes, picking,
      playTimeline, playing, toolbarTimer,
      stepTimeline, initStepTimeline, endStepTimeline,
      fastTimeline,
      sameClipReorientation, initPushFrames, endPushFrames, pushFrames, selectAllKfs, linkTransition,
      //changeFrameRate, frameRate, frameOptions,
      modelFitFrames
    }

  }
}
</script>

<style>
  #timeline {
    /*position:absolute; 
    left:0; 
    top:80%; 
    width:100%;
    height: 20%;
    min-height: 350px;*/
    position: absolute;
    width:100%;
    height: 100%;
    background:var(--black-background); 
    z-index:1;
  }

  #tml {
    box-sizing: border-box;
    flex-grow: 8;
    width: 100%;
    height: 100%;
    overflow-x: scroll!important;
    overflow-y: hidden!important;
  }

  #tml > div { overflow-y: hidden!important; }

  #tml-content { display: flex; height: 100%; }

  /* exploration mode: a veil over the whole timeline (toolbar included), the card at its top. Not centred: #timeline is
     as tall as the window (absolute, height 100%, and #split-tml is not positioned) and only its top part is shown,
     so a centred card fell below the window. */
  .tml-exploring {
    position: absolute; inset: 0; z-index: 40;
    display: flex; align-items: flex-start; justify-content: center; padding-top: 6px;
    background: rgba(0, 0, 0, .5);
    backdrop-filter: grayscale(1);
    -webkit-backdrop-filter: grayscale(1);
  }
  /* the exploring colour (also the Explore tool and the stage's frame, MolstarViewport.vue): the notices' info accent */
  .tml-exploring-card {
    display: flex; align-items: center; gap: .9rem;
    max-width: min(820px, calc(100% - 32px));
    padding: .75rem 1rem;
    background: var(--notice-info); border-radius: 6px; box-shadow: 0 4px 18px rgba(0, 0, 0, .45);
    color: var(--notice-panel); font-size: 13px; line-height: 1.4; user-select: none;
  }
  .tml-exploring-icon { font-size: 20px; flex: none; }
  .tml-exploring-text { flex: 1; min-width: 0; }
  .tml-exploring-title { font-weight: 700; margin-right: .3rem; }
  .tml-exploring .p-button.tml-exploring-btn { flex: none; white-space: nowrap; background: var(--notice-panel); border-color: var(--notice-panel); color: var(--notice-text); }
  .tml-exploring .p-button.tml-exploring-btn:enabled:hover { background: var(--notice-panel); border-color: var(--notice-text); color: var(--notice-text); }
  .tml-exploring .p-button.tml-exploring-btn-outline { background: transparent; border-color: var(--notice-panel); color: var(--notice-panel); }
  .tml-exploring .p-button.tml-exploring-btn-outline:enabled:hover { background: rgba(0, 0, 0, .08); border-color: var(--notice-panel); color: var(--notice-panel); }
  .tml-exploring .p-button.tml-exploring-btn.p-disabled { opacity: .5; }

  .tml-toolbar {
    /*padding-left: 20px;*/
    max-height: 36px;
    height: 36px;
    position: relative;
    overflow: hidden;
    display: flex;
    background-color: var(--tml-toolbar);
  }

  #timer { width:13%; min-width: 150px; color:var(--light-text); font-family: 'Roboto Mono'; font-size:20px; padding-top: .25rem; margin-right: .5rem; user-select: none; }

  .toolbar-button { color:var(--toolbar-btn)!important; }
  .toolbar-button:hover { color:var(--light-text)!important; background: transparent!important; }
  .toolbar-button.p-disabled { color:var(--toolbar-btn-disabled)!important; }
  #btn-remove.toolbar-button:hover { color:#b90404!important; }
  .zoom-selected { color:#999!important; }

  .toolbar-separator { background:#aaa!important; width:1px; height: 60%; margin:.5rem; }

  .tml-outline-header { height: 30px; }
  .tml-outline-scroll-container { overflow: hidden; }

  .tml-outline-items { border-top: 1px solid var(--common-grey); }

  .tml-outline-node {
    padding-left: 20px;
    font-size: 16px !important;
    /*display: flex;*/
    padding-top:.6rem;
    text-align: left;
    width: 100%;
    color: var(--light-text);
    user-select: none;
    height: 30px;
    border-bottom: 1px solid var(--common-grey);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tml-outline {
    /*width: 250px;*/
    width:15%;
    min-width: 150px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    height: 100%;
    align-items: stretch;
    align-content: stretch;
  }

  /*#fit-traj {
    user-select: none; 
    position: absolute;
    right: 0;
    top: 0;
    width: 160px;
    padding: 3px .5rem 4px 0;
    display: flex;
    justify-content: space-between;
    background: linear-gradient(90deg, rgba(55,56,55,1) 0%, rgba(152,152,152) 100%);
  }

  #fit-traj label {
    margin-top:.45rem;
  }*/

  .numfr {
    user-select: none; 
    position: absolute;
    right: 0.5rem;
    margin-top:.65rem;
    font-weight: 600;
  }

  .numfr span {
    color:var(--light-grey)!important;
    font-size: 13px;
    margin-left: .5rem;
  }

  .numfr-disabled {
    color:var(--frames-disabled)!important;
  }

  /*#fit-traj .p-inputswitch.p-component { right:1rem; }
  #fit-traj .p-inputswitch .p-inputswitch-slider:before { background:#ced4da; border: 3px solid var(--light-text);width:1rem; height:1rem; margin-top:-.7rem; }
  #fit-traj .p-inputswitch.p-inputswitch-checked .p-inputswitch-slider { background:var(--light-text)!important;}
  #fit-traj .p-inputswitch.p-inputswitch-checked .p-inputswitch-slider:before { background:#6b9080; border-color:#6b9080; }*/


  #frame-btn {
    position: absolute;
    right: .5rem;
    top:.4rem
  }

  #frame-btn .p-selectbutton .p-button.p-highlight {
    background: #a6c9ba;
    border-color: #a6c9ba;
    color: var(--light-text);
  }

  #frame-btn .p-selectbutton .p-button {
    font-size: 11px;
    padding: .2rem .5rem;
  }

</style>