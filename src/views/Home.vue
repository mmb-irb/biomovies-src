<template>
  <!-- Start screen: a still picture of the editor (empty stage, controls and timeline) behind a dialog with what
       used to be the Home page. Nothing in the editor can be used until a structure is loaded (the real editor,
       Main.vue, only mounts then). -->
  <div class="home">
    <LoaderProject v-if="loadingProject" :isTraj="loadingTraj" :message="closingProject ? 'Closing project…' : commandMessage" :hideNote="closingProject || !!commandMessage" />
    <template v-else>
      <EditorBackdrop />

      <div class="ss-dialog">
        <StartBanner />

        <div class="ss-columns">
          <div class="ss-col">
            <div class="ss-title">New</div>
            <a id="btn-new-project" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="createProject(1)">
              <i class="fa-solid fa-file-circle-plus"></i><span>New project</span>
              <span class="ss-keys">⇧{{ ctrl_cmd }}N</span>
            </a>
            <a id="btn-new-trajectory" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="createProject(2)">
              <i class="fa-solid fa-film"></i><span>New project with trajectory</span>
              <span class="ss-keys">⇧{{ ctrl_cmd }}T</span>
            </a>
            <a id="btn-new-code" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="toggleCodeForm">
              <i class="fa-solid fa-cloud-arrow-down"></i><span>New project from structure code</span>
              <span class="ss-keys">⇧{{ ctrl_cmd }}P</span>
            </a>
            <form v-if="codeForm.open" class="ss-code" @submit.prevent="openCode">
              <div class="ss-code-row">
                <input ref="codeInput" v-model="codeForm.code" maxlength="40" placeholder="e.g. 2ci2, AF-P69905-F1, P69905" spellcheck="false" :disabled="codeForm.busy || mdpositBusy" />
                <button type="submit" :disabled="codeForm.busy || mdpositBusy || codeForm.code.trim().length < 4">{{ codeForm.busy ? 'Downloading…' : 'Open' }}</button>
              </div>
              <!-- a PDB entry is shown as deposited unless this is ticked (settings.assembly) -->
              <label class="ss-code-check" title="A PDB entry's biological assembly (e.g. the dimer of 6LU7) instead of the structure as deposited. AlphaFold models have none.">
                <input type="checkbox" v-model="codeForm.assembly" :disabled="codeForm.busy || mdpositBusy" />Biological assembly
              </label>
              <div v-if="codeForm.error" class="ss-code-error">{{ codeForm.error }}</div>
              <div v-else class="ss-code-note">A PDB ID (from the PDBe), an AlphaFold DB ID or a UniProt accession (its AlphaFold model), in mmCIF.</div>
            </form>
            <a id="btn-new-mdposit" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="toggleMdposit">
              <i class="fa-solid fa-database"></i><span>New project from MDposit</span>
              <span class="ss-keys">⇧{{ ctrl_cmd }}M</span>
            </a>
            <MdpositForm v-if="mdpositOpen" class="ss-mdposit" mode="project" @busy="mdpositBusy = $event" />
            <a id="btn-import-template" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="importTemplate">
              <i class="fa-solid fa-file-import"></i><span>Import template</span>
              <span class="ss-keys">{{ import_trick }}{{ ctrl_cmd }}I</span>
            </a>

            <div class="ss-title">Open</div>
            <a id="btn-open-project" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="openProject">
              <i class="fa-solid fa-folder-open"></i><span>Open project…</span>
              <span class="ss-keys">⇧{{ ctrl_cmd }}O</span>
            </a>
          </div>

          <div class="ss-col">
            <div class="ss-title">Recent projects</div>
            <a v-for="item in recent" :key="item.path" :class="['ss-item', { 'ss-disabled': startBusy }]" :title="item.path" @click="openRecent(item.path)">
              <i class="fa-regular fa-file"></i><span class="ss-ellipsis">{{ item.name }}</span>
            </a>
            <div v-if="!recent.length" class="ss-empty">No recent projects yet</div>

            <div class="ss-title">Help</div>
            <a class="ss-item" :href="docs_url" target="_blank"><i class="fa-solid fa-book"></i><span>Documentation</span></a>
            <a class="ss-item" :href="`${docs_url}en/latest/get-started.html`" target="_blank"><i class="fa-solid fa-play"></i><span>Get started</span></a>
            <a class="ss-item" :href="`${docs_url}en/latest/create-videos.html`" target="_blank"><i class="fa-solid fa-video"></i><span>Create a video</span></a>
            <a class="ss-item" :href="`${web_url}#tutorials`" target="_blank"><i class="fa-solid fa-graduation-cap"></i><span>Tutorials</span></a>
            <a class="ss-item" :href="`${web_url}#gallery`" target="_blank"><i class="fa-solid fa-images"></i><span>Gallery</span></a>
          </div>
        </div>

        <div v-if="new_version" class="ss-update">
          New version <strong>{{ new_version }}</strong> available. <a :href="release_url" target="_blank">Update</a>
        </div>
        <div class="ss-footer">{{ pckg.copyright }}</div>
      </div>
    </template>
  </div>
