<template>
  <!-- Assistant > Connection, "In biomovies" (ModalClaudeCode.vue; roadmap item 9, part 4, from the mockup of
       2026-11-09): the provider, the user's key (sent once to the main process, kept there encrypted: this page only
       hears whether one is saved and its last four characters), the model, a Test and whether the assistant may look at
       pictures of the movie. main-process/assistant.js (and assistantAnthropic.js) do the rest. Opening this tab does
       not touch the system keychain: only listing the models or testing with a saved key does (macOS may ask then). -->
  <div class="as-body">
    <div class="cc-note as-first">The assistant in biomovies uses a language model through your own account with a provider. biomovies ships no key and keeps yours on this computer only{{ secure ? ', encrypted' : '' }}.<template v-if="!secure"> This system has no keyring to encrypt it with: the key is kept until biomovies closes.</template></div>

    <div class="as-label">Provider</div>
    <div class="as-providers" role="radiogroup">
      <label v-for="c in cards" :key="c.id" :class="['as-provider', { on: card.id === c.id }]">
        <input type="radio" name="as-provider" :value="c.id" v-model="cardId" />
        <span><strong>{{ c.name }}</strong><br /><span class="as-small">{{ c.note }}</span></span>
      </label>
    </div>

    <!-- DeepSeek or Groq, under one card -->
    <div v-if="card.providers.length > 1" class="as-which">
      <button v-for="id in card.providers" :key="id" type="button" :class="['as-chip', { on: form.provider === id }]" @click="form.provider = id">{{ nameOf(id) }}</button>
    </div>

    <template v-if="provider.editableURL">
      <div class="as-label">Address of the server
        <template v-for="a in provider.addresses || []" :key="a.name"> · <a href="#" @click.prevent="form.baseURL = a.baseURL; listModels()">{{ a.name }}</a></template>
      </div>
      <input v-model="form.baseURL" class="as-input" spellcheck="false" autocomplete="off" placeholder="http://localhost:1234/v1" @change="listModels" />
    </template>

    <div class="as-grid">
      <div v-if="provider.needsKey || provider.id === 'other'">
        <div class="as-label">API key<template v-if="provider.keyURL"> · <a :href="provider.keyURL" target="_blank">{{ provider.keyLabel }}</a></template></div>
        <input v-model="form.key" type="password" class="as-input" autocomplete="off" spellcheck="false"
               :placeholder="savedKey.saved ? `saved${savedKey.end ? ` (…${savedKey.end})` : ''}: paste to replace` : (provider.needsKey ? 'paste your key' : 'if the server needs one')" @change="listModels" />
        <a v-if="savedKey.saved && !form.key" href="#" class="as-small as-forget" @click.prevent="forgetKey">Forget the saved key</a>
      </div>
      <div>
        <div class="as-label">Model<template v-if="models.length"> · {{ models.length }} for chat with tools</template></div>
        <div class="as-model">
          <select v-if="choices.length && !typing" v-model="form.model" class="as-input">
            <option v-for="m in choices" :key="m" :value="m">{{ names[m] ? `${names[m]} (${m})` : m }}</option>
          </select>
          <input v-else v-model="form.model" class="as-input" spellcheck="false" autocomplete="off" placeholder="its name" />
          <button type="button" class="cc-secondary" :disabled="listing" :title="`Ask ${provider.name} for its models`" @click="listModels(true)"><i :class="listing ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-rotate'"></i></button>
        </div>
        <a v-if="choices.length" href="#" class="as-small as-forget" @click.prevent="typing = !typing">{{ typing ? 'Choose from the list' : 'Type a name instead' }}</a>
        <div v-if="listError" class="as-small as-error">{{ listError }}</div>
        <div v-else-if="!models.length && savedKey.saved && provider.needsKey" class="as-small">The button asks {{ provider.name }} for its models.</div>
      </div>
    </div>

    <div class="as-test">
      <button type="button" class="as-outline" :disabled="testing" @click="test"><i v-if="testing" class="fa-solid fa-spinner fa-spin"></i> Test</button>
      <span v-if="testing" class="as-small">Asking {{ provider.name }}…</span>
      <span v-else-if="tested" :class="['as-small', tested.ok ? 'as-ok' : 'as-error']">{{ tested.message }}
        <button v-if="tested.instead" type="button" class="as-outline as-instead" @click="useInstead">Use {{ tested.instead }}</button>
      </span>
    </div>

    <div class="cc-row as-pictures">
      <button type="button" :class="['cc-switch', { on: form.pictures }]" @click="form.pictures = !form.pictures"><span></span></button>
      <span><strong>Let it look at pictures of the movie</strong> (off by default)<br /><span class="as-small">It checks each clip as it builds it and fixes what looks wrong. Needs a model that reads pictures; each request costs more.</span></span>
    </div>

    <div class="cc-note">The assistant panel itself comes next: for now, connect a model here and test it.</div>

    <div class="cc-actions cc-end">
      <span v-if="savedNote" class="as-small as-ok as-saved">{{ savedNote }}</span>
      <button type="button" class="cc-secondary" @click="$emit('close')">Close</button>
      <button type="button" :disabled="saving" @click="save">Save</button>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { CARDS, DEFAULT_PROVIDER, providerById, cardOf } from '@/modules/assistant/providers'

