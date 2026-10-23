// Exploration mode (roadmap item 16, decided 2026-10-20): the stage is detached from the timeline to look around
// freely -- rotate, zoom, move, centre, hover for names -- without changing any keyframe's camera, then go back to the
// timeline's view.
//
// - On (tools/Explore.vue, View > Explore Stage): only with the timeline cursor resting on a clip (cursorClip.js) and
//   the timeline stopped. The selection is cleared (as a cursor move does), so the right panel edits the clip under
//   the cursor (roadmap item 17), and the stage takes the mouse.
// - While on: the timeline is paused under an overlay (Timeline.vue), its shortcuts do nothing, camera moves are not
//   saved (useCameraActions.js saveOrientation) and the timeline does not put its camera back (useTimeline.js
//   setFrameActions). Labels, distances, angles and representation changes are normal edits of the clip under the
//   cursor, in the history.
// - Off (the button again, the overlay's button, Esc): the camera goes back to the cursor's view (the keyframe's, or
//   the one interpolated inside the clip) and the stage stops moving the camera (it only takes clicks for the clip
//   under the cursor, timeline/stageInteraction.js). Undo / redo, a trajectory loaded or
//   removed and the export window leave the mode first (their redraw puts the timeline's camera back).
// - "Use this view": with the cursor on a keyframe of the clip, the explored camera is copied into it (one history
//   entry) and the mode is left.
import { reactive, readonly } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'

const state = reactive({ on: false })

export const exploration = readonly(state)
export const isExploring = () => state.on

let molstarPromise = null
const getMolstar = () => {
    if(!molstarPromise) {
        molstarPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useCamera'),
            import('@/modules/molstar/useCameraMigration')
        ]).then(([stageMod, cameraMod, migrationMod]) => ({
            getStage: stageMod.default().getStage,
            getCameraSnapshot: cameraMod.default().getCameraSnapshot,
            setCameraSnapshot: cameraMod.default().setCameraSnapshot,
            matrixToSnapshot: migrationMod.default().matrixToSnapshot,
            snapshotToMatrix: migrationMod.default().snapshotToMatrix
        }))
    }
    return molstarPromise
}

// how long the camera takes to go back to the timeline's view
const RETURN_MS = 400

// what the timeline shows at the cursor: { kf } on a keyframe, { clip } inside a clip, null elsewhere
const momentAtCursor = () => {
    const { timeline } = structureSettings()
    const time = timeline.object?.getTime()
    if(typeof time !== 'number') return null
    const moment = structureStorage().checkTimer(time)
    if(moment.type === 'bk' || !moment.representation) return null
    return { time, type: moment.type, kf: moment.type === 'kf' ? moment.frame : null, clip: moment.representation, parentKind: moment.parentKind }
}

// the clip keyframe under the cursor, for "Use this view" (null inside the clip, on a transition or a fade)
export const keyframeAtCursor = () => {
    const moment = momentAtCursor()
    return moment && moment.kf && moment.parentKind === 'clip' ? moment.kf : null
}

export const enterExploration = async () => {
    if(state.on) return
    const { timeline, setKeyframe, setKeyframeC } = structureSettings()
    // as a cursor move does (useTimeline.js onTimeChanged): nothing selected, so the camera autosave has no keyframe
    // and the panel shows the clip under the cursor
    timeline.object?.deselectAll()
    setKeyframe(null)
    setKeyframeC(null)
    // the stage takes the mouse while exploring (timeline/stageInteraction.js)
    state.on = true
}

// `restoreCamera: false` when the caller redraws the timeline's moment itself (undo / redo, trajectory changes)
export const leaveExploration = async ({ restoreCamera = true } = {}) => {
    if(!state.on) return
    // the stage stops moving the camera (timeline/stageInteraction.js: it only takes clicks for the clip under the
    // cursor)
    state.on = false
    const m = await getMolstar()
    const plugin = m.getStage()
    if(!plugin?.canvas3d) return
    if(!restoreCamera) return
    const moment = momentAtCursor()
    if(!moment) return
    const storage = structureStorage()
    const orientation = moment.kf ? storage.getKeyframeOrientation(moment.kf) : storage.getFrameOrientation(moment.time, moment.clip)
    if(!orientation) return
    const { getProperty } = structureSettings()
    m.setCameraSnapshot(plugin, m.matrixToSnapshot(orientation, { mode: getProperty('cameraType') }), RETURN_MS)
}

// "Use this view": the explored camera becomes the camera of the keyframe under the cursor, and the mode is left
export const useExploredView = async () => {
    const kf = keyframeAtCursor()
    if(!state.on || !kf) return
    const m = await getMolstar()
    const plugin = m.getStage()
    if(!plugin?.canvas3d) return
    const { setSaved } = structureSettings()
    structureStorage().setKeyframeOrientation(kf, m.snapshotToMatrix(m.getCameraSnapshot(plugin)))
    setSaved(false)
    structureHistory().pushToHistory('stage', { item_type: 'orientation', action: 'modify' })
    // the camera is already there: nothing to put back
    await leaveExploration({ restoreCamera: false })
}

// the project is closed (Timeline.vue unmounts)
export const resetExploration = () => {
    state.on = false
}
