<template>
  <div class="home">     
    <div class="relative p-4 border-round font-bold" style="margin: .5vh .5vw; height: 99vh; width: 99vw;">
        <div class="absolute top-0 left-0 bg-green-500 p-2 text-white font-bold border-round" style="width: 49.25vw; height: 49.25vh">
            <div class="flex align-items-stretch flex-wrap card-container blue-container" style="min-height: 100%">
              <div class="flex align-items-center px-4 bg-blue-500 font-bold text-white border-round" style="margin: .5vh .5vw; width: 99vw;">
                Create new project
              </div>
              <div class="flex align-items-center px-4 bg-blue-500 font-bold text-white border-rouns" style="margin: .5vh .5vw; width: 99vw;">
                Create new project with trajectory
              </div>
          </div>
        </div>
        <div class="absolute top-0 right-0 bg-green-500 p-4 text-white font-bold border-round" style="width: 49.25vw; height: 49.25vh; text-align:left">
            Recent
        </div>
        <div class="absolute bottom-0 left-0 bg-green-500 p-4 text-white font-bold border-round" style="width: 49.25vw; height: 49.25vh; text-align:left">
            TODO: pass isMac variable from background!<br>
            Create new project (⇧ + ⌘ + N)<br>
            Create new project with trajectory (⇧ + ⌘ + T)<br>
            Open project (⇧ + ⌘ + O)<br>
            Open recent (⇧ + ⌘ + R)<br>
            Quit (⌘ + Q)<br>
        </div>
        <div class="absolute bottom-0 right-0 p-4 text-black-alpha-90 font-bold border-round" style="width: 49.25vw; height: 49.25vh">
            <img alt="Main logo" src="@/assets/logo_opacity.png" id="main-logo" />
        </div>
    </div>
      
    

    <!--<img alt="Main logo" v-if="!loadingProject" src="@/assets/logo_opacity.png" id="main-logo" />
    <SpeedDial
      v-if="!loadingProject"
      :model="items"
      :radius="80"
      direction="up"
      :transitionDelay="150"
      type="semi-circle"
      :tooltipOptions="{ position: 'top' }"
    />
    <ProgressSpinner v-if="loadingProject" style="width:50px;height:50px" strokeWidth="8" fill="var(--surface-ground)" animationDuration=".5s"/>-->
  </div>
</template>

<script>
import { inject, ref } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
export default {
  setup() {

    const { setProperty } = structureSettings()

    const $router = inject('$router')
    const app_name = inject('$app_name')

    const { ipcRenderer } = window.require("electron");

    let loadingProject = ref(false)

    // get initial pdb 
    ipcRenderer.on("file-open", (event, /*file,*/ path) => {
      // passing only path
      loadingProject.value = true
      $router.push({ name: 'Main', params: { /*file: file,*/ path: path } }) 
    });

    // get name of open file and put it into title
    ipcRenderer.on("file-path", (event, msg) => {
      document.title = `${app_name} - ${msg}`
      setProperty('currentFile', msg)
    });

    const items = ref([
      {
        label: "Need help?",
        icon: "fa-solid fa-circle-question",
        command: () => {
          // open help
          // window.location.href = "https://vuejs.org/";
        },
      },
      {
        label: "Create new project",
        icon: "fa-solid fa-folder-plus",
        command: () => {
          ipcRenderer.send("file-open");
        },
      },
      {
        label: "Open existing project",
        icon: "fa-solid fa-folder-open",
        command: () => {},
      },
    ]);

    return { items, loadingProject };
  },
};
</script>

<style>
#main-logo {
  /*width: 40%;
  max-width: 488px;
  margin-top: 100px;*/
}
.block-home {
  background:#ccc;
}
</style>
