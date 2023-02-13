<template>
  <Button
    :label="recording ? 'Stop' : 'Record'"
    :icon="recording ? 'fa-solid fa-square' : 'fa-solid fa-circle'"
    :class="'p-button-raised mt-4 ' + (recording ? '' : 'p-button-danger')"
    @click="handleClick"
  />
  <div class="mt-3" id="record-clock">00:00:00</div>
  <div class="mt-3" id="">
    <Checkbox inputId="compress" v-model="compress" :binary="true" :disabled="recording" />
    <label for="compress">Compress video</label>
  </div>
  <div v-if="showMessage">
    <div v-if="showProgress" class="mt-3" style="color:black;">{{ Math.floor(progress) }}%</div>
    <div v-else class="mt-3" style="color:black;">Recording screen</div>
  </div>
</template>

<script>
import { ref } from 'vue'
export default {
  props: ["type"],
  setup(props) {

    const showMessage = ref(false)
    const showProgress = ref(false)
    const progress = ref(0)

    const recording = ref(false);
    const compress = ref(false)

    const ipcRenderer = window.ipcRenderer

    let timer = 0;
    let timerInterval;

    const handleClick = () => {
      recording.value = !recording.value;

      if (props.type === "low") {
        if (recording.value) {
          timer = 0
          document.querySelector("#record-clock").innerHTML = "00:00:00"

          console.log("start recording video!!");

          ipcRenderer.send("start-record-low", { compress: compress.value });

          showMessage.value = true

          timerInterval = setInterval(() => {
            timer++;

            var h = Math.floor((timer % (60 * 60 * 24)) / (60 * 60));
            var m = Math.floor((timer % (60 * 60)) / (60));
            var s = Math.floor((timer % (60)));

            h = h < 10 ? "0" + h : h
            m = m < 10 ? "0" + m : m
            s = s < 10 ? "0" + s : s

            document.querySelector("#record-clock").innerHTML = h + ":" + m + ":" + s
          }, 1000);

          // POSSIBLE SOLUCIÓ PEL MOUSE, CLICO, TIMEOUT PER TREURE MENÚS, OCULTO CURSOR I L'STOP PER TECLAT
          //document.querySelector('#viewport').style.cursor = 'none'

          //ipcRenderer.send("hide-menu");

          //mediaRecorder.start();
        } else {
          console.log("stop recording video!!");

          clearInterval(timerInterval);

          ipcRenderer.send("stop-record-low");
          
          //ipcRenderer.send('show-menu');

          //mediaRecorder.stop();
        }
      } else {
        // TODO HIGH RES
      }
    };

    // stop record when auto player gets last frame of the timeline
    ipcRenderer.on("stop-record-low-timeline", async () => {

      console.log("stop recording video autom!!");

      clearInterval(timerInterval);

      ipcRenderer.send("stop-record-low");

    })

    ipcRenderer.on("progress-video", (prgss) => {
      showProgress.value = true
      progress.value = prgss

    })

    return { 
      showMessage, showProgress, progress,
      recording, compress, handleClick 
    }
  }
};
</script>

<style>
  #record-clock { font-family: Roboto Mono; font-size: 20px; color:#555; }
  label[for=compress] { color:#555; margin-left: .5rem; font-size:16px; }
</style>