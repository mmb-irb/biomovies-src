<template>
  <!-- MDposit simulation picker, shared by the start screen (Home.vue, mode 'project': structure + trajectory for a new
       project) and the editor (ModalMdposit.vue, mode 'trajectory': trajectory for the open project). The downloads
       run in the main process (main-process/mdposit.js, handlers in background.js). -->
  <div class="mdp-form">
    <form class="mdp-row" @submit.prevent="lookUp">
      <input ref="accessionInput" v-model="accession" placeholder="Accession, e.g. MD-A00001" spellcheck="false" :disabled="busy" @input="info = null; error = null" />
      <button type="submit" :disabled="busy || looking || !accession.trim()">{{ looking ? 'Looking up…' : 'Look up' }}</button>
    </form>

    <form v-if="info" class="mdp-details" @submit.prevent="download">
      <div class="mdp-name" :title="info.name">{{ info.accession }}<span v-if="info.name"> · {{ info.name }}</span></div>
      <div class="mdp-meta">{{ formatNumber(info.atoms) }} atoms · {{ formatNumber(info.frames) }} frames</div>

      <label v-if="info.replicas.length > 1">Replica
        <select v-model.number="replica" :disabled="busy">
          <option v-for="(name, i) in info.replicas" :key="i" :value="i + 1">{{ name || `replica ${i + 1}` }}</option>
        </select>
      </label>

      <label>Frames
        <input v-model="frames" spellcheck="false" :disabled="busy" placeholder="all" />
      </label>
      <div class="mdp-note">1-based: ranges <code>1-100</code>, steps <code>1:5000:25</code>, several separated by commas. Empty = all frames.</div>

      <label>Atoms
        <input v-model="selection" spellcheck="false" maxlength="1000" :disabled="busy" placeholder="all atoms" />
      </label>
      <div class="mdp-note" v-if="mode === 'project'">NGL selection, e.g. <code>protein and not hydrogen</code>. The structure and the trajectory get the same atoms.</div>
      <div class="mdp-note" v-else>NGL selection, e.g. <code>protein</code>. Leave it empty unless the structure of this project has exactly these atoms (e.g. it was downloaded from MDposit with the same selection).</div>

      <div :class="['mdp-estimate', `mdp-size-${sizeLevel}`]" v-if="estimateBytes !== null">
        {{ formatNumber(frameCount) }} frames, about {{ formatBytes(estimateBytes) }}{{ selection.trim() ? ' at most' : '' }}<span v-if="sizeLevel === 'large'"> — a large download, all of it loaded in memory</span><span v-if="sizeLevel === 'huge'"> — a very large download, likely too much to load in memory: consider fewer frames or atoms</span>
      </div>
      <div class="mdp-error" v-if="framesInvalid">The frames can only contain numbers, <code>-</code>, <code>:</code> and commas.</div>

      <div class="mdp-actions">
        <button type="submit" :disabled="busy || framesInvalid">{{ mode === 'project' ? 'Create project' : 'Load trajectory' }}</button>
        <button v-if="busy" type="button" class="mdp-secondary" @click="cancel">Cancel</button>
      </div>
      <div class="mdp-progress" v-if="busy">{{ progressText }}</div>
    </form>

    <div class="mdp-error" v-if="error">{{ error }}</div>
    <div class="mdp-note" v-else-if="!info">Molecular dynamics simulations from <strong>MDposit</strong> (mdposit.mddbr.eu), downloaded as PDB + XTC.</div>
  </div>
</template>

<script>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'

// at most this many frames proposed by default (a step is added for longer simulations)
const DEFAULT_FRAMES = 200
// XTC bytes per atom and frame, measured on MDposit downloads (compressed coordinates)
const BYTES_PER_ATOM_FRAME = 3.8
// colour of the estimated size: green up to 100 MB, yellow up to 500 MB, orange up to 5 GB, red above
const MB = 1024 * 1024
const SIZE_LEVELS = [[100 * MB, 'small'], [500 * MB, 'medium'], [5 * 1024 * MB, 'large']]
const sizeLevelOf = (bytes) => (SIZE_LEVELS.find(([limit]) => bytes <= limit) || [null, 'huge'])[1]

// number of frames a frames expression selects (null when it cannot be told)
const countFrames = (expr, total) => {
  const text = expr.replace(/\s/g, '')
  if(!text) return total
  let count = 0
  for(const part of text.split(',')) {
    let m
    if((m = part.match(/^(\d+)$/))) count += 1
    else if((m = part.match(/^(\d+)-(\d+)$/))) count += Math.max(0, +m[2] - +m[1] + 1)
    else if((m = part.match(/^(\d+):(\d+)(?::(\d+))?$/))) count += Math.max(0, Math.floor((+m[2] - +m[1]) / (+(m[3] || 1))) + 1)
    else return null
  }
  return total ? Math.min(count, total) : count
}

const defaultFrames = (total) => {
  if(!total) return ''
  if(total <= DEFAULT_FRAMES) return ''
  return `1:${total}:${Math.ceil(total / DEFAULT_FRAMES)}`
}

