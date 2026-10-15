<template>
  <div id="timeline">
    <!-- KEEP IN SYNC: the start screen draws a still copy of this timeline (toolbar, outline column, canvas) (src/components/common/EditorBackdrop.vue). When adding, removing or reordering a toolbar button, or changing sizes or colours, update it there as well. -->
    <div class="tml-toolbar">

      <div id="timer">{{ toolbarTimer }}</div>

      <ButtonNew />
      <Button icon="fa-solid fa-trash-can" :disabled="!remClip.status || !remEnabled" class="p-button-rounded p-button-text toolbar-button" id="btn-remove" v-tooltip.top="remove" v-on:dblclick="deleteClip" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-rotate-right" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="reset" @click="resetTimeline" />
      <Button :icon="panning ? 'fa-solid fa-hand-back-fist' : 'fa-solid fa-hand'" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="panning ? pan[1]: pan[0]" @click="panTimeline" />
      <Button :icon="'fa-solid fa-magnifying-glass'" :class="`p-button-rounded p-button-text toolbar-button ${zooming ? 'zoom-selected' : ''}`" v-tooltip.top="zooming ? zoom[1]: zoom[0]" @click="zoomTimeline" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-copy fa-rotate-by" :disabled="multKfs.length < 2" style="--fa-rotate-angle: -135deg;" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="orient[0]" @click="sameClipReorientation(1)" />
      <Button icon="fa-solid fa-copy fa-rotate-by" :disabled="multKfs.length < 2" style="--fa-rotate-angle: 45deg;" class="p-button-rounded p-button-text toolbar-button" v-tooltip.top="orient[1]" @click="sameClipReorientation(2)" />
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

      <div v-if="isTraj == 'true' && modelFitFrames && trjIsActive" class="numfr">{{ currTrjFrame }} / {{ totalTrjFrames }} <span>[ {{ trjRange[0] }} - {{ trjRange[1]}} ]</span></div>

      <div v-if="isTraj == 'true' && modelFitFrames && !trjIsActive" class="numfr numfr-disabled">{{ currTrjFrame }} / {{ totalTrjFrames }} </div>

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
  </div>
</template>

