import { ref } from 'vue'

// Molstar is the only viewport backend now: Main.vue always mounts MolstarViewport.vue and the
// NGL-backed Viewport.vue (and the DevTools `window.__setMolstarBackend` switch) are gone. This
// flag is therefore a CONSTANT `true`, kept only so the many `useMolstarBackend.value ? molstar :
// ngl` branches elsewhere still compile while they are removed file by file (NGL removal, step by
// step -- see the molstar-migration plan). It, and every one of those branches, goes in a later step.
const useMolstarBackend = ref(true)

export default function useDevBackendFlag() {
    return { useMolstarBackend }
}
