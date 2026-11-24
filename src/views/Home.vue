<template>
  <!-- Start screen: a still picture of the editor (empty stage, controls and timeline) behind a dialog with what
       used to be the Home page. Nothing in the editor can be used until a structure is loaded (the real editor,
       Main.vue, only mounts then). -->
  <div :class="['home', { 'ss-with-assistant': assistantPanel.startOpen && !loadingProject }]">
    <LoaderProject v-if="loadingProject" :isTraj="loadingTraj" :message="closingProject ? 'Closing project…' : commandMessage" :hideNote="closingProject || !!commandMessage" />
    <template v-else>
      <EditorBackdrop />

      <div class="ss-dialog">
        <StartBanner />

        <div class="ss-columns">
          <div :class="['ss-col', { 'ss-col-template': template.name }]">
            <!-- a template chosen (New project from template: the templates window, main-process/templateImport.js): the
                 column asks for its structure from the two sources that fit it (roadmap items 27 and 28) -->
            <template v-if="template.name">
              <div class="ss-title">{{ template.script ? 'Script' : 'Template' }}</div>
              <div class="ss-template" :title="template.name"><i :class="template.script ? 'fa-solid fa-scroll' : template.builtin ? 'fa-solid fa-shapes' : 'fa-solid fa-file-import'"></i><span class="ss-ellipsis">{{ template.name }}</span></div>
              <!-- a script whose files are not there any more (commands/scriptSource.js): which, and what can replace them -->
              <div v-if="template.script" class="ss-template-prompt"><i class="fa-solid fa-hand-point-down"></i><span>{{ scriptPrompt }}</span></div>
              <div v-else class="ss-template-prompt"><i class="fa-solid fa-hand-point-down"></i><span>{{ template.trajectory ? 'Now choose the structure and its trajectory to use with this template: files on this computer, or a simulation from MDposit.' : 'Now choose the structure to use with this template: a file on this computer, or a structure code to download.' }}</span></div>
              <div v-if="template.error" class="ss-template-error">{{ template.error }}</div>
            </template>
            <div v-else class="ss-title">New</div>
            <a v-if="!template.name" id="btn-new-project" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="createProject(1)">
              <i class="fa-solid fa-file-circle-plus"></i><span>New project</span>
              <span class="ss-keys">{{ keys(['shift'], 'N') }}</span>
            </a>
            <a v-else-if="!template.trajectory" id="btn-template-file" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="templateFiles">
              <i class="fa-solid fa-file-circle-plus"></i><span>Structure file…</span>
            </a>
            <a v-if="!template.name" id="btn-new-trajectory" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="createProject(2)">
              <i class="fa-solid fa-film"></i><span>New project with trajectory</span>
              <span class="ss-keys">{{ keys(['shift'], 'T') }}</span>
            </a>
            <a v-else-if="template.trajectory" id="btn-template-files" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="templateFiles">
              <i class="fa-solid fa-film"></i><span>Structure and trajectory files…</span>
            </a>
            <a v-if="!template.name || !template.trajectory" id="btn-new-code" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="toggleCodeForm">
              <i class="fa-solid fa-cloud-arrow-down"></i><span>{{ template.name ? 'Structure code (PDBe, AlphaFold DB)' : 'New project from structure code' }}</span>
              <span v-if="!template.name" class="ss-keys">{{ keys(['shift'], 'P') }}</span>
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
            <a v-if="!template.name || template.trajectory" id="btn-new-mdposit" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="toggleMdposit">
              <i class="fa-solid fa-database"></i><span>{{ template.name ? 'MDposit simulation' : 'New project from MDposit' }}</span>
              <span v-if="!template.name" class="ss-keys">{{ keys(['shift'], 'M') }}</span>
            </a>
            <MdpositForm v-if="mdpositOpen" class="ss-mdposit" :template="!!template.name" :choose="template.script ? chooseMdposit : null" @busy="mdpositBusy = $event" />
            <div v-if="template.trajectory && !template.builtin && !template.script" class="ss-template-note">If the trajectory has a different number of frames from the one the template was made with, the clips' frames are fitted to it.</div>
            <a v-if="!template.name" id="btn-import-template" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="importTemplate">
              <i class="fa-solid fa-shapes"></i><span>New project from template</span>
              <span class="ss-keys">{{ keys(isMac ? ['shift'] : ['alt'], 'I') }}</span>
            </a>
            <!-- the in-app assistant's panel beside this dialog (roadmap item 9, part 4): a request creates the project -->
            <a v-if="!template.name" id="btn-new-assistant" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="openAssistant">
              <i class="fa-solid fa-wand-magic-sparkles"></i><span>New project with the assistant</span>
              <span class="ss-keys">{{ keys([], 'L') }}</span>
            </a>
            <a v-else id="btn-template-back" :class="['ss-item', { 'ss-disabled': newBusy }]" @click="templateBack">
              <i class="fa-solid fa-arrow-left"></i><span>Back</span>
            </a>

            <div v-if="!template.name" class="ss-title">Open</div>
            <a v-if="!template.name" id="btn-open-project" :class="['ss-item', { 'ss-disabled': startBusy }]" @click="openProject">
              <i class="fa-solid fa-folder-open"></i><span>Open project…</span>
              <span class="ss-keys">{{ keys(['shift'], 'O') }}</span>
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
            <!-- guided tours inside the app (roadmap item 48, ModalTours.vue) -->
            <a id="btn-tours" class="ss-item" @click="openTours"><i class="fa-solid fa-route"></i><span>Tours</span></a>
            <a class="ss-item" :href="`${web_url}#tutorials`" target="_blank"><i class="fa-solid fa-graduation-cap"></i><span>Tutorials</span></a>
            <a class="ss-item" :href="`${web_url}#gallery`" target="_blank"><i class="fa-solid fa-images"></i><span>Gallery</span></a>
          </div>
        </div>

        <!-- a newer release (main-process/updates.js): the update window -->
        <div v-if="update.release" class="ss-update">
          New version <strong>{{ update.release.version }}</strong> available. <a href="#" @click.prevent="openUpdateWindow">Update</a>
        </div>
        <div class="ss-footer">{{ pckg.copyright }}</div>
      </div>
      <AssistantPanel v-if="assistantPanel.startOpen" start class="ss-assistant-panel" @close="assistantPanel.startOpen = false" />
    </template>
  </div>
