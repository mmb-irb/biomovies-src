import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { cancelPendingSelectionUpdates } from '@/modules/representations/useRepresentations'
import { indexStage, restrictStage, EMPTY_STAGE } from '@/modules/structure/stageDiff'
import { withStage, windowAt } from '@/modules/structure/stageWindowSync'
import { drawnItems, setDrawnItems } from '@/modules/structure/stageWindowState'
import { stopTimelinePlayback } from '@/modules/timeline/useTimeline'
import { isExploring, leaveExploration } from '@/modules/timeline/exploration'
import useModals from '@/modules/common/useModals'
import { applyBackground, applyAmbientOcclusion } from '@/modules/structure/scene'
import { revealCursor } from '@/modules/timeline/timelineZoom'
// Lazily loaded: keeps the real `molstar` package out of this always-imported module.

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = import('@/modules/molstar/useStage').then((stageMod) => ({
            getMolstarStage: stageMod.default().getStage
        }))
    }
    return molstarModulesPromise
}

// A representation is created visible: only the timeline's visibility sweep (the setTime "dirty
// trick" at the end of loadAndDraw) hides the ones that do not belong to the current clip. Without
// hiding the canvas, the user saw the representations of every clip piled up for a fraction of a
// second. When an undo/redo draws something new, the canvas is hidden (only the stage background
// shows) until the sweep has been rendered; an undo/redo that only changes things in place or on
// the timeline does not hide it (that would flash the background for nothing).
const setStageHidden = (hidden) => {
    const canvas = document.querySelector('#viewport div canvas')
    if(canvas) canvas.style.visibility = hidden ? 'hidden' : ''
}

// resolves after the next frame Molstar actually draws (the first one reported may be a stale
// one drawn before the change, so it is skipped); gives up after 500 ms (nothing changed)
const waitForNextDraw = (plugin) => {
    if(!plugin?.canvas3d) return Promise.resolve()
    return new Promise((resolve) => {
        let skippedStale = false
        const timer = setTimeout(() => { sub.unsubscribe(); resolve() }, 500)
        const sub = plugin.canvas3d.didDraw.subscribe(() => {
            if(!skippedStale) { skippedStale = true; return }
            clearTimeout(timer)
            sub.unsubscribe()
            resolve()
        })
    })
}

// Undo/redo coalescing -- module-level, because every caller builds its own
// useStructureHistory() instance and there must be exactly ONE redraw in flight.
//
// Real bug found by the user (crash.mp4, console warnings "Could not find node ...",
// "Parent ... must be present in the tree"): undo()/redo() were fired straight from the
// IPC listener with nothing preventing overlap, and a redraw (`loadAndDraw`: tear down
// everything, rebuild everything, awaiting real Molstar state commits) takes long
// enough on a complex project that holding/repeating Cmd+Z starts the next one while the
// previous is still creating representations. The second teardown then deletes nodes the
// first rebuild is mid-way through creating (the warnings above, from
// commonRepresentations' per-representation try/catch), and `clearRefs` wipes the id ->
// ref registry out from under it, so anything it creates afterwards is a live node no id
// points to: never swept by the visibility passes (it just stays visible -- clip 3's
// `id_19` showing on clips 1 and 2) and never deleted again (each undo leaks more, hence
// the timeline getting slower and slower). Heavier projects take longer per redraw and
// so overlap more often, which is why simple files never showed it.
//
// The history INDEX still moves synchronously on every press, so no press is lost, but
// only the state it finally lands on is ever drawn: while a redraw runs, further presses
// just mark "redraw again when done", and the loop draws whatever the index is then.
let redrawLoop = null
let redrawAgain = false
// false while a redraw from storage runs, and after one that failed: the stage may then not match the storage it
// was drawn from, so the next redraw rebuilds everything instead of only what changed (structure/stageDiff.js)
let stageInSync = true
// a cursor move asked by an undo / redo while a redraw runs or for when it ends (moveCursor, cursorOnceDrawn), made when
// it ends: moved at once, the timeline would apply its moment to a stage being rebuilt
let cursorAfterRedraw = null

