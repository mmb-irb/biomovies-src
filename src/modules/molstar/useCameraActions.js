import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import useCamera from '@/modules/molstar/useCamera'
import useCameraMigration from '@/modules/molstar/useCameraMigration'
import { Structure } from 'molstar/lib/mol-model/structure'
import { isExploring } from '@/modules/timeline/exploration'

// Camera-only actions, split out of mouseObserver.js specifically so
// Center.vue/KFActions.vue can reach them via a lazy dynamic import (both are
// mounted regardless of backend via Tools.vue, so neither can statically
// import the real `molstar` package). mouseObserver.js's own factory ALSO
// calls the shared representations/useRepresentations.js (for
// currentRepresentationName), which calls PrimeVue's useToast() at its own
// top level unconditionally -- useToast() relies on Vue's inject(), which
// needs an active component instance. That's fine when mouseObserver() runs
// synchronously inside MolstarViewport.vue's own setup() (Phase 7e-iii), but
// a real crash found by the user's own manual testing when Center.vue's own
// lazy loader re-invoked the whole factory from a dynamic-import .then()
// callback instead -- no active instance exists there at all ("Uncaught (in
// promise) Error: No PrimeVue Toast provided!"). None of the functions below
// need useRepresentations() at all, so living in their own module sidesteps
// the problem rather than working around it.
export default function useCameraActions() {

    const { getKeyframe, setSaved } = structureSettings()
    const { setKeyframeOrientation } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { getCameraSnapshot, setCameraSnapshot, restoreFullClipping } = useCamera()
    const { snapshotToMatrix, spinSnapshot, translateSnapshot } = useCameraMigration()

    // Stores a camera (the live one by default) in the currently-selected keyframe, a no-op when nothing is selected
    // (same getKeyframe() guard NGL's own version uses); returns whether it did. Converts back through snapshotToMatrix
    // (useCameraMigration.js) before storing -- keyframe *orientation* is read by Timeline.vue's own playback
    // (structureStorage.js's getFrameOrientation/decomposeMatrix4) unconditionally, regardless of which viewport is
    // active, so it has to stay something NGL's own decompose()-based playback can read directly, not a raw Molstar
    // Camera.Snapshot.
    // Exploration mode (timeline/exploration.js): the camera is free and nothing is saved.
    const storeOrientation = (plugin, snapshot = getCameraSnapshot(plugin)) => {
        const kf = getKeyframe()
        if(!kf || isExploring()) return false
        setKeyframeOrientation(kf, snapshotToMatrix(snapshot))
        setSaved(false)
        return true
    }

    // The same, as one undo step (`item_type`: what moved the camera; `kind`: the history's)
    const saveOrientation = (plugin, item_type = 'orientation', kind = 'stage') => {
        if(storeOrientation(plugin)) pushToHistory(kind, { item_type, action: 'modify' })
    }

    // Tools.vue's own Center button: mirrors NGL's own Center.vue handler
    // (stage.autoView(500) + saveOrientation) -- plugin.managers.camera.reset()
    // is the same operation Molstar's own native "click on nothing" gesture
    // triggers (PluginCommands.Camera.Reset -> ctx.managers.camera.reset(),
    // mol-plugin/behavior/static/camera.js), confirmed to be the literal same
    // call, not just a similar-looking one -- matches this button's own spec
    // ("same action as clicking outside the structure in molstar") exactly.
    // One undo step (it used to push two, the same, so the first undo did nothing).
    const centerView = (plugin) => {
        plugin.managers.camera.reset(undefined, 500)
        setTimeout(() => saveOrientation(plugin, 'center'), 500)
    }

    // KFActions.vue's own per-axis rotation/translation buttons: mirrors NGL's
    // own rotate/translate handlers there (stage.viewerControls.spin/translate
    // + saveOrientation(stage.viewerControls.getOrientation()), called on
    // every click, immediate). spinSnapshot/translateSnapshot
    // (useCameraMigration.js) do the actual math, re-derived from NGL's own
    // ViewerControls.prototype.spin/translate -- see their own comments.
    // durationMs: 0 (setCameraSnapshot's default) applies on the next frame (a
    // request Canvas3D resolves when it draws), so the keyframe gets the camera
    // computed here, not the live one: read back at once, that was the camera
    // from before the click, and the keyframe was always one click behind.
    // No undo step here: KFActions.vue pushes one when the clicks stop.
    const spinCamera = (plugin, axis, angleRad) => {
        const snapshot = spinSnapshot(getCameraSnapshot(plugin), axis, angleRad)
        setCameraSnapshot(plugin, snapshot)
        storeOrientation(plugin, snapshot)
    }

    const translateCamera = (plugin, vector) => {
        const snapshot = translateSnapshot(getCameraSnapshot(plugin), vector)
        setCameraSnapshot(plugin, snapshot)
        storeOrientation(plugin, snapshot)
    }

    // Real bug found by the user's own manual testing: DynamicRepresentation.vue's
    // own "Center in this representation" button (NGL: `comp.autoView(sele,
    // 500)`) had no Molstar branch at all -- it called straight into
    // `ngl/useStage.js`'s own `getStage()`, which under the Molstar backend
    // always returns the infinitely-chainable NGL no-op stage (see
    // ngl/useStage.js's own comment), so every call silently did nothing.
    // `ref`'s own selection component (`transform.parent`, the same
    // resolution setInteractionsVisible above already established) holds
    // exactly the atoms this representation's current selection resolves to
    // -- `plugin.managers.camera.focusLoci` frames the camera on THOSE,
    // unlike `centerView` above (always the whole structure). No manual
    // `StructureElement.Loci.remap` needed here the way setInteractionsVisible
    // needed it for its own query-building: `focusLoci`'s own internal
    // `transformedLoci` helper (mol-plugin-state/manager/camera.js) already
    // remaps a substructure's loci back to its parent before computing the
    // bounding sphere it frames on.
    const centerOnRepresentation = (plugin, ref) => {
        const selectionRef = plugin.state.data.cells.get(ref)?.transform?.parent
        const targetData = selectionRef ? plugin.state.data.cells.get(selectionRef)?.obj?.data : undefined
        if(!targetData) return
        plugin.managers.camera.focusLoci(Structure.toStructureElementLoci(targetData), { durationMs: 500 })
        setTimeout(() => {
            // focusLoci leaves the camera radius at the size of the focused selection, which clips
            // and fogs everything around it -- see useCamera.js's restoreFullClipping
            restoreFullClipping(plugin)
            // one undo step, and none when nothing was stored (it used to push an empty one, or two the same)
            saveOrientation(plugin, 'center', 'representations')
        }, 600)
    }

    return {
        saveOrientation,
        centerView,
        spinCamera,
        translateCamera,
        centerOnRepresentation,
        restoreFullClipping
    }

}
