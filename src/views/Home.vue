<template>
  <div class="home">
    <LoaderProject v-if="loadingProject" />
    <div v-else class="relative p-4 border-round font-bold" style="margin: .5vh .5vw; height: 99vh; width: 99vw;">
        <div class="absolute top-0 left-0 font-bold border-round" style="width: 49.25vw; height: 49.25vh">
            <div class="flex align-items-stretch flex-wrap card-container blue-container" style="min-height: 100%">
              <div class="flex align-items-center font-bold text-white border-round " style="width: 100vw;">
                <Button id="btn-new-project" class="p-button-lg superbutton createp text-3xl" @click="createProject(1)">
                  <!--<img alt="logo" src="@/assets/home/new-project.png" />--> <span style="text-align:left;">Create new project</span>
                </Button>
              </div>
              <div class="flex align-items-center font-bold text-white border-rouns" style="width: 100vw;margin-top:.3rem;">
                <Button id="btn-new-trajectory" class="p-button-lg superbutton creatept text-3xl" @click="createProject(2)">
                  <!--<img alt="logo" src="@/assets/home/new-project-traj.png" />--> <span style="text-align:left;">Create new project with trajectory</span>
                </Button>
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
              <div class="col" style="text-align:right">Import template</div>
              <div class="col" style="text-align:left"><span class="keyboard">{{ import_trick }}</span> <span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">I</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create New Preview</div>
              <div class="col" style="text-align:left"><span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">P</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create New Movie</div>
              <div class="col" style="text-align:left"><span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">M</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Create New GIF</div>
              <div class="col" style="text-align:left"><span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">G</span></div>
          </div>
          <div class="grid">
              <div class="col" style="text-align:right">Documentation</div>
              <div class="col" style="text-align:left"><span class="keyboard">{{ ctrl_cmd }}</span> <span class="keyboard">D</span></div>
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
            <div class="col" ><a class="home-link" :href="docs_url" target="_blank">General documentation</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a class="home-link" :href="`${docs_url}en/latest/get-started.html`" target="_blank">Get started with {{ pckg.name }}</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a class="home-link" :href="`${docs_url}en/latest/create-videos.html`" target="_blank">Create a video with {{ pckg.name }}</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a class="home-link" :href="`${docs_url}en/latest/utilities.html#faqs`" target="_blank">FAQs</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a class="home-link" :href="`${web_url}#gallery`" target="_blank">Gallery</a></div>
          </div>
          <div class="grid">
            <div class="col" ><a class="home-link" :href="`${web_url}#tutorials`" target="_blank">Tutorials</a></div>
          </div>
          <div class="text-sm text-black-alpha-40 bg-yellow-200" v-if="new_version" style="position:absolute;bottom:5rem;margin-left:.5rem; padding:1rem!important;">
            New <span style="color:#666;">{{ new_version }}</span> version available! Please <a :href="release_url" target="_blank">Update</a>.
          </div>
          <div class="text-sm text-black-alpha-30" style="position:absolute;bottom:0;padding-left:.5rem;">
            <span class="text-black-alpha-50">v{{ pckg.version }}</span> <i class="fa-solid fa-ellipsis-vertical text-black-alpha-20"></i> {{ pckg.copyright }} 
          </div>
        </div>
        <div class="absolute bottom-0 right-0 **corner-bg" style="width: 49.25vw; height: 49.25vh">
          <div class="flex align-items-stretch flex-wrap card-container " style="min-height: 100%">
              <div class="flex align-items-center font-bold border-round" style="width: 100vw;">
                <Button id="btn-open-project" class="p-button-lg superbutton openp text-3xl" @click="openProject">
                  <!--<img alt="logo" src="@/assets/home/open-project.png" />--> <span style="text-align:left;">Open project</span>
                </Button>
              </div>
              <div class="flex align-items-center font-bold border-round" style="width: 100vw;margin-top:.3rem;">
                <Button id="btn-import-template" class="p-button-lg superbutton importt text-3xl" @click="importTemplate">
                  <!--<img alt="logo" src="@/assets/home/import-template.png" />--> <span style="text-align:left;">Import template</span>
                </Button>
              </div>
              <!--<div class="text-sm text-black-alpha-30" style="position:absolute; bottom:0; left:1.2rem; user-select:none;"></div>-->
          </div>
        </div>
    </div>
  </div>
