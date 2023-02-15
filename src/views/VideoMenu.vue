<template>
  <div class="grid">
    <div class="col-12"><h2 style="margin-bottom:0">{{ header }}</h2></div>
    <div class="col-12">
      <Button
        :label="recording ? 'Stop' : 'Record'"
        :icon="recording ? 'fa-solid fa-square' : 'fa-solid fa-circle'"
        :class="'p-button-raised ' + (recording ? '' : 'p-button-danger')"
        :disabled="showGeneration"
        @click="handleClick"
      />
    </div>
    <div class="col-7">
      <label class="label-repr">Resolution</label>
        <Dropdown 
            v-model="modelResolutions" 
            :options="listResolutions" 
            optionLabel="name"
            @change="selectResolution"
            inputClass="p-inputtext-sm"
            />
    </div>
    <div class="col-5">
        <label class="label-repr">Frame rate</label>
        <Dropdown 
            v-model="modelFramerate" 
            :options="listFramerate" 
            optionLabel="name"
            @change="selectFramerate"
            inputClass="p-inputtext-sm"
            />
    </div>
    <div class="col-12" v-if="showProgress">
      <div v-if="showGeneration">
        <label class="label-repr">Generating video</label>
        <ProgressBar :value="progressGen" />
      </div>
      <div v-else>
        <label class="label-repr">Rendering video</label>
        <ProgressBar :value="progressRen" />
      </div>
    </div>
    <div class="col-12 init-message" v-else style="color:#555;">
      Select resolution, frame rate and click <strong>Record</strong> button to start recording. Take into account that the total time will depend on several 
      parameters such as the video length and the chosen resolution or frame rate.
    </div>
  </div>
</template>

<script>
import { onMounted, ref } from 'vue'
import globals from '@/globals'
import useVideos from '@/modules/videos/useVideos'
export default {
  props: ["type"],
  setup(props) {

    const { generateFramerate, generateResolutions } = useVideos()

    const showProgress = ref(false)
    const showGeneration = ref(false)
    const progressGen = ref(0)
    const progressRen = ref(0)
    const provProgressRen = ref(0)

    const recording = ref(false)

    const ipcRenderer = window.ipcRenderer

    const header = globals.videoHeader[props.type]

    let timer = 0;
    let timerIntervalRen;
    let timerIntervalGen;
    let totalTimelineLenght = 0

    onMounted(async () => {
      // ask main process for the timeline length
      ipcRenderer.send('ask-timeline-length');
    });

    ipcRenderer.on("get-timeline-lenght", (tmlLength) => {
      totalTimelineLenght = tmlLength
    })

    const modelResolutions = ref(null)
    const resolutions = globals.resolutions[props.type]
    const listResolutions = ref([])
    const selectedResolution = ref(null)

    const modelFramerate = ref(null)
    const framerate = globals.framerate[props.type]
    const listFramerate = ref([])
    const selectedFramerate = ref(null)

    // create framerate
    const fr = generateFramerate(framerate, props.type)
    listFramerate.value = fr.list
    modelFramerate.value = fr.model
    selectedFramerate.value = fr.selected

    // calculate heights from screen ratio and add native screen resolution
    const rs = generateResolutions(resolutions, screen, props.type)
    listResolutions.value = rs.list
    modelResolutions.value = rs.model
    selectedResolution.value = rs.selected

    const handleClick = () => {
      recording.value = !recording.value;

      if (props.type === "low") {
        if (recording.value) {
          timer = 0
          console.log("start recording video!!");
          ipcRenderer.send("start-record-low", { resolution: selectedResolution.value,  framerate: selectedFramerate.value, type: 'low' });
          showProgress.value = true
          timerIntervalRen = setInterval(() => {
            timer += 1000;
            progressRen.value = Math.floor((timer / totalTimelineLenght) * 100)
          }, 1000);

          // ****************
          //ipcRenderer.send("hide-menu");
          // ****************

        } else {
          console.log("stop recording video!!");
          clearInterval(timerIntervalRen);
          ipcRenderer.send("stop-record-low");

          // ****************
          //ipcRenderer.send('show-menu');
          // ****************

        }
      } else if (props.type === "gif") {
        if (recording.value) {
          timer = 0
          console.log("start recording gif!!");
          ipcRenderer.send("start-record-low", { resolution: selectedResolution.value,  framerate: selectedFramerate.value, type: 'gif' });
          showProgress.value = true
          timerIntervalRen = setInterval(() => {
            timer += 1000;
            progressRen.value = Math.floor((timer / totalTimelineLenght) * 100)
          }, 1000);
        } else {
          console.log("stop recording gif!!");
          clearInterval(timerIntervalRen);
          ipcRenderer.send("stop-record-low");
        }
      } else if (props.type === "hd") {
        // TODO HIGH RES
      }
    };

    const selectResolution = (e) => {
      selectedResolution.value = resolutions[e.value.id].w
    }

    const selectFramerate = (e) => {
      selectedFramerate.value = e.value.id
    }

    // stop record when auto player gets last frame of the timeline
    ipcRenderer.on("stop-record-low-timeline", async () => {

      console.log("stop recording video autom!!");

      clearInterval(timerIntervalRen);

      showGeneration.value = true
      recording.value = true
      progressRen.value = 0
      progressGen.value = 0
      provProgressRen.value = 0

      // init new interval for rendering. It must be updated every 1s because of a bug in the progress bar element
      timerIntervalGen = setInterval(() => {
        //console.log(Math.floor(provProgressRen.value), progressGen.value, showProgress.value)
        if(Math.floor(provProgressRen.value) !== 100 || progressGen.value !== 0) progressGen.value = Math.floor(provProgressRen.value)
        if(progressGen.value >= 100 && Math.floor(provProgressRen.value) >= 100) {
          console.log(Math.floor(provProgressRen.value), progressGen.value)
          clearInterval(timerIntervalGen)
          showProgress.value = false
          showGeneration.value = false
          recording.value = false
        }
      }, 1000);

      ipcRenderer.send("stop-record-low");

    })

    // get FFMPEG progress
    ipcRenderer.on("progress-video", (prgss) => {
      //showGeneration.value = true
      provProgressRen.value = prgss
    })

    return { 
      header,
      modelResolutions, listResolutions, selectResolution,
      modelFramerate, listFramerate, selectFramerate,
      showProgress, showGeneration, progressGen, progressRen,
      recording, handleClick 
    }
  }
};
</script>

<style>
  .init-message { color: #555; font-size: 0.8rem;}
  label { color: #555; }
</style>