<script>
import { ref, computed, onMounted, onBeforeUnmount, reactive, toRefs } from 'vue'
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
import useRecorder, { recordingMarks } from '@/modules/videos/useRecorder'
import installKeyframeGlyphs from '@/modules/timeline/keyframeGlyphs'
export default {
  components: { ButtonNew },
  props: ["isProject", "isTraj"],
  setup(props) {

    const ipcRenderer = window.ipcRenderer

    const { convertMsToMinutesSecondsMs } = commonUtils()
    const { /*storedRepresentations,*/ getAllKeyframes, getAlignableKeyframes, getRowKeyframes, getLastKeyframe, getKeyframeInfo, getAllRepresentations, /*mapFrames,*/ checkTimer, checkTimerC, getTrajectoryStatus, getTrajectorySettingsPropFit } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { timeline, timelineModel, setKeyframe, getKeyframe, getFirstKeyframe, getProperty, setProperty, setSaved, getControlFrames } = structureSettings()
    const { /*removeRepresentation,*/ playerStatus, /*setFrameActions,*/ startsWithFadeIn, onTimeChanged, onSelected, onMouseDown, onDrag, finishMultiDrag, createRows, moveTimelineIntoTheBounds, moveFrames, recalculateAllMaxMin, applyOrientationToMolstar, waitForMolstarRender, setMolstarAxesVisible, updateRemoveFromSelection/*, moveFramesC*/ } = useTimeline()
    const { setFlagStatus } = useFlags()
    const { currentRepresentationName, removeClip, reorientFrames, associateClipTrans /*reorientClip, getRepresentationByName, setCurrentRepresentation*/ } = useRepresentations()
    const { removeTransition } = useTransitions()
    const { removeCaption } = useCaptions()
    //const { setComponentVisibility } = useComponents()
    const { saveRawFrame } = useRecorder()

    const tooltips = reactive({
      remove: 'Click twice to remove selected clip or transition',
      reset: `Reset timeline`,
      pan: [`Enable pan mode`, `Disable pan mode`],
      zoom: [`Enable zoom`, `Disable zoom`],
      orient: [`Align last keyframe of the selection with the first one`, `Align first keyframe of the selection with the last one`],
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
    const remEnabled = computed(() => getProperty('removeClipEnabled'))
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
        return 0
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

    const isProject = ref(props.isProject)

    const settingsTml = globals.timeline
    const settingsRepr = globals.representations

    //const frameOptions = globals.frameOptions

    let player_auto = ref(false)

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
      if(entry.init === null && info.position === 'start') return 'fade-in'
      if(entry.end === null && info.position === 'end') return 'fade-out'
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

    ipcRenderer.on("shortcut", async (type) => {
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
        case 'align-kfs-left': 
          sameClipReorientation(1)
          break;
        case 'align-kfs-right': 
          sameClipReorientation(2)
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
      // transitions and fades get their own glyphs (modules/timeline/keyframeGlyphs.js)
      installKeyframeGlyphs(timeline.object, resolveKeyframeGlyph)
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
    const toolbarTimer = computed(() => convertMsToMinutesSecondsMs(timer.value))
    const playTimeline = () => {
      if (timeline.object) {
        if(!playing.value) {
          playing.value = true
          playerStatus.playing = true
          interval = setInterval(function () {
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

                if(player_auto.value) {
                  console.log(`I'm recording!!!!`)
                }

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
    const pushFrames = (direction) => {
      if(multKfsPush.value.length >= 2) moveFrames(direction, 'kfs')
      if(multKfsPushC.value.length >= 2) moveFrames(direction, 'captions')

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
      clearInterval(interval)
      clearInterval(interval_auto)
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

    // Before a preview/GIF recording starts: go to the first frame, let it render and settle, and tell the
    // main process, which only then starts the recorder (background.js, 'start-record-low'). Otherwise the
    // first frame captured is whatever was on screen before the playback began.
    //
    // Recording quality (measured on v4/v5/v20-v22.mp4 against the old video.mp4): the static parts of the
    // capture (all text, the structure while nothing moves) keep whatever sharpness the encoder had in its
    // first frames. The very first frame it produces is coarse, and it only gets sharp if the picture then stays
    // still for a while; when the playback starts right after the recorder (as it did, and as it does when the
    // window has less to draw) the whole video stays blurry. So the recorder always gets a still lead-in: it starts
    // on the first detailed frame, 500 ms later the playhead is put at the real first frame ('rewind-play-timeline',
    // 450 ms still again) and only then does the playback start; the lead-in is cut off the output
    // (videos/useRecorder.js, recordingMarks). The first detailed frame is time 0, or, when the movie opens on a
    // fade in (a blank first frame, also a coarse key frame), the end of the fade in.
    ipcRenderer.on("prepare-play-timeline", async () => {
      recordingMarks.preroll = true
      recordingMarks.start = 0
      recordingMarks.jumped = 0
      timer.value = 0
      if(startsWithFadeIn()) {
        const fadeInKfs = getRowKeyframes(checkTimer(0).representation)
        forceSetTime(fadeInKfs[1].val)
      } else {
        forceSetTime(0)
      }
      await waitForMolstarRender()
      await new Promise(resolve => setTimeout(resolve, 300))
      ipcRenderer.send('timeline-ready', { preroll: true })
    })

    // second half of the pre-roll: back to the first (blank) frame, and let it sit on screen for a while so the
    // recording has it before the playback starts
    ipcRenderer.on("rewind-play-timeline", async () => {
      timer.value = 0
      forceSetTime(0)
      await waitForMolstarRender()
      recordingMarks.jumped = performance.now()
      await new Promise(resolve => setTimeout(resolve, 450))
      ipcRenderer.send('timeline-rewound')
    })

    let interval_auto
    ipcRenderer.on("start-play-timeline", async () => {
      // go to begginning of timeline -- reset timer too (the interval below
      // increments from it) so a stale value left over from earlier scrubbing
      // can't make the first tick jump away from the real start
      timer.value = 0
      forceSetTime(0)
      player_auto.value = true
      playing.value = true
      playerStatus.playing = true
      // start interval
      interval_auto = setInterval(function () {
          // clamp to the last keyframe instead of letting it overshoot: past that point
          // there's no mapped frame/keyframe for this exact time, so the stage would
          // keep showing whatever the previous tick left on screen (e.g. a fade-out
          // frozen mid-fade) right up until the recording actually stops
          timer.value = Math.min(timer.value + snapStep.value, getLastKeyframe())
          forceSetTime(timer.value)
          // check if cursor reaches timeline bounds
          moveTimelineIntoTheBounds(timeline)

          // if last frame, stop
          if(!playerStatus.playing) {

            playing.value = false
            clearInterval(interval_auto)

            // hold the final (fully rendered) frame on screen for a few extra
            // real-time frame-periods before actually stopping the recorder.
            // The output video's frame count comes from dividing its total real
            // duration by the frame period, so if the recorder stops the instant
            // this last tick is drawn, that division can land one frame short of
            // ever including this final state (e.g. a fade-out never reaching
            // full transparency) -- this margin guarantees it's actually captured.
            setTimeout(() => {
              console.log("stop recording video autom timeline!!");
              ipcRenderer.send("stop-record-low-timeline");
            }, Math.max(snapStep.value * 10, 500))

          }

      }, snapStep.value)
    })

    ipcRenderer.on("stop-play-timeline", async () => {

      clearInterval(interval_auto)
      playing.value = false
      
    })

    ipcRenderer.on("record-hd", async (w, h, frame) => {

      // frame 0 is requested right as the main window is triggered into fullscreen
      // (the same "start HD export" action calls parent.setFullScreen(true)) -- that
      // OS-level window animation takes real time, and if the canvas/viewport is
      // still resizing when this first frame is captured, the wait below can catch
      // an intermediate render rather than the final, settled one. Give it a moment
      // to finish before doing anything else.
      if(frame === 0) {
        await new Promise(resolve => setTimeout(resolve, 500))
        // Molstar's own camera-orientation axes widget would otherwise show
        // up in every captured HD frame -- turned off for the duration of the
        // export, restored once it's done (MolstarViewport.vue's own
        // "stop-record-hd" handler).
        await setMolstarAxesVisible(false)
      }

      forceSetTime(frame * globals.timeline.step)

      // wait for the active backend to actually render the new orientation
      // before capturing -- label (annotation) positions are only
      // recalculated on the backend's own render pass, deferred (NGL:
      // requestAnimationFrame; Molstar: its own animation loop) and so never
      // done yet at this point. Skipping this wait is the cause of the
      // "jumping labels" bug in HD video export.
      await waitForMolstarRender()

      await saveRawFrame(w, h, frame)

    })

    ipcRenderer.on("reset-timeline", () => {

      timeline.object.setTime(0)

      console.log("finished, coming back to first frame")
      
    })

    return {
      ...toRefs(tooltips),
      currTrjFrame, totalTrjFrames, trjRange, currTimelineClip, trjIsActive,
      deleteClip, remClip, remEnabled, multKfs, multKfsPush, multKfsPushC,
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

  .tml-toolbar {
    /*padding-left: 20px;*/
    max-height: 36px;
    height: 36px;
    position: relative;
    overflow: hidden;
    display: flex;
    height: 36px;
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