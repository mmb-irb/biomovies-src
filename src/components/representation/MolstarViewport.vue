<template>
  <div ref="containerEl" style="position: relative; width: 100%; height: 100vh;">
    <canvas ref="canvasEl" style="width: 100%; height: 100%; display: block;"></canvas>
    <!-- Phase 5 debug overlay -- shows frames captured via window.__molstarPhase2.captureFrames() -->
    <div ref="framesEl" style="position: absolute; top: 8px; left: 8px; display: flex; gap: 4px; flex-wrap: wrap; max-width: 90%;"></div>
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
import useMeasurements from '@/modules/molstar/useMeasurements'
import useCamera from '@/modules/molstar/useCamera'
import useRecorder from '@/modules/molstar/useRecorder'

export default {
  name: 'MolstarViewport',
  props: ["path", "isProject", "isTraj", "isTemplate"],
  setup(props) {
    const canvasEl = ref(null)
    const containerEl = ref(null)
    const framesEl = ref(null)
    const { createStage } = useStage()
    const { loadFileToStage } = useComponents()
    const { drawNewRepresentation } = drawRepresentation()
    const { removeRepresentation, setRepresentationColor, setRepresentationOpacity, toggleRepresentationVisibility } = useRepresentations()
    const { getKeywordSelection, createAtomGroupSelection, createComponentFromSelection } = useSelections()
    const { createDistance, createAngle, createLabel, removeMeasurement } = useMeasurements()
    const { getCameraSnapshot } = useCamera()
    const { captureKeyframedFrames } = useRecorder()
    let stage = null
    let structureRef = null
    let selectionCount = 0
    let clickSub = null
    const pickBuffer = []
    let keyframeA = null
    let keyframeB = null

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
      // alpha is a common param on every representation's geometry -- works the same
      // way for plain representations (Phase 2) and measurements (Phase 4), any ref.
      setOpacity: (repRef, value) => setRepresentationOpacity(stage, repRef, value),
      toggleVisibility: (repRef) => toggleRepresentationVisibility(stage, repRef),
      remove: (repRef) => removeRepresentation(stage, repRef),
      // Phase 4 -- fed by real atom clicks, buffered below. Each throws a clear
      // "not enough picks" error rather than a confusing downstream failure (same
      // principle as the Phase 3 empty-selection fix).
      addDistance: () => createDistance(stage, ...takeLastPicks(2)),
      addAngle: () => createAngle(stage, ...takeLastPicks(3)),
      addLabel: () => createLabel(stage, ...takeLastPicks(1)),
      removeMeasurement: (measRef) => removeMeasurement(stage, measRef),
      // Phase 5 -- orbit/zoom to a view (mouse controls already work), then mark it;
      // captureFrames interpolates between the two marked keyframes and renders the
      // result as <img> elements in the top-left overlay for quick visual inspection.
      markKeyframeA: () => { keyframeA = getCameraSnapshot(stage) },
      markKeyframeB: () => { keyframeB = getCameraSnapshot(stage) },
      captureFrames: async (frameCount = 5, durationInMs = 2000) => {
        if(!keyframeA || !keyframeB) throw new Error('Call markKeyframeA() and markKeyframeB() first')
        const frames = await captureKeyframedFrames(stage, keyframeA, keyframeB, frameCount, durationInMs)
        framesEl.value.innerHTML = ''
        frames.forEach((dataUri) => {
          const img = document.createElement('img')
          img.src = dataUri
          img.style.width = '120px'
          img.style.border = '1px solid white'
          framesEl.value.appendChild(img)
        })
        return frames
      }
    }

    const takeLastPicks = (n) => {
      if(pickBuffer.length < n) throw new Error(`Need ${n} atom click(s), only have ${pickBuffer.length} -- click ${n - pickBuffer.length} more atom(s) first`)
      return pickBuffer.slice(-n)
    }

    onMounted(async () => {
      stage = await createStage(canvasEl.value, containerEl.value)

      const ipcRenderer = window.ipcRenderer
      const content = await ipcRenderer.invoke('file-content', props.path)
      const ext = props.path.split('.').pop()
      structureRef = await loadFileToStage(stage, content, ext)

      // Phase 4 -- rolling buffer of the last 3 alt-clicked atom picks, used by
      // window.__molstarPhase2.addDistance/addAngle/addLabel above. Shift is a bad
      // choice here -- Molstar's own default bindings already reserve it for
      // "extend selection along polymer" (clickFocusExtend, confirmed in
      // node_modules/molstar/lib/mol-plugin/behavior/dynamic/representation.js),
      // which is why shift+click highlighted the whole residue instead of the
      // clicked atom. Ctrl/Cmd are reserved too (clickFocusAdd). Alt is unreserved
      // by any default binding -- also matches this app's own NGL-side convention
      // (mouseObserver.js's 'clickPick+left-alt' for adding a label). A plain click
      // (no modifier) is left alone to do Molstar's own default focus/preview
      // behavior (the zoomed ball+stick "[Focus] Target" repr) -- only buffering
      // alt+click as a measurement pick means that default behavior no longer
      // interferes with picking two/three distinct atoms in a row.
      clickSub = stage.behaviors.interaction.click.subscribe((e) => {
        if(!e.modifiers?.alt) return
        if(e.current?.loci?.kind === 'empty-loci') return
        pickBuffer.push(e.current.loci)
        if(pickBuffer.length > 3) pickBuffer.shift()
      })
    })

    onBeforeUnmount(() => {
      clickSub?.unsubscribe()
      stage?.dispose()
      delete window.__molstarPhase2
    })

    return { canvasEl, containerEl, framesEl }
  }
}
</script>