</template>

<script>
import { inject, ref, reactive, computed, onMounted, nextTick } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import LoaderProject from '@/components/common/LoaderProject'
import EditorBackdrop from '@/components/common/EditorBackdrop'
import StartBanner from '@/components/common/StartBanner'
import MdpositForm from '@/components/common/MdpositForm'
import useFlags from '@/modules/common/useFlags'
import useModals from '@/modules/common/useModals'
import commonUtils from '@/modules/utils/common'
import projectMigrations from '@/modules/structure/projectMigrations'
import { projectOpening } from '@/modules/commands/projectOpening'

export default {
  components: { LoaderProject, EditorBackdrop, StartBanner, MdpositForm },
  props: ["closing"],
  setup (props) {

    const { setProperty, getProperty, loading, setLoading, getTimeline, getSettings, setStructureSettings, setSaved, resetStructureSettings } = structureSettings()
    const { getStorage, setStructureStorage, resetStructureStorage } = structureStorage()
    const { runMigrations } = projectMigrations()
    const { resetStructureHistory } = structureHistory()
    const { generateStructure, getDateTime } = commonUtils()
    const { setFlagStatus } = useFlags()
    const { openModal, closeModal, setBlockUI } = useModals()

    const $router = inject('$router')
    const pckg = inject('$package')

    const ipcRenderer = window.ipcRenderer

    // also while the createProject command downloads a structure (commands/projectOpening.js): what it does then
    const commandMessage = computed(() => projectOpening.message)
    const loadingProject = computed(() => loading.value || !!commandMessage.value)
    // the loader mentions the trajectory as soon as the file chosen comes with one
    const loadingTraj = computed(() => String(!!getProperty('isTraj')))
    // true for the short wait after a project is closed (see onMounted)
    const closingProject = ref(!!props.closing)

    const new_version = ref(null)
    const release_url = ref(null)
    const docs_url = globals.readthedocs
    const web_url = globals.web

    //const fileSaved = computed(() => getProperty('saved') ? '' : '   ●')

    let str_path = ref(null)
    let trj_path = ref(null)

    // new project from a structure code (PDB ID, AlphaFold DB ID, UniProt accession): the code is typed here, the main
    // process checks it and downloads the structure (main-process/structure-code.js) and,
    // when it works, opens it like a structure chosen in "New project" ('file-open')
    const codeForm = reactive({ open: false, code: '', assembly: false, busy: false, error: null })
    const codeInput = ref(null)
    const toggleCodeForm = async (forceOpen = false) => {
      if(startBusy.value) return
      codeForm.open = forceOpen === true ? true : !codeForm.open
      codeForm.error = null
      if(codeForm.open) {
        await nextTick()
        codeInput.value?.focus()
      }
    }
    const openCode = async () => {
      if(codeForm.busy) return
      codeForm.busy = true
      codeForm.error = null
      const result = await ipcRenderer.invoke('new-project-code', { code: codeForm.code, assembly: codeForm.assembly })
      codeForm.busy = false
      if(result && result.error) codeForm.error = result.error
      else codeForm.open = false
    }
    // Project > New Project from Structure Code (menu)
    ipcRenderer.on('show-code-form', () => toggleCodeForm(true))

    // new project from an MDposit simulation (structure + trajectory): components/common/MdpositForm.vue
    const mdpositOpen = ref(false)
    // while a download prepares a new project (MDposit, structure code), nothing else may start one (the Help links stay)
    const mdpositBusy = ref(false)
    const startBusy = computed(() => mdpositBusy.value || codeForm.busy)
    // File > New Project from MDposit (menu)
    const toggleMdposit = () => { if(!startBusy.value) mdpositOpen.value = !mdpositOpen.value }
    ipcRenderer.on('show-mdposit-form', () => { if(!startBusy.value) mdpositOpen.value = true })

    // recent projects (main-process/recent.js)
    const recent = ref([])
    const openRecent = (filePath) => { if(!startBusy.value) ipcRenderer.send('open-recent', filePath) }

    let ctrl_cmd = ref('')
    let import_trick  =ref('')
    onMounted(async () => {
      // check platform
      var platform = await ipcRenderer.invoke('platform')
      var isMac = platform.isMac
      ctrl_cmd.value = isMac ? '⌘' : 'Ctrl+'
      recent.value = await ipcRenderer.invoke('get-recent') || []
      // the main process may be waiting for this to send a project to open (background.js ensureMainWindow)
      ipcRenderer.send('start-screen-ready')
      import_trick.value = !isMac ? 'Alt+' : '⇧'

      document.title = `${pckg.name}`
      setProperty('projecTitle', `${pckg.name}`)

      if(props.closing) {
        // if I come from closing a project, reset vars???
        setTimeout(() => {
          setLoading(false)
          closingProject.value = false
        }, 1000)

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
        //console.warn(str_path.value)
      }

    })

    // get initial pdb 
    // `options` of a new project: { assembly } (background.js startNewProject); a project or a template has its own
    ipcRenderer.on("file-open", async (path_structure, /*path_trajectory = null,*/ json = null, template = false, options = null) => {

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
        // files from older 0.x versions are brought up to date first (shape-gated, no-op when not needed)
        json = runMigrations(json)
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
            json.timelineGroups,
            json.entityCounter)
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
        // as deposited, unless the biological assembly was asked for
        setProperty('assembly', !!options?.assembly)
        // set to false when new project
        setSaved(false)
        setProperty('lastSaved', `Remember to save your project!`)
      }

      console.log(`isProject is ${isProject}, isTemplate is ${template}`)

      $router.push({ name: 'Main', params: { /*file: file,*/ path: path_structure, isProject: isProject, isTraj: isTraj, isTemplate: template } }) 
    });

    // Project > Load Trajectory: the trajectory saved with the project from now on
    ipcRenderer.on("attach-trajectory", (path_trajectory) => {
      trj_path.value = path_trajectory
    })
    // Project > Remove Trajectory
    ipcRenderer.on("detach-trajectory", () => {
      trj_path.value = null
    })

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
      if(startBusy.value) return
      if(type === 1) ipcRenderer.send("new-project")
      else ipcRenderer.send("new-project-traj")
    }

    const openProject = () => {
      if(startBusy.value) return
      ipcRenderer.send("open-project")
    }

    const importTemplate = () => {
      if(startBusy.value) return
      ipcRenderer.send("import-template")
    }


    return { 
      loadingProject, loadingTraj, closingProject, commandMessage,
      pckg,
      ctrl_cmd, import_trick,
      recent, openRecent,
      codeForm, codeInput, toggleCodeForm, openCode,
      mdpositOpen, mdpositBusy, startBusy, toggleMdposit,
      createProject,
      openProject, importTemplate,
      new_version, release_url, docs_url, web_url
    };
  },
};
</script>

