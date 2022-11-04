<template>
  <div class="home">
    <LoaderProject v-if="loadingProject" />
    <div v-else class="relative p-4 border-round font-bold" style="margin: .5vh .5vw; height: 99vh; width: 99vw;">
        <div class="absolute top-0 left-0 text-white font-bold border-round" style="width: 49.25vw; height: 49.25vh">
            <div class="flex align-items-stretch flex-wrap card-container blue-container" style="min-height: 100%">
              <div class="flex align-items-center font-bold text-white border-round " style="width: 100vw;">
                <Button label="Create new project" icon="fa fa-circle-plus" class="p-button-lg superbutton text-3xl" @click="createProject(1)" />
              </div>
              <div class="flex align-items-center font-bold text-white border-rouns" style="width: 100vw;margin-top:.3rem;">
                <Button label="Create new project with trajectory" icon="fa fa-circle-plus" class="p-button-lg superbutton text-3xl" @click="createProject(2)" />
              </div>
          </div>
        </div>
        <div class="absolute top-0 right-0 green-block p-4 text-black-alpha-40 font-bold border-round" style="width: 49.25vw; height: 49.25vh; text-align:left">
          <div class="grid">
            <div class="col text-black-alpha-40 text-xl">Common shortcuts</div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create new project</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">N</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create new project with trajectory</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">T</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Open project</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">O</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Open recent</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">R</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Documentation</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">D</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Quit</div>
              <div class="col" style="text-align:left"><span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">Q</span></div>
          </div>
        </div>
        <div class="absolute bottom-0 left-0 green-block p-4 text-white font-bold border-round" style="width: 49.25vw; height: 49.25vh; text-align:left">
          <div class="grid">
            <div class="col text-black-alpha-40 text-xl">Help</div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">General documentation</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">Get started with {{ app_name }}</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">FAQs</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">Tutorials</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">License</a></div>
          </div>
        </div>
        <div class="absolute bottom-0 right-0 corner-bg" style="width: 49.25vw; height: 49.25vh"></div>
    </div>
  </div>
</template>

<script>
import { inject, ref, computed, onMounted } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import LoaderProject from '@/components/common/LoaderProject'
export default {
  components: { LoaderProject },
  props: ["closing"],
  setup (props) {

    const { setProperty, loading, setLoading } = structureSettings()

    const $router = inject('$router')
    const app_name = inject('$app_name')

    const { ipcRenderer } = window.require("electron");

    const loadingProject = computed(() => loading.value)

    let ctrl_cmd = ref('')
    onMounted(async () => {
      // check platform
      var isMac = await ipcRenderer.invoke('platform')
      ctrl_cmd.value = isMac ? '⌘' : 'Ctrl'

      document.title = `${app_name}`

      if(props.closing) {
        // if I come from closing a project, reset vars???
        setTimeout(() => setLoading(false), 1000)
      }

    })

    // get initial pdb 
    ipcRenderer.on("file-open", (event, /*file,*/ path) => {
      // passing only path
      setLoading(true)
      $router.push({ name: 'Main', params: { /*file: file,*/ path: path } }) 
    });

    // get name of open file and put it into title
    ipcRenderer.on("file-path", (event, msg) => {
      document.title = `${app_name} - ${msg}`
      setProperty('currentFile', msg)
    });

    const createProject = (type) => {
      if(type === 1) ipcRenderer.send("new-project")
      else ipcRenderer.send("new-project-traj")
    }

    return { 
      loadingProject,
      app_name,
      ctrl_cmd,
      createProject
    };
  },
};
</script>

<style>
.green-block {
  background-color: #c2d8cc;
  user-select: none;
}
.superbutton { width: 100%; height: 100%; }
.superbutton span.p-button-icon { font-size: 80px!important; }
.superbutton span.p-button-label { text-align: left; padding-left: 1rem; }
.corner-bg { 
  background-image: url('../assets/logo_opacity.png');
  background-size: 50%;
  background-repeat: no-repeat;
  background-position: center center; 
  opacity: 0.75;
}
.keyboard {
  background:rgb(135, 135, 135);
  color: #fff;
  padding:.1rem .2rem 0 .2rem;
  border-radius: 3px;
}
</style>
