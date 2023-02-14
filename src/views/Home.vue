<template>
  <div class="home">
    <LoaderProject v-if="loadingProject" />
    <div v-else class="relative p-4 border-round font-bold" style="margin: .5vh .5vw; height: 99vh; width: 99vw;">
        <div class="absolute top-0 left-0 font-bold border-round" style="width: 49.25vw; height: 49.25vh">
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
              <div class="col" style="text-align:right">Create HD Video</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">V</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create Fast Video</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">V</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create animated GIF</div>
              <div class="col" style="text-align:left"><span class="keyboard">⇧</span> <span class="keyboard">G</span></div>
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
        <div class="absolute bottom-0 left-0 green-block p-4 font-bold border-round" style="width: 49.25vw; height: 49.25vh; text-align:left">
          <div class="grid">
            <div class="col text-black-alpha-40 text-xl">Help</div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">General documentation</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">Get started with {{ pckg.name }}</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a href="#" target="_blank">Create a video with {{ pckg.name }}</a></div>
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
          <div class="text-sm text-black-alpha-40" style="position:absolute;bottom:0;">
            {{ pckg.copyright }}
          </div>
        </div>
        <div class="absolute bottom-0 right-0 corner-bg" style="width: 49.25vw; height: 49.25vh">
          <div class="flex align-items-stretch flex-wrap card-container " style="min-height: 100%">
              <div class="flex align-items-center font-bold border-round" style="width: 100vw;height:25vh;">
                <Button label="Open project" icon="fa-solid fa-folder-open" class="p-button-lg superbutton text-3xl" @click="openProject" />
              </div>
              <div class="text-sm text-black-alpha-30" style="position:absolute; bottom:0; left:1.2rem; user-select:none;">v{{ pckg.version }} ({{ pckg.versionName }})</div>
          </div>
        </div>
    </div>
  </div>
</template>

<script>
import { inject, ref, computed, onMounted } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import LoaderProject from '@/components/common/LoaderProject'
export default {
  components: { LoaderProject },
  props: ["closing"],
  setup (props) {

    const { setProperty, getProperty, loading, setLoading, getTimeline, getSettings, setStructureSettings, setSaved } = structureSettings()
    const { getStorage, setStructureStorage } = structureStorage()

    const $router = inject('$router')
    const pckg = inject('$package')

    const ipcRenderer = window.ipcRenderer

    const loadingProject = computed(() => loading.value)

    //const fileSaved = computed(() => getProperty('saved') ? '' : '   ●')

    let str_path = null

    let ctrl_cmd = ref('')
    onMounted(async () => {
      // check platform
      var isMac = await ipcRenderer.invoke('platform')
      ctrl_cmd.value = isMac ? '⌘' : 'Ctrl'

      document.title = `${pckg.name}`
      setProperty('projecTitle', `${pckg.name}`)

      if(props.closing) {
        // if I come from closing a project, reset vars???
        setTimeout(() => setLoading(false), 1000)
      }

    })

    // get initial pdb 
    ipcRenderer.on("file-open", (path_structure, json = null) => {
      str_path = path_structure
      // passing only path
      setLoading(true)

      let isProject = false

      if(json) {
        console.warn("RECEIVING JSOOOOON")
        // do magic here with strutureStorage and structureSettings...
        console.log(json)
        setStructureSettings(json.settings, json.timeline, json.timelineGroups)
        setStructureStorage(
          json.representations, 
          json.storedRepresentations, 
          json.representationNames, 
          json.mappedKeyframes, 
          json.mappedFrames, 
          json.captions,
          json.storedCaptions,
          json.captionNames,
          json.mappedKeyframesC,
          json.mappedFramesC,
          json.timelineGroups)

        isProject = true

        setTimeout(() => {
          setSaved(true)
        }, 100)
      }

      $router.push({ name: 'Main', params: { /*file: file,*/ path: path_structure, isProject: isProject } }) 
    });

    // get name of open file and put it into title
    ipcRenderer.on("file-path", (msg) => {
      document.title = `${pckg.name} - ${msg} ●`
      setProperty('projecTitle', `${pckg.name} - ${msg}`)
      setProperty('currentFile', msg)
    });

    // save file
    ipcRenderer.on("get-project-data", (type, prj_path) => {

      if(!getProperty('saved')) {

        // TODO: TRAJECTORIES????
        const storage = getStorage()
        var jsonData = {
          structure: str_path.replace(/^.*[\\/]/, ''), // only filename
          representations: JSON.parse(JSON.stringify(storage.representations)), // convert storage object into plain old JS object (to avoid error sending through ipc)
          storedRepresentations: JSON.parse(JSON.stringify(storage.storedRepresentations)),
          representationNames: JSON.parse(JSON.stringify(storage.representationNames)),
          mappedKeyframes: JSON.parse(JSON.stringify(storage.mappedKeyframes)),
          mappedFrames: JSON.parse(JSON.stringify(storage.mappedFrames)),
          captions: JSON.parse(JSON.stringify(storage.captions)),
          storedCaptions: JSON.parse(JSON.stringify(storage.storedCaptions)),
          captionNames: JSON.parse(JSON.stringify(storage.captionNames)),
          mappedKeyframesC: JSON.parse(JSON.stringify(storage.mappedKeyframesC)),
          mappedFramesC: JSON.parse(JSON.stringify(storage.mappedFramesC)),
          timelineGroups: JSON.parse(JSON.stringify(storage.timelineGroups)),
          timeline: JSON.parse(JSON.stringify(getTimeline())), // convert timeline object into plain old JS object (to avoid error sending through ipc)
          settings: JSON.parse(JSON.stringify(getSettings())) // convert settings object into plain old JS object (to avoid error sending through ipc)
        }

        console.log(prj_path, str_path, jsonData, type)
        ipcRenderer.send("save-project", { prj_path: prj_path, str_path: str_path, jsonData: jsonData, type: type })

        setProperty('projecTitle', `${pckg.name} - ${prj_path.replace(/^.*[\\/]/, '')}`)
        setSaved(true)
      
      }

    });

    ipcRenderer.on("get-saved-status", (type) => {

      console.log(`check saved for ${type}`)

      // TO GET saved STATUS!!!!

      var isSaved = getProperty('saved')

      console.log(`sending saved status: ${isSaved}`)

      ipcRenderer.send(`is-saved-${type}`, { saved: isSaved })

    });

    const createProject = (type) => {
      if(type === 1) ipcRenderer.send("new-project")
      else ipcRenderer.send("new-project-traj")
    }

    const openProject = () => {
      ipcRenderer.send("open-project")
    }


    return { 
      loadingProject,
      pckg,
      ctrl_cmd,
      createProject,
      openProject
    };
  },
};
</script>

<style>
.green-block {
  background-color: #c2d8cc;
  user-select: none;
}
.superbutton { font-family: Avenir!important; width: 100%; height: 100%; font-weight:500!important; }
/*.superbutton50 { width: 100%; height: 50%; }*/
.superbutton span.p-button-icon/*, .superbutton50 span.p-button-icon*/ { font-size: 80px!important; }
.superbutton span.p-button-label/*, .superbutton50 span.p-button-label*/ { text-align: left; padding-left: 1rem; }
.corner-bg { 
  background-image: url('../assets/logo_opacity.png');
  background-size: 35%;
  background-repeat: no-repeat;
  background-position: right bottom; 
  opacity: 1;
}
.keyboard {
  background:rgb(135, 135, 135);
  color: #fff;
  padding:.2rem .2rem 0 .2rem;
  border-radius: 3px;
}
</style>
