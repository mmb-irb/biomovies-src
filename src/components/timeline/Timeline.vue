<template>
  <div id="timeline">
    <div class="tml-toolbar">

      <div id="timer">{{ toolbarTimer }}</div>

      <ButtonNew />
      <Button icon="fa-solid fa-rotate-right" class="p-button-rounded p-button-text toolbar-button" @click="resetTimeline" />
      <Button :icon="panning ? 'fa-solid fa-hand-back-fist' : 'fa-solid fa-hand'" class="p-button-rounded p-button-text toolbar-button" @click="panTimeline" />

      <i class="toolbar-separator"></i>

      <Button icon="fa-solid fa-backward-fast" class="p-button-rounded p-button-text toolbar-button" @click="fastTimeline(-1)" />
      <Button icon="fa-solid fa-backward-step" class="p-button-rounded p-button-text toolbar-button" @click="stepTimeline(-1)" />
      <Button :icon="playing ? 'fa-solid fa-pause' : 'fa-solid fa-play'" class="p-button-rounded p-button-text toolbar-button" @click="playTimeline" />
      <Button icon="fa-solid fa-forward-step" class="p-button-rounded p-button-text toolbar-button" @click="stepTimeline(1)" />
      <Button icon="fa-solid fa-forward-fast" class="p-button-rounded p-button-text toolbar-button" />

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
import { ref, computed, onMounted } from 'vue'
import globals from '@/globals'
//import { Timeline } from 'animation-timeline-js'
import commonUtils from '@/modules/utils/common'
import useTimeline from '@/modules/timeline/useTimeline'
import useStage from '@/modules/ngl/useStage'
import useFlags from '@/modules/common/useFlags'
import mouseControls from '@/modules/ngl/mouseControls'
//import animationControls from '@/modules/ngl/animationControls'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import ButtonNew from '@/components/timeline/ButtonNew'
//import useComponents from '@/modules/ngl/useComponents'
export default {
  components: { ButtonNew },
  setup() {

    const { convertMsToMinutesSecondsMs } = commonUtils()
    const { getRowKeyframes, /*getKeyframeOrientation, getFrameOrientation,*/ setKeyframeValue } = structureStorage()
    const { timeline, timelineModel, setKeyframe, getKeyframe, getFirstKeyframe, getProperty } = structureSettings()
    const { checkTimer, setFrameActions } = useTimeline()
    const { enableControls, disableControls } = mouseControls()
    //const { setStageOrientation } = animationControls()
    const { getStage } = useStage()
    const { setFlagStatus } = useFlags()
    const { currentRepresentationName, getRepresentationByName, setCurrentRepresentation } = useRepresentations()
    //const { setComponentVisibility } = useComponents()

    const stage = getStage()

    const currRepr = computed(() => currentRepresentationName.value)
    const currKF = computed(() => getKeyframe())

    const settingsTml = globals.timeline
    const settingsRepr = globals.representations

    let timer = ref(0)
    let playing = ref(false)
    let panning = ref(false)

    // timeline model
    //const model = settingsTml.model
    const cmodel = computed(() => timelineModel)
    // update row name with file name
    timelineModel.rows[0].id = getProperty('currentFile')
    //console.log(cmodel.value.rows[0])
    
    // custom options
    const customOptions = settingsTml.options

    //let timeline
    //const timeline = timeline
    let init_zoom

    onMounted(() => {

      // update model with initial keyframes
      const initialKeyframes = getRowKeyframes(settingsRepr.first_name)
      cmodel.value.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...initialKeyframes)

      //console.log(model.value)

      // create timeline
      //timeline = new Timeline(customOptions, cmodel.value);
      //timeline = new Timeline()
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
      /*************************************** */
      /*************************************** */
      /*************************************** */
      // TODO: TRY TO PUT ALL timeline FUNCTIONS IN useTimeline.js?????
      /*************************************** */
      /*************************************** */
      /*************************************** */
      timeline.onTimeChanged((event) => {
        disableControls(stage)
        setKeyframe(null)
        timeline.deselectAll()
        //console.log(event.val + 'ms source:' + event.source);
        timer.value = event.val
        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
        setFrameActions(moment.value, stage, timer.value, currRepr.value)
      });

      // custom when opening existing project????
      timeline.setTime(0)
      // select first kf according to model
      const firstKFSelected = getFirstKeyframe()
      setKeyframe(firstKFSelected)

      // click on a frame of the timeline
      timeline.onSelected((obj) => { 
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
      });

      timeline.onDrag(function (obj) {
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
      });

      // NOT WORKING (ALWAYS SELECTION BY DEFAULT)
      timeline.setInteractionMode(null);

      // init timeline vars
      init_zoom = timeline.getZoom()

      // create rows (outline block)
      const options = timeline.getOptions();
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
      });

      setFlagStatus('timelineLoaded', true)

    });

    // TIMELINE MENU
    // reset timeline
    const resetTimeline = () => {
      timer.value = 0
      if(playing.value) {
        playing.value = false
        clearInterval(interval)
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
          interval = setInterval(function () {
              timer.value += settingsTml.step
              timeline.setTime(timer.value)

              //toolbarTimer.value = convertMsToMinutesSecondsMs(timer)

              /*var currentTime = timeline.getTime()
              row1_kfs.filter(item => {
                  if(item.val === currentTime) {
                      console.log(`Frame ${item.id} entered on time ${item.val}, launching action!`)
                  }
              })*/

          }, settingsTml.step)
        } else {
          playing.value = false
          clearInterval(interval)
        }
      }
    }

    // move one step 
    const stepTimeline = (dir) => {
      if (timeline && timer.value >= 0) {
        if(playing.value) {
          playing.value = false
          clearInterval(interval)
        }
        timer.value += settingsTml.step*dir
        timeline.setTime(timer.value)
        // correct if timer < 0
        timer.value = (timer.value < 0) ? 0 : timer.value
      }
    }

    // go to first / last frame of the whole timeline
    const fastTimeline = (dir) => {
      if(playing.value) {
        playing.value = false
        clearInterval(interval)
      }
      if(dir  === -1) {
        // back to initial position and reset timer to 0
        timeline.setScrollLeft(0)
        timer.value = 0
        timeline.setTime(timer.value)
      } else {
        // GO TO THE LAST KEYFRAME (CALCULATE FROM MODEL)
      }
    }

    return {
      resetTimeline,
      panTimeline, panning,
      playTimeline, playing, toolbarTimer,
      stepTimeline,
      fastTimeline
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
    /*height:20%; */
    height: 300px;
    background:#1e1e1e; 
    z-index:1;
  }

  #tml {
    box-sizing: border-box;
    flex-grow: 8;
    width: 100%;
    height: 90%;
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

  #timer { width:13%; min-width: 150px; color:#fff; font-family: monospace; font-size:20px; padding-top: .4rem; margin-right: .5rem; /*padding-right: 5.8rem;*/ }

  .toolbar-button { color:#fff!important; }
  .toolbar-button:hover { color:#6b9080!important; background: transparent; }

  .toolbar-separator { background:#aaa!important; width:1px; height: 60%; margin:.5rem; }

  .tml-outline-header { height: 30px; }
  .tml-outline-scroll-container { overflow: hidden; }

  .tml-outline-items { border-top: 1px solid #555; }

  .tml-outline-node {
    padding-left: 20px;
    font-size: 16px !important;
    /*display: flex;*/
    padding-top:.4rem;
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
</style>