export default {
  name: 'MdpositForm',
  props: {
    // 'project': structure + trajectory for a new project; 'trajectory': trajectory for the open project
    mode: { type: String, default: 'project' }
  },
  emits: ['done', 'busy'],
  setup(props, { emit }) {
    const ipcRenderer = window.ipcRenderer

    const accession = ref('')
    const accessionInput = ref(null)
    const info = ref(null)
    const looking = ref(false)
    const error = ref(null)
    const replica = ref(1)
    const frames = ref('')
    const selection = ref('')
    const busy = ref(false)
    const progress = ref({})

    const formatNumber = (n) => (n === null || n === undefined) ? '?' : Number(n).toLocaleString('en-US')
    const formatBytes = (b) => b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} kB` : b < 1024 * 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`

    const framesInvalid = computed(() => !/^[0-9:,\- ]*$/.test(frames.value))
    const frameCount = computed(() => info.value && !framesInvalid.value ? countFrames(frames.value, info.value.frames) : null)
    const estimateBytes = computed(() => (frameCount.value && info.value && info.value.atoms) ? frameCount.value * info.value.atoms * BYTES_PER_ATOM_FRAME : null)
    const sizeLevel = computed(() => estimateBytes.value === null ? null : sizeLevelOf(estimateBytes.value))

    // the start screen disables everything else while a download runs (Home.vue)
    watch(busy, (value) => emit('busy', value))

    const progressText = computed(() => {
      const p = progress.value
      if(p.retry) return `MDposit is slow to answer, asking again (attempt ${p.retry})…`
      if(p.stage === 'structure') return 'Downloading the structure…'
      if(p.stage === 'trajectory') {
        if(!p.bytes) return 'Waiting for MDposit to prepare the trajectory…'
        return `Downloading the trajectory: ${formatBytes(p.bytes)}${estimateBytes.value ? ` of about ${formatBytes(estimateBytes.value)}` : ''}`
      }
      return 'Connecting to MDposit…'
    })

    const lookUp = async () => {
      if(looking.value || busy.value) return
      looking.value = true
      error.value = null
      info.value = null
      const result = await ipcRenderer.invoke('mdposit-info', accession.value)
      looking.value = false
      if(result && result.error) {
        error.value = result.error
        return
      }
      info.value = result
      replica.value = result.replica || 1
      frames.value = defaultFrames(result.frames)
      selection.value = ''
    }

    // replicas can differ in length: read the chosen one's data
    watch(replica, async (n, old) => {
      if(!info.value || n === old || info.value.replica === n) return
      const result = await ipcRenderer.invoke('mdposit-info', `${info.value.accession}.${n}`)
      if(!info.value || replica.value !== n) return
      if(result && result.error) {
        error.value = result.error
        return
      }
      info.value = { ...info.value, replica: n, atoms: result.atoms, frames: result.frames }
      frames.value = defaultFrames(result.frames)
    })

    const download = async () => {
      if(busy.value || !info.value) return
      busy.value = true
      error.value = null
      progress.value = {}
      const channel = props.mode === 'project' ? 'mdposit-new-project' : 'mdposit-load-trajectory'
      const result = await ipcRenderer.invoke(channel, {
        accession: info.value.accession,
        replica: info.value.replicas.length > 1 ? replica.value : null,
        frames: frames.value,
        selection: selection.value,
        atoms: info.value.atoms
      })
      busy.value = false
      if(result && result.error) error.value = result.error
      else if(result && result.cancelled) error.value = 'Download cancelled.'
      else emit('done')
    }

    const cancel = () => ipcRenderer.send('mdposit-cancel')

    const focus = async () => {
      await nextTick()
      accessionInput.value?.focus()
    }

    onMounted(() => {
      ipcRenderer.on('mdposit-progress', (p) => { progress.value = p || {} })
      focus()
    })
    onBeforeUnmount(() => {
      ipcRenderer.removeAllListeners('mdposit-progress')
      if(busy.value) cancel()
    })

    return {
      accession, accessionInput, info, looking, error, replica, frames, selection, busy,
      framesInvalid, frameCount, estimateBytes, sizeLevel, progressText,
      formatNumber, formatBytes, lookUp, download, cancel, focus
    }
  }
}
</script>

<style>
.mdp-form { font-size: 13px; color: #d6d6d6; }
.mdp-form input, .mdp-form select { background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; color: #e6e6e6; padding: 5px 8px; font-size: 13px; min-width: 0; }
.mdp-form input::placeholder { color: #6a6a6d; }
.mdp-form input:focus, .mdp-form select:focus { outline: none; border-color: #8aa596; }
.mdp-form button { background: #4c6b5e; border: none; border-radius: 4px; color: #fff; padding: 5px 12px; cursor: pointer; font-size: 13px; white-space: nowrap; }
.mdp-form button:disabled { opacity: .5; cursor: default; }
.mdp-form button.mdp-secondary { background: #3a3a3d; }
.mdp-form code { font-size: 12px; color: #c9d6cf; }
.mdp-row { display: flex; gap: 6px; }
.mdp-row input { flex: 1; text-transform: uppercase; }
.mdp-row input::placeholder { text-transform: none; }
.mdp-details { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; }
/* label text in a fixed column, so that the fields line up */
.mdp-details label { display: grid; grid-template-columns: 56px 1fr; align-items: center; gap: 8px; margin-top: 4px; font-size: 13px; color: #b9b9bc; }
.mdp-name { color: #fff; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mdp-name span { font-weight: 400; color: #d6d6d6; }
.mdp-meta { color: #9a9a9d; font-size: 12px; }
.mdp-note { margin-top: 2px; font-size: 12px; color: #77777a; }
.mdp-estimate { margin-top: 4px; font-size: 12px; }
.mdp-size-small { color: #8fcf9a; }
.mdp-size-medium { color: #e6d36a; }
.mdp-size-large { color: #f0a050; }
.mdp-size-huge { color: #f07a6a; }
.mdp-actions { display: flex; gap: 6px; margin-top: 6px; }
.mdp-progress { font-size: 12px; color: #b9b9bc; }
.mdp-error { margin-top: 5px; font-size: 12px; color: #e8a0a0; }
</style>
