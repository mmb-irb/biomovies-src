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
      Select resolution, frame rate and click Record button to start recording, take into account that the total time will depend on several 
      parameters such as the video length and the chosen resolution or frame rate.
    </div>
  </div>
</template>

<script>
import { onMounted, ref } from 'vue'
import globals from '@/globals'
export default {
  props: ["type"],
  setup(props) {

    const showProgress = ref(false)
    const showGeneration = ref(false)
    const progressGen = ref(0)
    const progressRen = ref(0)
    const provProgressRen = ref(0)

    const recording = ref(false)

    const ipcRenderer = window.ipcRenderer

    let header = ''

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

    // create listFramerate
    Object.keys(framerate).forEach(key => {
      listFramerate.value.push({
        name: `${key}fps`,
        id: key
      })
    });
    modelFramerate.value = listFramerate.value.filter(item => item.id === '25')[0]
    selectedFramerate.value = '25'

    // calculate heights from screen ratio and add native screen resolution
    if(props.type === "low") {
      header = 'Fast video'
      const ratio = screen.width / screen.height
      resolutions['xl'] = { w: screen.width, h: screen.height }
      Object.keys(resolutions).forEach(key => {
        listResolutions.value.push({
          name: `${key.toUpperCase()} - (${resolutions[key].w}x${Math.floor(resolutions[key].w / ratio)})`,
          id: key
        })
      });
      modelResolutions.value = listResolutions.value.filter(item => item.id === 'xl')[0]
      selectedResolution.value = resolutions['xl'].w
    }

    // calculate heights from screen ratio
    if(props.type === "gif") {
      //
    }

    const handleClick = () => {
      recording.value = !recording.value;

      if (props.type === "low") {
        if (recording.value) {
          timer = 0

          console.log("start recording video!!");

          ipcRenderer.send("start-record-low", { resolution: selectedResolution.value,  framerate: selectedFramerate.value });

          showProgress.value = true

          timerIntervalRen = setInterval(() => {
            timer += 1000;

            progressRen.value = Math.floor((timer / totalTimelineLenght) * 100)
            //console.log(progressRen.value)

          }, 1000);

          //ipcRenderer.send("hide-menu");

          //mediaRecorder.start();
        } else {
          console.log("stop recording video!!");

          clearInterval(timerIntervalRen);

          ipcRenderer.send("stop-record-low");
          
          //showProgress.value = false

          //ipcRenderer.send('show-menu');

          //mediaRecorder.stop();
        }
      } else if (props.type === "gif") {
        // TODO GIF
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