export default function useStructureHistory() {

    const { history, getIndex, incIndex, decIndex, addItemToHistory, closeHistoryGroup } = structureHistory()
    const { timeline, setStructureSettings, setSaved } = structureSettings()
    const { setStructureStorage, getAllRepresentations, recalculateAllKFBounds } = structureStorage()
    const { syncStage, drawAllCaptions, removeAllCaptions } = commonRepresentations()
    const { closeModal } = useModals()

    const initHistory = (structure) => {
        addItemToHistory(structure, 'first', {})
        //console.log(history)
    }

    const getCurrent = () => {

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const getPrevious = () => {

        decIndex()

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const getNext = () => {

        incIndex()

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    // Draws the storage on the stage, which shows `prev` (structure/stageDiff.js indexStage): only what differs is
    // removed, rebuilt or created (commonRepresentations.js syncStage). A project load draws everything (`prev`
    // empty); undo/redo passes the storage it is leaving. Resolves to syncStage's counts.
    //
    // Awaited throughout: the camera reset below must not run before the representations exist (the "zoomed" race
    // fixed in createNewClip/cloneClip/createTransition/associateClipTrans), and the next undo/redo must not start
    // while this one still creates nodes (see redrawLoop). Each representation, measurement and label catches its own
    // failure, so one that fails does not stop the others.
    //
    // Only the representations of the items near the cursor are drawn (structure/stageWindow.js): `prev` is cut to
    // those on the stage, the storage to those near the cursor now; one at a time with the window's moves.
    const redrawStage = (prev = EMPTY_STAGE, { beforeCreate } = {}) => withStage(async () => {

        const ids = windowAt()
        const next = restrictStage(indexStage(getAllRepresentations()), ids)
        next.labels.forEach((l, id) => {
            if(l.sourceMissing) console.warn(`redrawStage: the transition label "${id}" copies "${l.copyOf}", which is not in the project`)
        })

        const result = await syncStage(restrictStage(prev, drawnItems()), next, { beforeCreate })
        setDrawnItems(ids)

        // fit the camera to the whole structure (the keyframe orientation is applied afterwards, by the timeline);
        // left alone when nothing was added or removed
        if(result.created || result.removed) {
            const m = await getMolstarModules()
            m.getMolstarStage().managers.camera.reset()
        }

        return result

    })

    // `onBeforeCreate`: see redrawStage. Resolves to whether something new was drawn.
    const loadAndDraw = async (str, onBeforeCreate) => {

        closeModal('labels')

        // what the stage shows now (the storage being left), unless an earlier redraw did not finish
        const prev = stageInSync ? indexStage(getAllRepresentations()) : EMPTY_STAGE
        stageInSync = false
        // a selection change still waiting for its timer would land on what is redrawn below
        cancelPendingSelectionUpdates()

        // update whole structure
        setStructureSettings(str.settings, str.timeline, str.timelineGroups)
        setStructureStorage(
          str.representations,
          str.storedRepresentations,
          str.representationNames,
          str.transitionNames,
          str.mappedKeyframes,
          str.mappedFrames,
          str.captions,
          str.storedCaptions,
          str.captionNames,
          str.mappedKeyframesC,
          str.mappedFramesC,
          str.timelineGroups,
          str.entityCounter)
        // the drag limits come with the snapshot's timeline: rebuilt from the positions (an older version could have saved
        // wrong ones, see structureStorage recalculateMaxMinKFGeneric)
        recalculateAllKFBounds()

        //console.log(str)

        let drewNew = false
        await redrawStage(prev, { beforeCreate: () => { drewNew = true; onBeforeCreate?.() } })
        stageInSync = true

        // DRAW CAPTIONS
        removeAllCaptions()
        if(str.captions.length > 0) drawAllCaptions(str.captions)

        // the scene (structure/scene.js), as the restored settings have it: the background on the stage's element and on
        // Mol*'s canvas (it was only on the element: the canvas, which paints its own, kept the colour undone), and
        // ambient occlusion (a stage-level setting of Mol*: the tool only applies it when the editor opens). The camera's
        // projection is not set here: Mol* carries it in each camera snapshot (matrixToSnapshot's `mode`), so the
        // orientation applied by the dirty trick below already carries it.
        applyBackground()
        applyAmbientOcclusion()

        // redraw timeline just in case
        timeline.object.redraw()

        // dirty trick for updating frame actions (this is what applies the visibility of the
        // current moment to everything just recreated)
        var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        await new Promise(resolve => setTimeout(resolve, 1))
        timeline.object.setTime(ct)

        return drewNew

    }

    const redrawToCurrent = () => {
        redrawAgain = true
        if(redrawLoop) return redrawLoop

        // started on a microtask so `finally` can never run before this assignment
        // (which would leave redrawLoop stuck on an already-finished promise)
        redrawLoop = Promise.resolve().then(async () => {
            let hidden = false
            try {
                while(redrawAgain) {
                    redrawAgain = false
                    const item = getCurrent()
                    const str = JSON.parse(history.structure.filter(entry => entry.id === item.id)[0].obj)
                    try {
                        await loadAndDraw(str, () => {
                            if(!hidden) setStageHidden(true)
                            hidden = true
                        })
                    } catch (e) {
                        console.error(`undo/redo: failed to redraw history item "${item.id}":`, e)
                    }
                }
                // the canvas comes back once the sweep of what was drawn has been rendered
                if(hidden) {
                    const m = await getMolstarModules()
                    await waitForNextDraw(m.getMolstarStage())
                }
            } finally {
                if(hidden) setStageHidden(false)
                redrawLoop = null
                if(cursorAfterRedraw !== null) {
                    timeline.object?.setTime(cursorAfterRedraw)
                    revealCursor(timeline.object)
                    cursorAfterRedraw = null
                }
            }
        })

        return redrawLoop
    }

    // Undo / redo and the cursor (decided by the user 2026-10-26, "option A"): each change remembers where the cursor was
    // before it and after it, the same unless the change moved it (a new clip takes it to the clip; structureHistory.js
    // pushToHistory). When the cursor is elsewhere, undoing a change first only takes the cursor to where it was after it,
    // and redoing one to where it was before it (the view scrolls to it; the selection goes, as with any cursor move); the
    // next press undoes or redoes it, in view, and the cursor then goes where it was before the change (undo: undoing a
    // new clip takes it back to where it was, not to the empty place the clip leaves) or after it (redo). Moving the
    // cursor is not an undo step.

    // The cursor at `target` (ms; null: left where it is), at once, or when the redraw running ends (moved at once, the
    // timeline would apply its moment to a stage being rebuilt). Returns whether it moves.
    const moveCursor = (target) => {
        const tl = timeline.object
        if(!tl || target === null || target === undefined) return false
        if((cursorAfterRedraw ?? tl.getTime()) === target) return false
        if(redrawLoop) {
            cursorAfterRedraw = target
            return true
        }
        // false while the cursor is being dragged: the change is then undone where the cursor is
        if(!tl.setTime(target)) return false
        revealCursor(tl)
        return true
    }

    // after an undo / redo: the cursor at `target` once the state it goes to is drawn (the end of redrawToCurrent)
    const cursorOnceDrawn = (target) => {
        if(target === null || target === undefined) return
        if((cursorAfterRedraw ?? timeline.object?.getTime()) !== target) cursorAfterRedraw = target
    }

    const undo = async () => {

        const index = getIndex()

        const itemC = getCurrent()

        if(index === 0 && itemC.action === 'first') {
            console.log('already at the begginning of history')
            return false
        }

        stopTimelinePlayback()
        // exploration mode is left first (timeline/exploration.js); the redraw below puts the cursor's camera back
        if(isExploring()) await leaveExploration({ restoreCamera: false })
        // what comes after this is a new undo step, even from the group that was adding to the one undone (roadmap 9)
        closeHistoryGroup()
        if(moveCursor(itemC.cursor)) return false
        getPrevious()
        cursorOnceDrawn(itemC.from)

        await redrawToCurrent()

        setSaved(false)

    }

    const redo = async () => {

        const index = getIndex()

        if(index === history.stack.length - 1 ) {
            console.log('already at the end of history')
            return false
        }

        stopTimelinePlayback()
        if(isExploring()) await leaveExploration({ restoreCamera: false })
        closeHistoryGroup()
        const itemN = history.stack[getIndex() + 1]
        if(moveCursor(itemN.from)) return false
        getNext()
        cursorOnceDrawn(itemN.cursor)

        await redrawToCurrent()

        setSaved(false)

    }


    return {
        //pushToHistory,
        initHistory,
        // Phase 7i: exposed so MolstarViewport.vue's own project-load path can
        // call it directly -- see loadFileToStage's own isProject branch
        // (molstar/useComponents.js), which now creates the structure/model but
        // deliberately draws no representation itself, leaving that to this
        // same function project-load and undo/redo already share.
        redrawStage,
        undo,
        redo
    }

}