<template>
  <div id="container-video">
  <div class="grid">
    <div class="col-12"><h2><i :class="`fa-solid fa-${icon}`"></i> {{ header }}</h2></div>
    <div class="col-12">
      <Button
        :label="recording ? 'Stop' : 'Record'"
        :icon="recording ? 'fa-solid fa-square' : 'fa-solid fa-circle'"
        :class="'p-button-raised ' + (recording ? '' : 'p-button-danger')"
        :disabled="showGeneration"
        @click="handleClick"
      />
    </div>
    <div v-if="type === 'low' || type === 'gif'" class="col-7">
      <label class="label-video">Resolution</label>
        <Dropdown 
            v-model="modelResolutions" 
            :options="listResolutions" 
            optionLabel="name"
            @change="selectResolution"
            :disabled="showGeneration || recording"
            inputClass="p-inputtext-sm"
            />
    </div>
    <div v-if="type === 'low' || type === 'gif'" class="col-5">
        <label class="label-video">Frame rate</label>
        <Dropdown 
            v-model="modelFramerate" 
            :options="listFramerate" 
            optionLabel="name"
            @change="selectFramerate"
            :disabled="showGeneration || recording"
            inputClass="p-inputtext-sm"
            />
    </div>
    <div v-if="type === 'hd'" class="col-6 pb-0">
      <label class="label-video">Resolution</label>
        <Dropdown 
            v-model="modelResolutions" 
            :options="listResolutions" 
            optionLabel="name"
            @change="selectResolution"
            :disabled="showGeneration || recording"
            inputClass="p-inputtext-sm"
            />
    </div>
    <div v-if="type === 'hd'" class="col-6 pb-0">
      <label class="label-video">Raw images folder (optional)</label>
        <Button
          :label="'Select folder'"
          :icon="'fa-regular fa-folder-open'"
          :class="'button-folder'"
          :disabled="showGeneration || recording"
          @click="selectHDFolder"
        />
        <label class="label-video hd-path">{{ selectedFolder }}</label>
    </div>
    <div class="col-12" v-if="showProgress">
      <div v-if="showGeneration">
        <label class="label-video">Generating video <i class="ml-1 fa-solid fa-cog fa-spin" style="position:relative;top:-2px;padding:.1rem;"></i></label>
        <ProgressBar :value="progressGen" />
      </div>
      <div v-else>
        <label class="label-video">Rendering video <i class="ml-1 fa-solid fa-spinner fa-spin-pulse" style="position:relative;top:-2px;padding:.1rem;"></i></label>
        <ProgressBar :value="progressRen" />
      </div>
    </div>
    <div class="col-12 init-message" v-else >
      <span v-if="type === 'low' || type === 'gif'">
      Select resolution, frame rate and click <strong>Record</strong> button to start recording. Take into account that the total elapsed time will depend on several 
      parameters such as the video length and the chosen resolution or frame rate.
      </span>
      <span v-else>
      Select resolution and click <strong>Record</strong> button to start recording. Optionally, the folder where the raw images will be saved can be selected as well. By default, these images will be stored in a temporary folder. Take into account that the total elapsed time can be long depending on several parameters such as the video length and the chosen resolution.
      </span>
    </div>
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
    const provProgressGen = ref(0)
    const selectedFolder = ref(null)

    const recording = ref(false)

    const ipcRenderer = window.ipcRenderer

    const header = globals.videoHeader[props.type].header
    const icon = globals.videoHeader[props.type].icon

    let timer = 0;
    let timerIntervalRen;
    let timerIntervalGen;
    let totalTimelineLenghtMS = 0
    let totalTimelineLenghtFR = 0

    onMounted(async () => {
      // ask main process for the timeline length
      ipcRenderer.send('ask-timeline-length');
    });

    // gets timeline length from main process via Viewport
    ipcRenderer.on("get-timeline-lenght", (tmlLength) => {
      totalTimelineLenghtMS = tmlLength
      totalTimelineLenghtFR = tmlLength / globals.timeline.step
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
          console.log("start recording fast video!!");
          ipcRenderer.send("start-record-low", { resolution: selectedResolution.value,  framerate: selectedFramerate.value, type: 'low' });
          showProgress.value = true
          timerIntervalRen = setInterval(() => {
            timer += 1000;
            progressRen.value = Math.floor((timer / totalTimelineLenghtMS) * 100)
          }, 1000);

          // ****************
          //ipcRenderer.send("hide-menu");
          // ****************

        } else {
          console.log("stop recording fast video!!");
          clearInterval(timerIntervalRen);
          ipcRenderer.send("stop-record-low");

          progressRen.value = 0
          progressGen.value = 0
          provProgressGen.value = 0
          showProgress.value = true
          showGeneration.value = true
          recording.value = false

          // ****************
          //ipcRenderer.send('show-menu');
          // ****************

          // init new interval for rendering. It must be updated every 1s because of a bug in the progress bar element
          timerIntervalGen = setInterval(() => {
            //console.log(Math.floor(provProgressGen.value), progressGen.value, showProgress.value)
            if(Math.floor(provProgressGen.value) !== 100 || progressGen.value !== 0) progressGen.value = Math.floor(provProgressGen.value)
            if(progressGen.value >= 100 && Math.floor(provProgressGen.value) >= 100) {
              console.log(Math.floor(provProgressGen.value), progressGen.value)
              clearInterval(timerIntervalGen)
              showProgress.value = false
              showGeneration.value = false
              recording.value = false
            }
          }, 1000);

        }
      } else if (props.type === "gif") {
        if (recording.value) {
          timer = 0
          console.log("start recording gif!!");
          ipcRenderer.send("start-record-low", { resolution: selectedResolution.value,  framerate: selectedFramerate.value, type: 'gif' });
          showProgress.value = true
          timerIntervalRen = setInterval(() => {
            timer += 1000;
            progressRen.value = Math.floor((timer / totalTimelineLenghtMS) * 100)
          }, 1000);
        } else {
          console.log("stop recording gif!!");
          clearInterval(timerIntervalRen);
          ipcRenderer.send("stop-record-low");

          progressRen.value = 0
          progressGen.value = 0
          provProgressGen.value = 0
          showProgress.value = true
          showGeneration.value = true
          recording.value = false

          // ****************
          //ipcRenderer.send('show-menu');
          // ****************

          // init new interval for rendering. It must be updated every 1s because of a bug in the progress bar element
          timerIntervalGen = setInterval(() => {
            //console.log(Math.floor(provProgressGen.value), progressGen.value, showProgress.value)
            if(Math.floor(provProgressGen.value) !== 100 || progressGen.value !== 0) progressGen.value = Math.floor(provProgressGen.value)
            if(progressGen.value >= 100 && Math.floor(provProgressGen.value) >= 100) {
              console.log(Math.floor(provProgressGen.value), progressGen.value)
              clearInterval(timerIntervalGen)
              showProgress.value = false
              showGeneration.value = false
              recording.value = false
            }
          }, 1000);
        }
      } else if (props.type === "hd") {
        if (recording.value) {
          timer = 0
          console.log("start recording HD!!");
          ipcRenderer.send("start-record-hd", { resolutionW: selectedResolution.value.w, resolutionH: selectedResolution.value.h, frames: totalTimelineLenghtFR ,  folder: selectedFolder.value });
          showProgress.value = true
          timerIntervalRen = setInterval(() => {
            timer += 1000;
            progressRen.value = Math.floor(provProgressRen.value)
            if(progressRen.value >= 100) progressRen.value = 100
          }, 1000);
        } else {
          console.log("stop recording HD!!");
          clearInterval(timerIntervalRen);
          ipcRenderer.send("stop-record-hd");

          progressRen.value = 0
          progressGen.value = 0
          provProgressGen.value = 0
          showProgress.value = true
          showGeneration.value = true
          recording.value = false

          // ****************
          //ipcRenderer.send('show-menu');
          // ****************

          // init new interval for rendering. It must be updated every 1s because of a bug in the progress bar element
          timerIntervalGen = setInterval(() => {
            //console.log(Math.floor(provProgressGen.value), progressGen.value, showProgress.value)
            if(Math.floor(provProgressGen.value) !== 100 || progressGen.value !== 0) progressGen.value = Math.floor(provProgressGen.value)
            if(progressGen.value >= 100 && Math.floor(provProgressGen.value) >= 100) {
              console.log(Math.floor(provProgressGen.value), progressGen.value)
              clearInterval(timerIntervalGen)
              showProgress.value = false
              showGeneration.value = false
              recording.value = false
            }
          }, 1000);
        }
      }
    };

    const selectResolution = (e) => {
      if(props.type === 'low' || props.type === 'gif') selectedResolution.value = resolutions[e.value.id].w
      else selectedResolution.value = resolutions[e.value.id]
    }

    const selectFramerate = (e) => {
      selectedFramerate.value = e.value.id
    }

    const selectHDFolder = async (e) => {
      console.log("select HD folder!!!!")
      const hd_folder = await ipcRenderer.invoke('get-hd-folder')
      selectedFolder.value = hd_folder
    }

    // stop record when auto player gets last frame of the timeline
    ipcRenderer.on("stop-record-low-timeline", async () => {

      console.log("stop recording video autom!!");

      clearInterval(timerIntervalRen);

      showGeneration.value = true
      recording.value = true
      progressRen.value = 0
      progressGen.value = 0
      provProgressGen.value = 0

      // init new interval for rendering. It must be updated every 1s because of a bug in the progress bar element
      timerIntervalGen = setInterval(() => {
        //console.log(Math.floor(provProgressGen.value), progressGen.value, showProgress.value)
        if(Math.floor(provProgressGen.value) !== 100 || progressGen.value !== 0) progressGen.value = Math.floor(provProgressGen.value)
        if(progressGen.value >= 100 && Math.floor(provProgressGen.value) >= 100) {
          console.log(Math.floor(provProgressGen.value), progressGen.value)
          clearInterval(timerIntervalGen)
          showProgress.value = false
          showGeneration.value = false
          recording.value = false
        }
      }, 1000);

      ipcRenderer.send("stop-record-low");

    })

    ipcRenderer.on("start-hd-video-generation", async () => {

      console.log("end of HD rendering process!!");

      clearInterval(timerIntervalRen);

      showGeneration.value = true
      recording.value = true
      progressRen.value = 0
      progressGen.value = 0
      provProgressGen.value = 0

      // init new interval for rendering. It must be updated every 1s because of a bug in the progress bar element
      timerIntervalGen = setInterval(() => {
        // tricks...
        if(progressGen.value < 0) progressGen.value = 0
        if(progressGen.value === 0) progressGen.value = 5
        if(Math.floor(provProgressGen.value) !== 100 || progressGen.value !== 0) progressGen.value = Math.floor(provProgressGen.value)
        if(progressGen.value >= 100 && Math.floor(provProgressGen.value) >= 100) {
          console.log(Math.floor(provProgressGen.value), progressGen.value)
          clearInterval(timerIntervalGen)
          showProgress.value = false
          showGeneration.value = false
          recording.value = false
        }
      }, 1000);

    })

    // get rendering progress (only HD)
    ipcRenderer.on("progress-rendering", (prgss) => {
      //showGeneration.value = true
      provProgressRen.value = prgss
    })

    // get FFMPEG progress
    ipcRenderer.on("progress-video", (prgss) => {
      //showGeneration.value = true
      provProgressGen.value = prgss
      console.log(prgss)
    })

    ipcRenderer.on("video-recording-finished", () => {
      console.log("recording process finished!!")
      showGeneration.value = false
      recording.value = false
      showProgress.value = false
      progressRen.value = 0
      progressGen.value = 0
      provProgressGen.value = 0
      provProgressRen.value = 0
      selectedFolder.value = null
      clearInterval(timerIntervalGen)
      clearInterval(timerIntervalRen)
    })

    return { 
      header, icon,
      modelResolutions, listResolutions, selectResolution,
      modelFramerate, listFramerate, selectFramerate, selectHDFolder, selectedFolder,
      showProgress, showGeneration, progressGen, progressRen,
      recording, handleClick 
    }
  }
};
</script>

