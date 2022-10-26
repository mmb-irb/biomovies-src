<template>
  <div class="home">
    <img alt="Main logo" v-if="!loadingProject" src="@/assets/logo_opacity.png" id="main-logo" />
    <SpeedDial
      v-if="!loadingProject"
      :model="items"
      :radius="80"
      direction="up"
      :transitionDelay="150"
      type="semi-circle"
      :tooltipOptions="{ position: 'top' }"
    />
    <ProgressSpinner v-if="loadingProject" style="width:50px;height:50px" strokeWidth="8" fill="var(--surface-ground)" animationDuration=".5s"/>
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
  width: 40%;
  max-width: 488px;
  margin-top: 100px;
}
</style>
