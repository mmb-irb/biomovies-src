<template>
  <!-- "Before your first request" (the mockup of 2026-11-09, FirstUse): what the in-app assistant sends to the provider,
       shown by AssistantPanel.vue before the session's first request, until "Do not show this again" (assistant.json
       noticeHidden; the console's biomovies.resetAssistant() shows it again). Continue sends the request; Not now (or
       Esc) keeps it in the box. -->
  <Teleport to="body">
    <div class="an-shade" @keydown.esc.stop.prevent="$emit('cancel')">
      <section ref="dialog" class="an-box" role="dialog" aria-modal="true" aria-labelledby="an-title" tabindex="-1">
        <h2 id="an-title" class="an-title">Before your first request</h2>
        <div class="an-body">
          <p v-if="local">The assistant sends your requests to the model on this computer ({{ providerName }}), which answers with the steps to take in the editor. <strong>Nothing leaves this computer.</strong></p>
          <p v-else>The assistant sends your requests to <strong>{{ providerName }}</strong>, which answers with the steps to take in the editor.</p>
          <div class="an-lists">
            <div class="an-list">
              <p class="an-head an-sent">Sent</p>
              <ul>
                <li>What you write</li>
                <li>A summary of the structure: chains, residues, ligands</li>
                <li>The movie's outline: clips, representations, descriptions</li>
                <li>Pictures of the movie, when <em>Pictures</em> is on in the settings (now {{ pictures ? 'on' : 'off' }})</li>
              </ul>
            </div>
            <div class="an-list">
              <p class="an-head">Not sent</p>
              <ul>
                <li>The structure and trajectory files</li>
                <li>The project file</li>
                <li v-if="!local">Your key to anyone else: it is kept encrypted on this computer</li>
              </ul>
            </div>
          </div>
          <p v-if="!local">Free plans may use what you send to improve their models. For unpublished work, use a paid plan or a model on this computer (<em>On this computer</em> in the settings).</p>
          <p>Each request is one undo step, and the conversation is not saved with the project.</p>
          <label class="an-check"><input v-model="hide" type="checkbox"> Do not show this again</label>
        </div>
        <div class="an-end">
          <button type="button" class="an-button an-outline" @click="$emit('cancel')">Not now</button>
          <button ref="ok" type="button" class="an-button" @click="$emit('continue', hide)">Continue</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script>
import { ref, onMounted, nextTick } from 'vue'

export default {
  name: 'AssistantNotice',
  props: {
    providerName: { type: String, default: '' },
    local: { type: Boolean, default: false },
    pictures: { type: Boolean, default: false }
  },
  emits: ['continue', 'cancel'],
  setup() {
    const hide = ref(false)
    const ok = ref(null)
    onMounted(() => nextTick(() => ok.value?.focus()))
    return { hide, ok }
  }
}
</script>

<style>
.an-shade { position: fixed; inset: 0; z-index: 3000; background: rgba(0, 0, 0, .45); display: flex; align-items: center; justify-content: center; padding: 16px; }
.an-box { width: 640px; max-width: 100%; max-height: calc(100vh - 32px); overflow-y: auto; box-sizing: border-box; background: #222224; color: #eee; border-radius: 10px; box-shadow: 0 16px 48px rgba(0, 0, 0, .55); font-size: 14px; text-align: left; outline: none; }
.an-title { margin: 0; padding: 22px 26px 6px; font-size: 20px; font-weight: 700; color: #eee; }
.an-body { padding: 6px 26px 18px; display: flex; flex-direction: column; gap: 14px; line-height: 1.5; color: #ddd; }
.an-body p { margin: 0; }
.an-lists { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.an-list { background: #2c2c2c; border-radius: 8px; padding: 12px 14px; }
.an-list ul { margin: 0; padding-left: 18px; font-size: 13px; }
.an-head { margin: 0 0 6px !important; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #a3a3a3; }
.an-head.an-sent { color: #84c2a1; }
.an-check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #bdbdbd; cursor: pointer; }
.an-end { padding: 12px 26px; border-top: 1px solid #3a3a3a; display: flex; justify-content: flex-end; gap: 10px; }
.an-button { font: inherit; font-weight: 600; height: 36px; padding: 0 18px; border: 0; border-radius: 6px; background: #6b9080; color: #fff; cursor: pointer; }
.an-button.an-outline { background: transparent; border: 1px solid #555; color: #eee; font-weight: 500; }
</style>