<style>
  #container-video {
    width:100%; 
    height:100%; 
    background:var(--dark-background);
    overflow: hidden;
  }
  #container-video h2 { margin-bottom:0; user-select: none; color:var(--light-text) }
  .init-message { color: var(--light-text); font-size: 0.8rem; user-select: none; }
  label.label-video { display: flex; color: var(--light-text); user-select: none; }
  label.label-video.hd-path { 
    color: var(--light-text);
    font-weight: 500;
    text-align: left;
    margin-top: 2px;
    display: block;
    white-space: nowrap;
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .button-folder { width: 100%; text-align: left!important; /*height: 33px;*/ font-size: .85rem!important; height: 1.45rem; }
  #container-video .p-inputtext.p-inputtext-sm { font-size:.75rem; padding:.2rem; background: var(--input-background); border-color: var(--common-grey); color: var(--input-color); }
  #container-video .p-inputtext:enabled:hover { border-color: #aaa; }
  #container-video .p-inputtext:enabled:focus { border-color: #aaa; }
  #container-video .p-dropdown { background: var(--common-grey); border-color:var(--common-grey); }
  #container-video .p-dropdown .p-dropdown-trigger { color:#f3f3f3; }
  #container-video .p-dropdown:not(.p-disabled).p-focus { color:#f3f3f3; border-color: #aaa;  }
  #container-video .p-dropdown:not(.p-disabled):hover { border-color: #aaa; }
  #container-video .p-dropdown .p-dropdown-trigger { width:1.6rem; }
      
</style>