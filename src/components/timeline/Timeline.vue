<template>
  <div id="timeline">
    <div class="tml-toolbar">

      <div id="timer">{{ toolbarTimer }}</div>

      <ButtonNew />
      <Button icon="fa-solid fa-trash-can" :disabled="!remClip.status || !remEnabled" class="p-button-rounded p-button-text toolbar-button" id="btn-remove" v-on:dblclick="deleteClip" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-rotate-right" class="p-button-rounded p-button-text toolbar-button" @click="resetTimeline" />
      <Button :icon="panning ? 'fa-solid fa-hand-back-fist' : 'fa-solid fa-hand'" class="p-button-rounded p-button-text toolbar-button" @click="panTimeline" />
      <Button icon="fa-solid fa-mars-stroke-right" class="p-button-rounded p-button-text toolbar-button" @click="kfsReorientation(1)" />
      <Button icon="fa-solid fa-mars-stroke-right fa-flip-horizontal" class="p-button-rounded p-button-text toolbar-button" @click="kfsReorientation(2)" />
      <!--<Button icon="fa-brands fa-ethereum fa-rotate-270" class="p-button-rounded p-button-text toolbar-button" />
      <Button icon="fa-brands fa-ethereum fa-rotate-90" class="p-button-rounded p-button-text toolbar-button" />-->

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-backward-fast" class="p-button-rounded p-button-text toolbar-button" @click="fastTimeline(-1)" />
      <Button icon="fa-solid fa-backward-step" class="p-button-rounded p-button-text toolbar-button" @click="stepTimeline(-1)" />
      <Button :icon="playing ? 'fa-solid fa-pause' : 'fa-solid fa-play'" class="p-button-rounded p-button-text toolbar-button" @click="playTimeline" />
      <Button icon="fa-solid fa-forward-step" class="p-button-rounded p-button-text toolbar-button" @click="stepTimeline(1)" />
      <Button icon="fa-solid fa-forward-fast" class="p-button-rounded p-button-text toolbar-button" @click="fastTimeline(1)" />

      <div id="frame-btn">
        <SelectButton v-model="frameRate" :options="frameOptions"  optionLabel="name" @change="changeFrameRate" />
      </div>

    </div>
    <div id="tml-content">
        <div class="tml-outline">
          <div class="tml-outline-header" id="tml-outline-header"></div>
          <div class="tml-outline-scroll-container" id="tml-outline-scroll-container" onwheel="outlineMouseWheel(arguments[0])">
            <div class="tml-outline-items" id="tml-outline-container"></div>
          </div>
        </div>
        <div id="tml" ></div>
      </div>
  </div>
</template>