</template>

<script>
import { inject, ref, computed, onMounted } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import useLabels from '@/modules/structure/useLabels'
import useMeasurements from '@/modules/structure/useMeasurements'
import useTrajectories from '@/modules/ngl/useTrajectories'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
import LoaderProject from '@/components/common/LoaderProject'
import useFlags from '@/modules/common/useFlags'
import useModals from '@/modules/common/useModals'
import commonUtils from '@/modules/utils/common'

export default {
  components: { LoaderProject },
  props: ["closing"],
  setup (props) {

    const { setProperty, getProperty, loading, setLoading, getTimeline, getSettings, setStructureSettings, setSaved, resetStructureSettings } = structureSettings()
    const { getStorage, setStructureStorage, resetStructureStorage } = structureStorage()
    const { resetStructureHistory } = structureHistory()
    const { generateStructure, getDateTime } = commonUtils()
    const { setFlagStatus } = useFlags()
    const { openModal, closeModal, setBlockUI } = useModals()
    const { resetTrajectories } = useTrajectories()
    const { resetLabels } = useLabels()
    const { resetMeasurements } = useMeasurements()
    const { clearRefs } = useEntityRefs()

    const $router = inject('$router')
    const pckg = inject('$package')

    const ipcRenderer = window.ipcRenderer

    const loadingProject = computed(() => loading.value)

    const new_version = ref(null)
    const release_url = ref(null)
    const docs_url = globals.readthedocs
    const web_url = globals.web

    //const fileSaved = computed(() => getProperty('saved') ? '' : '   ●')

    let str_path = ref(null)
    let trj_path = ref(null)

    let ctrl_cmd = ref('')
    let import_trick  =ref('')
    onMounted(async () => {
      // check platform
      var platform = await ipcRenderer.invoke('platform')
      var isMac = platform.isMac
      ctrl_cmd.value = isMac ? '⌘' : 'Ctrl'
      import_trick.value = !isMac ? 'Alt' : '⇧'

      document.title = `${pckg.name}`
      setProperty('projecTitle', `${pckg.name}`)

      if(props.closing) {
        // if I come from closing a project, reset vars???
        setTimeout(() => setLoading(false), 1000)

        //console.warn("RESET")

        setFlagStatus('stageLoaded', false)
        setFlagStatus('timelineLoaded', false)
        setFlagStatus('legendEnabled', false)
        setFlagStatus('rotationsEnabled', false)
        setFlagStatus('letterboxingEnabled', false)
        setFlagStatus('selectingAtom', false)

        resetStructureSettings()
        resetStructureStorage()
        resetStructureHistory()
        resetTrajectories()
        resetLabels()
        resetMeasurements()
        clearRefs()
        //console.warn(str_path.value)
      }

    })

    // get initial pdb 
    ipcRenderer.on("file-open", async (path_structure, /*path_trajectory = null,*/ json = null, template = false) => {

      //ipcRenderer.removeAllListeners("file-open")

      var trj_settings = await ipcRenderer.invoke('is-traj')
      var isTraj = trj_settings.isTraj
      setProperty('isTraj', isTraj)
      trj_path.value = trj_settings.trj_path

      //console.log(path_structure,trj_path.value)

      str_path.value = path_structure
      //console.warn(str_path.value)
      // passing only path
      setLoading(true)

      let isProject = false

      if(json) {
        console.warn("RECEIVING JSOOOOON")
        // do magic here with strutureStorage and structureSettings...
        console.log(json)
        //console.log(json.representations[0].trajectory.status)
        //console.log(json.representations[0].trajectory.settingsFit.range)
        try {
          setStructureSettings(json.settings, json.timeline, json.timelineGroups)
          setStructureStorage(
            json.representations,
            json.storedRepresentations,
            json.representationNames,
            json.transitionNames,
            json.mappedKeyframes,
            json.mappedFrames,
            json.captions,
            json.storedCaptions,
            json.captionNames,
            json.mappedKeyframesC,
            json.mappedFramesC,
            json.timelineGroups)
        } catch(error) {
          console.error(`Could not open project: ${error.message}`)
          window.alert(`Could not open project: ${error.message}`)
          setLoading(false)
          return
        }

        isProject = true

        setTimeout(async () => {
          setSaved(!template)

          if(template) {
            setProperty('lastSaved', `Remember to save your project!`)
          } else {
            var fStat = await ipcRenderer.invoke('file-stat')
            if(fStat) setProperty('lastSaved', `Last saved: ${getDateTime(fStat.mtime)}`)
          }

        }, 100)
      } else {
        isProject = false
        // set to false when new project
        setSaved(false)
        setProperty('lastSaved', `Remember to save your project!`)
      }

      console.log(`isProject is ${isProject}, isTemplate is ${template}`)

      $router.push({ name: 'Main', params: { /*file: file,*/ path: path_structure, isProject: isProject, isTraj: isTraj, isTemplate: template } }) 
    });

    // get name of open file and put it into title
    ipcRenderer.on("file-path", (msg) => {
      document.title = `${pckg.name} - ${msg} ●`
      setProperty('projecTitle', `${pckg.name} - ${msg}`)
      setProperty('currentFile', msg)
    });

    // save file
    ipcRenderer.on("get-project-data", async (type, prj_path) => {

      if(type === 'save-as' || (type === 'save' && !getProperty('saved'))) {

        console.log(`saving project ${type}`)

        const jsonData = generateStructure(getStorage(), getTimeline(), getSettings())
        jsonData.structure = str_path.value.replace(/^.*[\\/]/, '') // only filename
        if(getProperty('isTraj')) jsonData.trajectory = trj_path.value.replace(/^.*[\\/]/, '') // only filename
        jsonData.version = pckg.version // only filename

        // show saving file modal
        var block_ui_status = getProperty('isTraj') ? 'save_file_trj' : 'save_file'
        setBlockUI(block_ui_status, prj_path ? prj_path.replace(/^.*[\\/]/, '') : `.${pckg.name}`)
        openModal('block')

        // hack for title
        jsonData.settings.projecTitle = `${pckg.name} - ${prj_path ? prj_path.replace(/^.*[\\/]/, '') : str_path.value.replace(/^.*[\\/]/, '')}`

        console.log(prj_path, str_path.value, trj_path.value, jsonData, type)
        var prj_created = await ipcRenderer.invoke("save-project", { prj_path: prj_path, str_path: str_path.value, trj_path: trj_path.value, jsonData: jsonData, type: type })

        closeModal('block')

        // if saving failed, the main process already showed an error dialog; leave
        // state untouched so the user can retry rather than mark it saved
        if(prj_created) {
          setProperty('projecTitle', `${pckg.name} - ${prj_path ? prj_path.replace(/^.*[\\/]/, '') : str_path.value.replace(/^.*[\\/]/, '')}`)
          setSaved(true)

          setProperty('lastSaved', `Last saved: ${getDateTime()}`)
        }

      }

    });

    // save template
    ipcRenderer.on("get-template-data", async (temp_path) => {

      const jsonData = generateStructure(getStorage(), getTimeline(), getSettings())
      jsonData.version = pckg.version // only filename
      jsonData.structure = null
      if(getProperty('isTraj')) jsonData.trajectory = null

      // show saving file modal
      setBlockUI('export_template', temp_path ? temp_path.replace(/^.*[\\/]/, '') : `.t${pckg.name}`)
      openModal('block')

      //console.log(temp_path, str_path.value, trj_path.value, jsonData, type)
      var prj_created = await ipcRenderer.invoke("save-template", { temp_path: temp_path, jsonData: jsonData })

      // if saving failed, the main process already showed an error dialog
      closeModal('block')

    });

    ipcRenderer.on("get-saved-status", (type) => {

      console.log(`check saved for ${type}`)

      // TO GET saved STATUS!!!!

      var isSaved = getProperty('saved')

      console.log(`sending saved status: ${isSaved}`)

      ipcRenderer.send(`is-saved-${type}`, { saved: isSaved })

    });

    // BACKGROUND LOG
    ipcRenderer.on("background-log", (log) => {
      console.warn('background log', log)
    })


    ipcRenderer.on("notify-updates", (version) => {
      console.warn('UPDATE TO', version)
      new_version.value = version
      release_url.value = `${globals.repo}releases/tag/${version}`
    })

    const createProject = (type) => {
      if(type === 1) ipcRenderer.send("new-project")
      else ipcRenderer.send("new-project-traj")
    }

    const openProject = () => {
      ipcRenderer.send("open-project")
    }

    const importTemplate = () => {
      ipcRenderer.send("import-template")
    }


    return { 
      loadingProject,
      pckg,
      ctrl_cmd, import_trick,
      createProject,
      openProject, importTemplate,
      new_version, release_url, docs_url, web_url
    };
  },
};
</script>

