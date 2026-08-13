import { ref } from 'vue'

// Dev-only, reactive flag letting Main.vue swap between MolstarViewport.vue
// (now the default -- see the molstar-migration plan's own "Phase 7i cutover,
// testing-phase interim step" entry) and the real NGL-backed Viewport.vue at
// runtime, without a full reload. Kept purely as a fallback/escape hatch
// during the testing phase (the project is unreleased, so there's no
// compatibility concern forcing this to stay long-term) -- Phase 7i's own
// eventual end state is Molstar-only, with `ngl/*`/`Viewport.vue`/this flag
// itself all removed. Never read from any production code path -- only
// Main.vue's viewport selection consults it.
//
// Toggle from DevTools: window.__setMolstarBackend(false) to fall back to
// NGL / (true) back to Molstar. A ref (not a plain module boolean) so
// Main.vue's <component :is> re-renders reactively when it's flipped, the
// same way every other flags.* value in this app already drives its own
// v-if/v-bind reactively.
const useMolstarBackend = ref(true)

if(typeof window !== 'undefined') {
    window.__setMolstarBackend = (value) => { useMolstarBackend.value = !!value }
}

export default function useDevBackendFlag() {
    return { useMolstarBackend }
}