</template>

<script>
import { shortcutKeys } from '@/modules/common/shortcutKeys'
import { inject, ref, reactive, computed, onMounted, nextTick, watch } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import LoaderProject from '@/components/common/LoaderProject'
import EditorBackdrop from '@/components/common/EditorBackdrop'
import StartBanner from '@/components/common/StartBanner'
import AssistantPanel from '@/components/common/AssistantPanel'
import { assistantPanel, openAssistantPanel } from '@/modules/assistant/assistantPanel'
import MdpositForm from '@/components/common/MdpositForm'
import useFlags from '@/modules/common/useFlags'
import useModals from '@/modules/common/useModals'
import commonUtils from '@/modules/utils/common'
import projectMigrations from '@/modules/structure/projectMigrations'
import { projectOpening } from '@/modules/commands/projectOpening'
import { scriptSource, clearScriptSource, missingText } from '@/modules/commands/scriptSource'
import { runScriptWithSource } from '@/modules/commands/runner'
import { showTours, startTour, endTour, tour } from '@/modules/tours/tourEngine'
import { runTemplate } from '@/modules/templates/templateRun'
import { projectFiles } from '@/modules/templates/templateWindow'
import { updateState, openUpdateWindow } from '@/modules/common/updates'
import { clearRepresentationClipboard } from '@/modules/representations/representationClipboard'
import { clearExportRange } from '@/modules/videos/exportRange'
import { forgetStageWindow } from '@/modules/structure/stageWindowState'