<style>
.green-block {
  background-color: #e5ede8;
  user-select: none;
}
.superbutton { 
  font-family: Avenir!important; 
  width: 100%; 
  height: 100%; 
  font-weight:500!important; 
  text-align: left; 
  color: #6b9080a6!important;
  background-color:#fff!important; 
  border-color: #6b90804d!important;
  background-size: 5rem!important;
  background-repeat: no-repeat!important;
  background-position: 1rem center!important; 
  padding-left: 7rem!important;
  /*background:#6b9080!important; border-color: #6b9080!important;*/ 
}
.superbutton.createp { background-image: url('../assets/home/new-project-green.png')!important; }
.superbutton.creatept { background-image: url('../assets/home/new-project-traj-green.png')!important; }
.superbutton.openp { background-image: url('../assets/home/open-project-green.png')!important; }
.superbutton.importt { background-image: url('../assets/home/import-template-green.png')!important; }
.superbutton:hover { 
  background:#8aa596!important; 
  border-color: #8aa596!important; color:#fff!important; 
  background-size: 5rem!important;
  background-repeat: no-repeat!important;
  background-position: 1rem center!important; 
}
.superbutton.createp:hover { background-image: url('../assets/home/new-project-white.png')!important; }
.superbutton.creatept:hover { background-image: url('../assets/home/new-project-traj-white.png')!important; }
.superbutton.openp:hover { background-image: url('../assets/home/open-project-white.png')!important; }
.superbutton.importt:hover { background-image: url('../assets/home/import-template-white.png')!important; }
/*.superbutton50 { width: 100%; height: 50%; }*/
.superbutton img { width:5rem; margin-right: 1rem;}
.superbutton span.p-button-icon/*, .superbutton50 span.p-button-icon*/ { font-size: 80px!important; }
.superbutton span.p-button-label/*, .superbutton50 span.p-button-label*/ { text-align: left; padding-left: 1rem; }
/*.corner-bg { 
  background-image: url('../assets/logo_white.png');
  background-size: 25%;
  background-repeat: no-repeat;
  background-position: right bottom; 
  opacity: 1;
}*/
.keyboard {
  background:rgb(135, 135, 135);
  color: #fff;
  padding:.2rem .2rem 0 .2rem;
  border-radius: 3px;
  min-width:2rem;
}
.home-link { color: var(--home-link); }
.home-link:hover { color: var(--common-grey);}
</style>
