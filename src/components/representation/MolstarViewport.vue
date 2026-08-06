<template>
  <div ref="containerEl" style="position: relative; width: 100%; height: 100vh;">
    <canvas ref="canvasEl" style="width: 100%; height: 100%; display: block;"></canvas>
  </div>
</template>

<script>
// Phase 1 migration viewer -- grows toward feature parity with Viewport.vue in
// isolation, reachable only via the dev-only route. See
// docs/molstar-migration-scoping.md and the molstar-migration plan for context.
// Takes the same props as the real Viewport.vue so later phases can keep extending
// this as a true drop-in candidate, even though only `path` is used so far.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import useStage from '@/modules/molstar/useStage'
import useComponents from '@/modules/molstar/useComponents'
import drawRepresentation from '@/modules/molstar/drawRepresentation'
import useRepresentations from '@/modules/molstar/useRepresentations'
import useSelections from '@/modules/molstar/useSelections'

export default {
  name: 'MolstarViewport',
  props: ["path", "isProject", "isTraj", "isTemplate"],
  setup(props) {
    const canvasEl = ref(null)
    const containerEl = ref(null)
    const { createStage } = useStage()
    const { loadFileToStage } = useComponents()
    const { drawNewRepresentation } = drawRepresentation()
    const { removeRepresentation, setRepresentationColor, setRepresentationOpacity, toggleRepresentationVisibility } = useRepresentations()
    const { getKeywordSelection, createAtomGroupSelection, createComponentFromSelection } = useSelections()
    let stage = null
    let structureRef = null
    let selectionCount = 0

    // Phase 2/3 debug harness -- throwaway, DevTools-console-only test wiring to
    // exercise create/color/opacity/visibility/remove via refs, no real UI (see the
    // molstar-migration plan, Phases 2-3). Not for production use.
    // `selection` (Phase 3, optional) is either a keyword string (e.g. "Water") or
    // { chain: 'A', residue: 19 } (either field optional) -- when given, the
    // representation is restricted to that sub-selection instead of the whole
    // structure. Note chain/residue are the PDB-file ("author") ids, matching what
    // you see printed in the file itself, not necessarily 1/A/etc.
    window.__molstarPhase2 = {
      add: async (type, color, selection) => {
        let selectionRef = null
        if(selection) {
          const query = typeof selection === 'string' ? getKeywordSelection(selection) : createAtomGroupSelection(selection)
          selectionRef = await createComponentFromSelection(stage, structureRef, query, `phase3-selection-${selectionCount++}`)
        }
        return drawNewRepresentation(stage, structureRef, type, { color }, selectionRef)
      },
      setColor: (repRef, colorThemeName) => setRepresentationColor(stage, repRef, colorThemeName),
      setOpacity: (repRef, value) => setRepresentationOpacity(stage, structureRef, repRef, value),
      toggleVisibility: (repRef) => toggleRepresentationVisibility(stage, repRef),
      remove: (repRef) => removeRepresentation(stage, repRef)
    }

    onMounted(async () => {
      stage = await createStage(canvasEl.value, containerEl.value)

      const ipcRenderer = window.ipcRenderer
      const content = await ipcRenderer.invoke('file-content', props.path)
      const ext = props.path.split('.').pop()
      structureRef = await loadFileToStage(stage, content, ext)
    })

    onBeforeUnmount(() => {
      stage?.dispose()
      delete window.__molstarPhase2
    })

    return { canvasEl, containerEl }
  }
}
</script>
