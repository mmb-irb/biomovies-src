<template>
  <div id="timeline">
    <div class="tml-toolbar">

      <div id="timer">{{ toolbarTimer }}</div>

      <Button icon="fa-solid fa-plus" class="p-button-rounded p-button-text toolbar-button" />

      <Button :icon="panning ? 'fa-solid fa-hand-back-fist' : 'fa-solid fa-hand'" class="p-button-rounded p-button-text toolbar-button" @click="panTimeline" />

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
import globals from "@/globals"
import { Timeline } from 'animation-timeline-js'
import commonUtils from '@/modules/utils/common'
export default {
  setup() {

    const { convertMsToMinutesSecondsMs } = commonUtils()

    const step = globals.timeline_step

    let timer = ref(0)
    let playing = ref(false)
    let panning = ref(false)

    const model = { rows: [
        {
          selected: false,
          draggable: false,
          id: 'Representations',
          height: 35,
          keyframes: [
            {
              val: 0,
              //strokeColor: '#ff0000',
              selected: true,
              group: 'a',
              id: 'kfa1'
            },
            {
              //strokeColor: '#ff0000',
              val: 1000,
              group: 'a',
              id: 'kfa2'
            },
            /*{
              val: 4000,
              group: 'b',
            },
            {
              val: 5000,
              group: 'b',
            }*/
          ],
        },
        {
          id: 'Labels',
          selected: false,
          hidden: false,
          height: 35,
          keyframes: [
            /*{
              cursor: 'default',
              val: 2000,
            },
            {
              val: 2600,
            },*/
          ],
        }/*,
        {
          id: 'Labels2',
          selected: false,
          hidden: false,
          keyframes: [
            {
              cursor: 'default',
              val: 2000,
            },
            {
              val: 2600,
            },
          ],
        }*/
    ]
    }

    // custom options
    const customOptions = { 
        id: 'tml', 
        headerHeight: 45, 
        //tickColor: '#ff0000', 
        snapStep: step,
        rowsStyle: { 
          groupFillColor: '#a6c9ba',
          keyframesStyle: { 
            fillColor: '#fff',
            selectedFillColor: '#00cc00'
          }
        },
        timelineStyle: {
            fillColor: '#ffffff',
            strokeColor: '#ffffff'
        }
      }

    let timeline

    onMounted(() => {

      // *************
      // create timeline
      timeline = new Timeline(customOptions, model);
      // *************

      // timeline events
      timeline.onTimeChanged(function (event) {
        //console.log(event.val + 'ms source:' + event.source);
        timer.value = event.val
      });

      // NOT WORKING (ALWAYS SELECTION BY DEFAULT)
      timeline.setInteractionMode(null);

      // create rows
      const options = timeline.getOptions();
      var outlineContainer = document.getElementById('tml-outline-container');
      var headerElement = document.getElementById('tml-outline-header');
      headerElement.style.maxHeight = headerElement.style.minHeight = options.headerHeight + 'px';
      model.rows.forEach(function (row, index) {
        var div = document.createElement('div');
        div.classList.add('tml-outline-node');
        div.style.maxHeight = div.style.minHeight = (row.height || options.rowsStyle.height) + 'px';
        div.style.marginBottom = options.rowsStyle.marginBottom + 'px';
        div.innerText = row.id ;
        outlineContainer.appendChild(div);
      });

    });

    const panTimeline = () => {
      if (timeline) {
        // NULL NOT WORKING (ALWAYS SELECTION BY DEFAULT)
        const int_mode = panning.value ? null : 'pan'
        panning.value = !panning.value
        timeline.setInteractionMode(int_mode);
      }
    }

    let interval
    const toolbarTimer = computed(() => convertMsToMinutesSecondsMs(timer.value))
    const playTimeline= () => {
      if (timeline) {
        if(!playing.value) {
          playing.value = true
          interval = setInterval(function () {
              timer.value += step
              timeline.setTime(timer.value)

              //toolbarTimer.value = convertMsToMinutesSecondsMs(timer)

              /*var currentTime = timeline.getTime()
              row1_kfs.filter(item => {
                  if(item.val === currentTime) {
                      console.log(`Frame ${item.id} entered on time ${item.val}, launching action!`)
                  }
              })*/

          }, step)
        } else {
          playing.value = false
          clearInterval(interval)
        }
      }
    }

    const stepTimeline = (dir) => {
      if (timeline && timer.value >= 0) {
        if(playing.value) {
          playing.value = false
          clearInterval(interval)
        }
        timer.value += step*dir
        timeline.setTime(timer.value)
        // correct if timer < 0
        timer.value = (timer.value < 0) ? 0 : timer.value
      }
    }

    const fastTimeline = (dir) => {
      if(dir  === -1) {
        if(playing.value) {
          playing.value = false
          clearInterval(interval)
        }
        timer.value = 0
        timeline.setTime(timer.value)
      } else {
        // GO TO THE LAST KEYFRAME
      }
    }

    return {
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

  #tml-content {
    display: flex;
    height: 100%;
    /*height: 45%;
    max-height: 70%;*/
  }

  .tml-toolbar {
    padding-left: 20px;
    max-height: 36px;
    height: 36px;
    position: relative;
    overflow: hidden;
    display: flex;
    height: 36px;
    background-color: #373837;
  }

  #timer { color:#fff; font-family: monospace; font-size:20px; padding-top: .4rem; padding-right: 5.8rem; }

  .toolbar-button { color:#fff!important; }
  .toolbar-button:hover { color:#6b9080!important; background: transparent; }

  .tml-outline-header {
    height: 30px;
  }

  .tml-outline-scroll-container {
    overflow: hidden;
  }

  .tml-outline-items {
    border-top: 1px solid #555;
  }

  .tml-outline-node {
    padding-left: 20px;
    font-size: 16px !important;
    display: flex;
    align-items: center;
    width: 100%;
    /*font-family: Roboto, 'Helvetica Neue', sans-serif;*/
    color: white;
    user-select: none;
    height: 30px;
    border-bottom: 1px solid #555;
  }

  .tml-outline {
    width: 250px;
    min-width: 150px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    height: 100%;
    align-items: stretch;
    align-content: stretch;
  }
</style>