<script>
import { ref, computed, onMounted, reactive } from 'vue'
import globals from '@/globals'
//import { Timeline } from 'animation-timeline-js'
import commonUtils from '@/modules/utils/common'
import useTimeline from '@/modules/timeline/useTimeline'
import useStage from '@/modules/ngl/useStage'
import useFlags from '@/modules/common/useFlags'
//import mouseControls from '@/modules/ngl/mouseControls'
//import animationControls from '@/modules/ngl/animationControls'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useTransitions from '@/modules/representations/useTransitions'
import ButtonNew from '@/components/timeline/ButtonNew'
//import useComponents from '@/modules/ngl/useComponents'
export default {
  components: { ButtonNew },
  setup() {

    const { ipcRenderer } = window.require("electron");

    const { convertMsToMinutesSecondsMs } = commonUtils()
    const { storedRepresentations, getRowKeyframes, getLastKeyframe, mapFrames/*getKeyframeOrientation, getFrameOrientation, setKeyframeValue*/, getStoredRepresentationsList } = structureStorage()
    const { timeline, timelineModel, setKeyframe, getKeyframe, getFirstKeyframe, getProperty, setProperty } = structureSettings()
    const { /*removeRepresentation,*/ playerStatus, checkTimer, /*setFrameActions,*/ onTimeChanged, onSelected, onMouseDown, onDrag, createRows, moveTimelineIntoTheBounds } = useTimeline()
    //const { enableControls, disableControls } = mouseControls()
    //const { setStageOrientation } = animationControls()
    const { getStage } = useStage()
    const { setFlagStatus } = useFlags()
    const { currentRepresentationName, removeClip/*, getRepresentationByName, setCurrentRepresentation*/ } = useRepresentations()
    const { removeTransition } = useTransitions()
    //const { setComponentVisibility } = useComponents()

    const stage = getStage()

    const currRepr = computed(() => currentRepresentationName.value)
    const currKF = computed(() => getKeyframe())
    //const remClip = computed(() => removeRepresentation)
    const remClip = computed(() => getProperty('removeClip'))
    const remEnabled = computed(() => getProperty('removeClipEnabled'))

    const settingsTml = globals.timeline
    const settingsRepr = globals.representations

    const frameOptions = globals.frameOptions

    let player_auto = ref(false)

    let timer = ref(0)
    let playing = ref(false)
    let panning = ref(false)
    let frameRate = ref(globals.frameOptions.filter(item => item.value === getProperty('timelineStep'))[0])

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

    //let timeline
    //const timeline = timeline
    let init_zoom

    onMounted(() => {

      // update model with initial keyframes
      const initialKeyframes = getRowKeyframes(settingsRepr.first_name)
      cmodel.value.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...initialKeyframes)

      //console.log(model.value)

      // init timeline with options and models
      timeline.initialize(customOptions)
      timeline.setModel(cmodel.value);

      // returns type of frame: keyframe (kf), frame (fr) or blank (bk)
      const moment = computed(() => checkTimer(timer.value))
      
      // CONTROLS DISABLED BY DEFAULT??? ONLY IF SAVE PROJECT SAVES CURRENT TIMELINE POSITION AS WELL
      // disableControls(stage)

      // MIRAR COM ESBRINAR D'ENTRADA SI SOC EN UN KF I MOSTRAR-NE L'ORIENTACIÓ INICIAL?????
      // console.log()

      // TIMELINE EVENTS
      // on time change (wether via player or ticker)
      /*timeline.onTimeChanged((event) => {
        disableControls(stage)
        setKeyframe(null)
        timeline.deselectAll()
        //console.log(event.val + 'ms source:' + event.source);
        timer.value = event.val
        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
        setFrameActions(moment.value, stage, timer.value, currRepr.value)
      });*/
      timeline.onTimeChanged((event) => onTimeChanged(event, timeline, stage, moment, timer, currRepr));

      // custom when opening existing project????
      timeline.setTime(0)
      // select first kf according to model
      const firstKFSelected = getFirstKeyframe()
      setKeyframe(firstKFSelected)

      // click on a frame of the timeline
      /*timeline.onSelected((obj) => { 
        if(obj.selected.length === 0) {
          console.log('No keyframe selected!')
        } else if (obj.selected.length === 1) {
          console.log(`Selecting ${obj.selected[0].id}`)
          timer.value = obj.selected[0].val
          // this function is called more than once ???? O_o'
          timeline.setTime(timer.value)
          enableControls(stage)
          // AIXÒ DEIXA DE FUNCIONAR EN ALGUN MOMENT!!!!!!!
          setKeyframe(moment.value.frame)
          //console.log(timeline.getSelectedKeyframes())
          // change current representation
          var rep = getRepresentationByName(moment.value.representation)
          setCurrentRepresentation(rep, moment.value.representation)
          // if KF selected, proceed to activate "saving structure status"
        } else {
          console.log('Selecting more than one KF!!!')
        }
      });*/
      timeline.onSelected((obj) => onSelected(obj, timeline, stage, moment, timer))

      timeline.onMouseDown((obj) => onMouseDown(obj, timeline, stage, moment, timer))

      /*timeline.onDrag(function (obj) {
        if(!obj.target.group) {
          console.log(`dragging keyframe ${currKF.value}`)
          // change current keyframe 
          setKeyframeValue(currKF.value, obj.val)
          // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
          setFrameActions(moment.value, stage, timer.value, currRepr.value)
        } else {
          console.log(`dragging group ${obj.target.group.group}`)
          // change both keyframes
          setKeyframeValue(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
          setKeyframeValue(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
          // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
          setFrameActions(moment.value, stage, timer.value, currRepr.value)
        }
      });*/
      timeline.onDrag((obj) => onDrag(obj, stage, moment, timer, currKF, currRepr))

      // NOT WORKING (ALWAYS SELECTION BY DEFAULT)
      timeline.setInteractionMode(null);

      // init timeline vars
      init_zoom = timeline.getZoom()

      // create rows (outline block)
      /*const options = timeline.getOptions();
      var outlineContainer = document.getElementById('tml-outline-container');
      var headerElement = document.getElementById('tml-outline-header');
      headerElement.style.maxHeight = headerElement.style.minHeight = options.headerHeight + 'px';
      cmodel.value.rows.forEach(function (row, index) {
        var div = document.createElement('div');
        div.classList.add('tml-outline-node');
        div.style.maxHeight = div.style.minHeight = (row.height || options.rowsStyle.height) + 'px';
        div.style.marginBottom = options.rowsStyle.marginBottom + 'px';
        div.innerText = row.id ;
        outlineContainer.appendChild(div);
      });*/
      const options = timeline.getOptions();
      const outlineContainer = document.getElementById('tml-outline-container');
      const headerElement = document.getElementById('tml-outline-header');
      createRows(options, outlineContainer, headerElement, cmodel)

      setFlagStatus('timelineLoaded', true)

    });

    // remove representation (here??)
    const deleteClip = () => {
      //console.log(`removing representation ${remClip.value.name}`) 
      if(!remClip.value.name.includes('trans')) removeClip(remClip.value.name) 
      else removeTransition(remClip.value.name) 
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
      timeline.setScrollLeft(0)
      timeline.setTime(timer.value)
      timeline.setZoom(init_zoom)
      timeline.setInteractionMode(null)
    }

    // drag and drop timeline
    const panTimeline = () => {
      if (timeline) {
        // NULL NOT WORKING (ALWAYS SELECTION BY DEFAULT)
        const int_mode = panning.value ? null : 'pan'
        panning.value = !panning.value
        timeline.setInteractionMode(int_mode);
      }
    }

    // play timeline
    let interval
    const toolbarTimer = computed(() => convertMsToMinutesSecondsMs(timer.value))
    const playTimeline = () => {
      if (timeline) {
        if(!playing.value) {
          playing.value = true
          playerStatus.playing = true
          interval = setInterval(function () {
              // *******************
              //timer.value += settingsTml.step
              // *******************
              timer.value += snapStep.value
              timeline.setTime(timer.value)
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

              /*var currentTime = timeline.getTime()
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

    // move one step 
    const stepTimeline = (dir) => {
      if (timeline && timer.value >= 0) {
        if(playing.value) {
          playing.value = false
          clearInterval(interval)
          playerStatus.playing = false
        }
        // *******************
        //timer.value += settingsTml.step*dir
        timer.value += snapStep.value*dir
        // *******************
        timeline.setTime(timer.value)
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
        timeline.setScrollLeft(0)
        timer.value = 0
        timeline.setTime(timer.value)
      } else {
        // get last keyframe
        var lastkf = getLastKeyframe()
        timeline.setScrollLeft(lastkf)
        timer.value = lastkf
        timeline.setTime(timer.value)
      }
    }

    const changeFrameRate = () => {
      // set new frame rate
      setProperty('timelineStep', frameRate.value.value)
      // get total representations
      // TODO: COMPUTE THIS VALUE?????
      const arr_reprs = storedRepresentations.map(item => item.id)
      // for each representation, recalculate mappedFrames
      arr_reprs.forEach(repr => {
        var kfs = storedRepresentations.filter(item => item.id === repr)[0].keyframes
        mapFrames([ { [kfs[0].val]: kfs[0].id }, { [kfs[1].val]: kfs[1].id }], repr)
      });
      // modify and set timeline options with new snapStep
      customOptions.snapStep = frameRate.value.value
      timeline.setOptions(customOptions)
      // set time to 0 in order to avoid problems with the new step 
      timeline.setTime(0)
      // NOW I MUST RECALCULATE THE DIFFERENCE BETWEEN REPRESENTATIONS WITH THE NEW STEP!!!!!!
    }

    const kfsReorientation = (type) => {
      // TODO
      // check if two frames and they are from the same clip (settings.kfPair)
      // if not, show toasts
      // if yes, modifiy orientation of the other frame, taking into account that some transition KF must be modified as well
      if(type === 1) console.log('reorient from first kf of clip')
      else console.log('reorient from last kf of clip')
    }

    let interval_auto
    ipcRenderer.on("start-play-timeline", async (event) => {
      // go to begginning of timeline
      timeline.setTime(0)
      player_auto.value = true
      playing.value = true
      playerStatus.playing = true
      // start interval
      interval_auto = setInterval(function () {
          timer.value += snapStep.value
          timeline.setTime(timer.value)
          // check if cursor reaches timeline bounds
          moveTimelineIntoTheBounds(timeline)

          // if last frame, stop
          if(!playerStatus.playing) {

            console.log("stop recording video autom timeline!!");
            ipcRenderer.send("stop-record-low-timeline");

            playing.value = false
            clearInterval(interval_auto)
            
          }

      }, snapStep.value)
    })

    return {
      deleteClip, remClip, remEnabled,
      resetTimeline,
      panTimeline, panning,
      playTimeline, playing, toolbarTimer,
      stepTimeline,
      fastTimeline,
      kfsReorientation,
      changeFrameRate, frameRate, frameOptions
    }

  }
}
</script>

<style>
  #timeline {
    position:absolute; 
    left:0; 
    top:80%; 
    width:100%;
    height: 20%;
    min-height: 350px;
    /*width:100%;
    height: 100%;*/
    background:#1e1e1e; 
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
    background-color: #373837;
  }

  #timer { width:13%; min-width: 150px; color:#fff; font-family: monospace; font-size:20px; padding-top: .4rem; margin-right: .5rem; user-select: none; }

  .toolbar-button { color:#fff!important; }
  .toolbar-button:hover { color:#6b9080!important; background: transparent; }
  #btn-remove.toolbar-button:hover { color:#b90404!important; }

  .toolbar-separator { background:#aaa!important; width:1px; height: 60%; margin:.5rem; }

  .tml-outline-header { height: 30px; }
  .tml-outline-scroll-container { overflow: hidden; }

  .tml-outline-items { border-top: 1px solid #555; }

  .tml-outline-node {
    padding-left: 20px;
    font-size: 16px !important;
    /*display: flex;*/
    padding-top:.6rem;
    text-align: left;
    width: 100%;
    color: white;
    user-select: none;
    height: 30px;
    border-bottom: 1px solid #555;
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

  #frame-btn {
    position: absolute;
    right: .5rem;
    top:.4rem
  }

  #frame-btn .p-selectbutton .p-button.p-highlight {
    background: #a6c9ba;
    border-color: #a6c9ba;
    color: #ffffff;
  }

  #frame-btn .p-selectbutton .p-button {
    font-size: 11px;
    padding: .2rem .5rem;
  }

</style>