export default {
  name: 'AssistantSettings',
  emits: ['close'],
  setup() {
    const ipcRenderer = window.ipcRenderer
    const cards = CARDS
    // what the main process says (no key: only whether one is saved, and its last four characters)
    const stored = reactive({ provider: DEFAULT_PROVIDER, models: {}, baseURLs: {}, pictures: false, keys: {}, secure: true })
    // the form; `key` is what the user typed (empty: keep the saved one)
    const form = reactive({ provider: DEFAULT_PROVIDER, model: '', baseURL: '', key: '', pictures: false })
    const provider = computed(() => providerById(form.provider))
    const card = computed(() => cardOf(form.provider))
    const savedKey = computed(() => stored.keys[form.provider] || { saved: false, end: '' })
    const secure = computed(() => stored.secure)
    const nameOf = (id) => providerById(id).name
    const models = ref([])
    const names = ref({})
    // the dropdown: the server's models, and the chosen one when it is not among them
    const choices = computed(() => form.model && !models.value.includes(form.model) ? [form.model, ...models.value] : models.value)
    const typing = ref(false)
    const listing = ref(false)
    const listError = ref('')
    const testing = ref(false)
    const tested = ref(null)
    const saving = ref(false)
    const savedNote = ref('')

    const formFor = (id) => {
      const p = providerById(id)
      form.model = stored.models[id] || ''
      form.baseURL = p.editableURL ? (stored.baseURLs[id] || p.baseURL) : ''
      form.key = ''
      models.value = []
      names.value = {}
      listError.value = ''
      tested.value = null
      typing.value = false
    }
    const request = () => ({ provider: form.provider, model: form.model, baseURL: form.baseURL, key: form.key, pictures: form.pictures })

    // The server's models, to choose from (and one offered when none is chosen). Not by itself with only the saved
    // key (`asked`: the button): that would open the keychain, and macOS asks each new build of the app first.
    const listModels = async (asked = false) => {
      const p = provider.value
      if(p.needsKey && !form.key && !(savedKey.value.saved && asked === true)) { if(!savedKey.value.saved) models.value = []; return }
      if(p.editableURL && !form.baseURL) return
      listing.value = true
      listError.value = ''
      try {
        const result = await ipcRenderer.invoke('assistant-models', request())
        if(result.ok) {
          models.value = result.models
          names.value = result.names || {}
          if((!form.model || !result.models.includes(form.model)) && result.suggested) form.model = result.suggested
        } else {
          models.value = []
          listError.value = result.message
        }
      } finally {
        listing.value = false
      }
    }

    // the card chosen (the radio buttons): its provider, the saved one when it is under that card
    const cardId = computed({
      get: () => card.value.id,
      set: (id) => {
        const c = cards.find(entry => entry.id === id)
        if(c) form.provider = c.providers.includes(stored.provider) ? stored.provider : c.providers[0]
      }
    })
    watch(() => form.provider, (id) => { formFor(id); listModels() })

    onMounted(async () => {
      Object.assign(stored, await ipcRenderer.invoke('assistant-state'))
      form.pictures = stored.pictures
      if(form.provider === stored.provider) { formFor(stored.provider); listModels() }
      else form.provider = stored.provider
    })

    const test = async () => {
      testing.value = true
      tested.value = null
      try {
        tested.value = await ipcRenderer.invoke('assistant-test', request())
      } finally {
        testing.value = false
      }
    }
    // the model the provider named to use instead
    const useInstead = () => {
      const instead = tested.value?.instead
      if(!instead) return
      if(!models.value.includes(instead)) typing.value = true
      form.model = instead
      test()
    }

    const save = async () => {
      saving.value = true
      try {
        const sent = { provider: form.provider, model: form.model, baseURL: form.baseURL, pictures: form.pictures }
        if(form.key) sent.key = form.key
        Object.assign(stored, await ipcRenderer.invoke('assistant-save', sent))
        form.key = ''
        savedNote.value = 'Saved.'
        setTimeout(() => { savedNote.value = '' }, 2500)
      } finally {
        saving.value = false
      }
    }

    const forgetKey = async () => {
      Object.assign(stored, await ipcRenderer.invoke('assistant-save', { provider: form.provider, key: '' }))
      models.value = []
      tested.value = null
    }

    return { cards, card, cardId, form, provider, savedKey, secure, nameOf, models, names, choices, typing, listing, listError, testing, tested, saving, savedNote, listModels, test, useInstead, save, forgetKey }
  }
}
</script>