<style>
.home { position: absolute; inset: 0; overflow: hidden; user-select: none; }


.ss-columns { display: flex; gap: 24px; padding: 18px 26px 10px; }
.ss-col { flex: 1; min-width: 0; }
.ss-title { font-size: 12px; text-transform: uppercase; letter-spacing: .8px; color: #8a8a8d; margin: 10px 0 6px; }
.ss-col .ss-title:first-child { margin-top: 0; }
.ss-item { display: flex; align-items: center; gap: 10px; padding: 5px 8px; margin: 0 -8px; border-radius: 4px; color: #d6d6d6; text-decoration: none; cursor: pointer; }
.ss-item:hover { background: #4c6b5e; color: #fff; }
.ss-item.ss-disabled { opacity: .4; pointer-events: none; }
.ss-item i { width: 18px; text-align: center; color: #8aa596; }
.ss-item:hover i { color: #fff; }
.ss-item span:first-of-type { flex: 1; }
.ss-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ss-keys { flex: 0 0 auto !important; font-size: 12px; color: #8a8a8d; }
.ss-code { margin: 2px 0 8px 28px; }
.ss-code-row { display: flex; gap: 6px; }
.ss-code input { flex: 1; min-width: 0; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; color: #e6e6e6; padding: 5px 8px; font-size: 14px; text-transform: uppercase; }
.ss-code input::placeholder { text-transform: none; color: #6a6a6d; }
.ss-code input:focus { outline: none; border-color: #8aa596; }
.ss-code button { background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: 5px 12px; cursor: pointer; }
.ss-code button:disabled { opacity: .5; cursor: default; }
.ss-code-check { display: flex; align-items: center; gap: 6px; width: fit-content; margin-top: 7px; font-size: 13px; color: #b8b8bb; cursor: pointer; user-select: none; }
.ss-code .ss-code-check input { flex: none; width: 14px; height: 14px; margin: 0; padding: 0; accent-color: #4c6b5e; cursor: pointer; }
.ss-code-error { margin-top: 5px; font-size: 12px; color: #e8a0a0; }
.ss-code-note { margin-top: 5px; font-size: 12px; color: #77777a; }
.ss-mdposit { margin: 2px 0 8px 28px; }
.ss-empty { color: #77777a; font-style: italic; padding: 5px 0; }
.ss-update { margin: 4px 26px 0; padding: 8px 12px; background: #4a4520; color: #f1e7a8; border-radius: 4px; font-size: 13px; }
.ss-update a { color: #fff; }
.ss-footer { padding: 12px 26px 16px; font-size: 11px; color: #77777a; }
</style>