export default {
  components: { LoaderProject, EditorBackdrop, StartBanner, MdpositForm, AssistantPanel },
  props: ["closing"],
  setup (props) {

    const { setProperty, getProperty, loading, setLoading, getTimeline, getSettings, setStructureSettings, setSaved, resetStructureSettings } = structureSettings()
    const { getStorage, setStructureStorage, resetStructureStorage, repairKeyframeMaps } = structureStorage()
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

    const update = updateState
    const docs_url = globals.readthedocs
    const web_url = globals.web

    //const fileSaved = computed(() => getProperty('saved') ? '' : '   ●')

    let str_path = ref(null)
    let trj_path = ref(null)

    // New project from template (the templates window, main-process/templateImport.js): the template chosen, ready-made
    // (`builtin`) or a file, waits for its structure, from the sources that fit it (a structure template: a file, a
    // structure code; a trajectory template: the files, MDposit)
    const template = reactive({ name: null, trajectory: false, builtin: false, busy: false, error: null, script: false })
    const showTemplate = (chosen) => {
      Object.assign(template, { name: chosen ? chosen.name : null, trajectory: !!chosen?.trajectory, builtin: !!chosen?.builtin, busy: false, error: null, script: !!chosen?.script })
      codeForm.open = false
      codeForm.error = null
      mdpositOpen.value = false
    }
    ipcRenderer.on('template-chosen', showTemplate)
    // the structure file, or the structure and trajectory files, chosen in a dialog
    const templateFiles = async () => {
      if(newBusy.value) return
      if(template.script) {
        // nothing when the dialog is closed (or the two files are not a structure and its trajectory)
        const files = await ipcRenderer.invoke('script-choose-files', { trajectory: template.trajectory })
        if(files) runScriptSource({ file: files.structure, ...(files.trajectory ? { trajectory: files.trajectory } : scriptSource.assembly ? { assembly: true } : {}) })
        return
      }
      template.busy = true
      template.error = null
      const result = await ipcRenderer.invoke('template-source', { kind: 'files' })
      template.busy = false
      if(result && result.error) template.error = result.error
    }
    const templateBack = () => {
      if(newBusy.value) return
      if(template.script) clearScriptSource()
      else ipcRenderer.send('template-cancel')
      showTemplate(null)
    }

    // Run Script of a script whose files are not there any more (commands/scriptSource.js): asked here as a template's
    // structure is; what is chosen replaces the script's source and the script runs (runner.js runScriptWithSource)
    const scriptPrompt = computed(() => `${missingText(scriptSource.missing).replace(/^the/, 'The')} ${scriptSource.missing.length > 1 ? 'were' : 'was'} not found. Choose ${scriptSource.trajectory ? 'the structure and its trajectory to use instead: files on this computer, or a simulation from MDposit' : 'the structure to use instead: a file on this computer, or a structure code to download'}.`)
    watch(() => scriptSource.name, (name) => {
      if(name) {
        showTemplate({ name, trajectory: scriptSource.trajectory, script: true })
        // the biological assembly as the script asked, for a code too
        codeForm.assembly = scriptSource.assembly
      }
      else if(template.script) showTemplate(null)
    }, { immediate: true })
    const runScriptSource = (source) => {
      showTemplate(null)
      runScriptWithSource(source)
    }
    const chooseMdposit = async (mdposit) => {
      runScriptSource({ mdposit })
      return { ok: true }
    }

    // new project from a structure code (PDB ID, AlphaFold DB ID, UniProt accession): the code is typed here, the main
    // process checks it and downloads the structure (main-process/structure-code.js) and,
    // when it works, opens it like a structure chosen in "New project" ('file-open')
    const codeForm = reactive({ open: false, code: '', assembly: false, busy: false, error: null })
    const codeInput = ref(null)
    const toggleCodeForm = async (forceOpen = false) => {
      if(newBusy.value || (forceOpen === true && template.name)) return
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
      if(template.script) {
        codeForm.busy = false
        codeForm.open = false
        runScriptSource({ code: codeForm.code.trim(), assembly: codeForm.assembly })
        return
      }
      const result = template.name
        ? await ipcRenderer.invoke('template-source', { kind: 'code', code: codeForm.code, assembly: codeForm.assembly })
        : await ipcRenderer.invoke('new-project-code', { code: codeForm.code, assembly: codeForm.assembly })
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
    // the New column's sources (also a template's); a template waiting for its structure leaves only them
    const newBusy = computed(() => mdpositBusy.value || codeForm.busy || template.busy)
    const startBusy = computed(() => newBusy.value || !!template.name)
    // File > New Project from MDposit (menu)
    const toggleMdposit = () => { if(!newBusy.value) mdpositOpen.value = !mdpositOpen.value }
    ipcRenderer.on('show-mdposit-form', () => { if(!startBusy.value) mdpositOpen.value = true })

    // recent projects (main-process/recent.js)
    const recent = ref([])
    const openRecent = (filePath) => { if(!startBusy.value) ipcRenderer.send('open-recent', filePath) }

    // a menu shortcut as each system writes it (common/shortcutKeys.js); nothing until the system is known
    const isMac = ref(null)
    const keys = (mods, key) => isMac.value === null ? '' : shortcutKeys(mods, key, isMac.value)
    onMounted(async () => {
      // check platform
      var platform = await ipcRenderer.invoke('platform')
      isMac.value = !!platform.isMac
      recent.value = await ipcRenderer.invoke('get-recent') || []
      // a template chosen before the window was opened again (macOS)
      const pendingTemplate = await ipcRenderer.invoke('template-pending')
      if(pendingTemplate) showTemplate(pendingTemplate)
      // the main process may be waiting for this to send a project to open (background.js ensureMainWindow)
      ipcRenderer.send('start-screen-ready')

      document.title = `${pckg.name}`
      setProperty('projecTitle', `${pckg.name}`)

      if(props.closing) {
        // if I come from closing a project, reset vars???
        setTimeout(() => {
          // a project opened meanwhile (Apply Template opens one right after closing this) keeps its loader
          if($router.currentRoute.value.name !== 'Home') return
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
        // a representation copied in the project closed is not pasted in the next one
        clearRepresentationClipboard()
        // nor the part of the movie chosen for the export (exportRange.js)
        clearExportRange()
        // the items drawn on the stage that closes (structure/stageWindow.js)
        forgetStageWindow()
        //console.warn(str_path.value)
      }

      // the start screen back while a tour plays (its project closed: Close Project, Cmd/Ctrl+W): the tour ends with
      // its project. Not while it is making that project (busy): when it cannot be made, its error stays on screen.
      if(tour.id && !tour.busy) endTour()

      // a tour asked for in the editor starts now that its project is closed (modules/tours/tourEngine.js); else, at
      // the first launch, the tours are offered, once
      setTimeout(async () => {
        if($router.currentRoute.value.name !== 'Home') return
        const pendingTour = await ipcRenderer.invoke('tour-pending')
        if(pendingTour) return startTour(pendingTour, { closed: true })
        const state = await ipcRenderer.invoke('tours-state')
        if(state && !state.offered && !template.name) {
          showTours(true)
          ipcRenderer.invoke('tours-state-set', { offered: true })
        }
      }, props.closing ? 1200 : 400)

    })

    // get initial pdb 
    // `options` of a new project: { assembly, template } (background.js startNewProject: `template`, a ready-made
    // template's id, run once the editor is ready, modules/templates/templateRun.js); a project or a template file has its own
    ipcRenderer.on("file-open", async (path_structure, /*path_trajectory = null,*/ json = null, template = false, options = null) => {

      //ipcRenderer.removeAllListeners("file-open")

      var trj_settings = await ipcRenderer.invoke('is-traj')
      var isTraj = trj_settings.isTraj
      setProperty('isTraj', isTraj)
      trj_path.value = trj_settings.trj_path

      //console.log(path_structure,trj_path.value)

      str_path.value = path_structure
      projectFiles.structure = path_structure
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
        if(options?.template) runTemplate(options.template)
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

      // Project > Export Project Contents...: the project as it is now (saved or not) to the folder chosen (`prj_path`),
      // as files (background.js 'export-project-contents'); nothing is saved
      if(type === 'export') {
        // the keyframe maps in step with the timeline before anything is written (structureStorage.js)
        repairKeyframeMaps('saving')
        const jsonData = generateStructure(getStorage(), getTimeline(), getSettings())
        jsonData.structure = str_path.value.replace(/^.*[\\/]/, '')
        if(getProperty('isTraj')) jsonData.trajectory = trj_path.value.replace(/^.*[\\/]/, '')
        jsonData.version = pckg.version
        await ipcRenderer.invoke('export-project-contents', { folder: prj_path, str_path: str_path.value, trj_path: getProperty('isTraj') ? trj_path.value : null, jsonData })
        return
      }

      if(type === 'save-as' || (type === 'save' && !getProperty('saved'))) {

        console.log(`saving project ${type}`)

        // the keyframe maps in step with the timeline before anything is written (structureStorage.js)
        repairKeyframeMaps('saving')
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

      // the keyframe maps in step with the timeline before anything is written (structureStorage.js)
      repairKeyframeMaps('saving')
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
      isMac, keys,
      recent, openRecent,
      codeForm, codeInput, toggleCodeForm, openCode,
      mdpositOpen, mdpositBusy, newBusy, startBusy, toggleMdposit,
      template, templateFiles, templateBack, scriptPrompt, chooseMdposit,
      createProject,
      openProject, importTemplate,
      update, openUpdateWindow, docs_url, web_url,
      assistantPanel, openAssistant: () => { if(!startBusy.value) openAssistantPanel() },
      openTours: () => { if(!startBusy.value) showTours() }
    };
  },
};
</script>

<style>
.home { position: absolute; inset: 0; overflow: hidden; user-select: none; }
/* the assistant's panel beside the dialog, on the right; the dialog centred in the room left */
.ss-assistant-panel { position: absolute; top: 0; right: 0; bottom: 0; width: 380px; max-width: 45vw; z-index: 5; box-shadow: -8px 0 24px rgba(0, 0, 0, .35); user-select: text; }
.home.ss-with-assistant .ss-dialog { left: calc((100% - min(380px, 45vw)) / 2); max-width: calc(100vw - min(380px, 45vw) - 32px); }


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
.ss-col-template { border: 1px solid #8aa596; border-radius: 6px; background: rgba(76, 107, 94, .18); padding: 10px 12px 6px; margin: -11px -13px 0; }
.ss-template-prompt { display: flex; gap: 8px; align-items: flex-start; margin: 2px 0 8px; padding: 7px 10px; background: #4a4520; color: #f1e7a8; border-radius: 4px; font-size: 13px; line-height: 1.35; }
.ss-template-prompt i { margin-top: 2px; }
/* a long file name or folder breaks inside the box (a script's missing file: commands/scriptSource.js) */
.ss-template-prompt span { min-width: 0; overflow-wrap: anywhere; }
.ss-template { display: flex; align-items: center; gap: 10px; padding: 5px 0; color: #fff; font-weight: 500; }
.ss-template i { width: 18px; text-align: center; color: #8aa596; }
.ss-template-note { margin: 0 0 6px 28px; font-size: 12px; color: #77777a; }
.ss-template-error { margin: 0 0 6px 28px; font-size: 12px; color: #e8a0a0; }
.ss-empty { color: #77777a; font-style: italic; padding: 5px 0; }
.ss-update { margin: 4px 26px 0; padding: 8px 12px; background: #4a4520; color: #f1e7a8; border-radius: 4px; font-size: 13px; }
.ss-update a { color: #fff; }
.ss-footer { padding: 12px 26px 16px; font-size: 11px; color: #77777a; }
</style>
