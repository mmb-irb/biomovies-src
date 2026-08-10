import { ref } from 'vue'

// Dev-only, reactive flag letting Main.vue swap between the real NGL-backed
// Viewport.vue and MolstarViewport.vue at runtime, without a full reload -- so
// Controls.vue/Timeline.vue/Tools.vue/StatusBar.vue (all backend-agnostic via shared
// composables, gated on flags.stageLoaded) can be exercised against a live Molstar
// plugin instead of NGL. See the molstar-migration plan, Phase 7c-i-a. Never read
// from any production code path -- only Main.vue's viewport selection consults it.
//
// Toggle from DevTools: window.__setMolstarBackend(true) / (false). A ref (not a
// plain module boolean) so Main.vue's <component :is> re-renders reactively when
// it's flipped, the same way every other flags.* value in this app already drives
// its own v-if/v-bind reactively.
const useMolstarBackend = ref(false)

if(typeof window !== 'undefined') {
    window.__setMolstarBackend = (value) => { useMolstarBackend.value = !!value }
}

export default function useDevBackendFlag() {
    return { useMolstarBackend }
}