<style>
.as-body { color: #d6d6d6; font-size: 13px; }
.as-first { margin-top: 0; }
.as-label { margin: 14px 0 6px; font-size: 12px; color: #b9b9bc; }
.as-label a, .as-body a { color: #8fcf9a; }
.as-small { font-size: 12px; color: #9a9a9d; }
.as-providers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.as-provider { display: flex; gap: 8px; align-items: flex-start; background: #2a2a2c; border: 1px solid #3a3a3d; border-radius: 6px; padding: 7px 9px; cursor: pointer; }
.as-provider.on { background: #2c3a33; border-color: #6b9080; }
.as-provider input { margin-top: 3px; accent-color: #6b9080; }
.as-which { display: flex; gap: 6px; margin-top: 8px; }
.cc-box button.as-chip { background: #2a2a2c; border: 1px solid #3a3a3d; color: #b9b9bc; border-radius: 12px; padding: 3px 12px; }
.cc-box button.as-chip.on { background: #2c3a33; border-color: #6b9080; color: #fff; }
.as-input { width: 100%; box-sizing: border-box; background: #151517; border: 1px solid #3a3a3d; border-radius: 4px; color: #e6e6e6; padding: 6px 8px; font-size: 13px; }
select.as-input { padding: 5px 6px; }
.as-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.as-model { display: flex; gap: 6px; }
.as-forget { display: inline-block; margin-top: 4px; }
.as-test { display: flex; align-items: center; gap: 10px; margin-top: 14px; }
.cc-box button.as-outline { background: transparent; border: 1px solid #6b9080; color: #8fcf9a; }
.cc-box button.as-instead { margin-left: 6px; padding: 2px 8px; font-size: 12px; }
.as-ok { color: #8fcf9a; }
.as-error { color: #e8a0a0; }
.as-pictures { margin-top: 14px; align-items: flex-start; }
.as-pictures .cc-switch { flex-shrink: 0; margin-top: 2px; }
.as-saved { align-self: center; margin-right: auto; }
</style>
