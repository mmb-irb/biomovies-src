import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import useModals from '@/modules/common/useModals'
// Lazily loaded: keeps the real `molstar` package out of this always-imported module.

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = import('@/modules/molstar/useStage').then((stageMod) => ({
            getMolstarStage: stageMod.default().getStage,
            setAmbientOcclusion: stageMod.default().setAmbientOcclusion
        }))
    }
    return molstarModulesPromise
}

// A full redraw tears every representation down and rebuilds them one by one, and each one is
// created visible: only the timeline's visibility sweep (the setTime "dirty trick" at the end of
// loadAndDraw) hides the ones that do not belong to the current clip. Without hiding the canvas,
// the user sees an empty stage and then every clip's representations piled up at once for a
// fraction of a second. The canvas is hidden for the whole undo/redo (only the stage background
// shows) and shown again once the sweep has been rendered.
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

export default function useStructureHistory() {

    const { history, getIndex, incIndex, decIndex, addItemToHistory } = structureHistory()
    const { timeline, setStructureSettings, setSaved } = structureSettings()
    const { setStructureStorage, getAllRepresentations, setKeyframeValue } = structureStorage()
    const {
        cloneListOfRepresentations,
        cloneAllMeasurements,
        cloneAllLabels,
        cloneAllTransLabels,
        deleteAllRepresentations,
        deleteAllLabels,
        drawAllCaptions,
        removeAllCaptions
    } = commonRepresentations()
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

    const redrawStage = async () => {

        const project_representations = getAllRepresentations()

        const repr_msrs = []
        const trans_msrs = []
        const repr_labels = []
        const trans_labels = []

        // for each clip / transition
        // DRAW REPRESENTATIONS & GET MEASUREMENTS / LABELS
        //
        // Awaited: cloneListOfRepresentations is genuinely async (it creates each
        // representation via the real plugin builders), so the camera reset below
        // would otherwise fire before anything existed yet -- the same "zoomed" race
        // fixed in createNewClip/cloneClip/createTransition/associateClipTrans.
        for(const clp of project_representations) {

            // clone all representations for this clip
            //
            // Phase 7i follow-up: wrapped in try/catch -- found by the user's own
            // manual testing of a reopened project with transitions/fades: a
            // single clip/transition whose own cloneListOfRepresentations call
            // rejected used to abort this ENTIRE for-of loop (an unhandled
            // rejection propagating straight out of `await`), silently skipping
            // every clip/transition still left to process -- exactly the "no
            // more representation in the rest of the project" symptom reported.
            // cloneListOfRepresentations itself now isolates per-representation
            // failures too (commonRepresentations.js, same pass) -- this is the
            // second, outer layer of the same defense, for whatever might still
            // throw between clips.
            try {
                await cloneListOfRepresentations(clp)
            } catch (e) {
                console.error(`redrawStage: failed to redraw clip/transition "${clp.id}" (skipping, others still processed): ${e.message}`)
            }

            // separate representation measurements/labels from transition ones --
            // every item in clp.others/clp.labels belongs to clp itself, so clp's own
            // type already answers this directly, no need to string-match the item's
            // id. Tag each with its parent's id (shallow copy, so the tag doesn't leak
            // onto the real storage objects) -- once merged across every clip/
            // transition below, that's the only way left to recover it.
            if(clp.type === 'clip') {
                repr_msrs.push(...clp.others.map(o => ({ ...o, parentId: clp.id })))
                repr_labels.push(...clp.labels.map(l => ({ ...l, parentId: clp.id })))
            } else {
                trans_msrs.push(...clp.others.map(o => ({ ...o, parentId: clp.id })))
                trans_labels.push(...clp.labels.map(l => ({ ...l, parentId: clp.id })))
            }

        }

        //console.log(repr_msrs, trans_msrs)

        // DRAW MEASUREMENTS
        // Phase 7i follow-up: all four calls below now awaited (cloneAllMeasurements/
        // cloneAllLabels/cloneAllTransLabels all return their own promise as of
        // this same pass) -- found by the user's own manual testing that
        // undo/redo cycled in quick succession could otherwise overlap a still-
        // in-flight redraw with the NEXT one's own teardown, the same creation-
        // vs-deletion race already fixed repeatedly elsewhere in this migration.
        // cloneAllTransLabels also has a real ORDERING dependency on
        // cloneAllLabels specifically (its own Molstar branch clones from
        // whatever cloneAllLabels just drew, via copy_of) -- sequential awaits
        // guarantee that regardless of backend, not just by accident of
        // fire-and-forget timing.
        //
        // first create representation measurements
        await cloneAllMeasurements(repr_msrs)

        // then create transition measurements
        await cloneAllMeasurements(trans_msrs)

        // DRAW LABELS
        // first create representation labels
        await cloneAllLabels(repr_labels)

        // then create transition labels (we need info from representation labels)
        await cloneAllTransLabels(trans_labels)

        // fit the camera to the whole structure
        const m = await getMolstarModules()
        m.getMolstarStage().managers.camera.reset()

    }

    // Phase 7i follow-up: now `async`/awaited throughout -- undo/redo wiring for
    // Molstar (MolstarViewport.vue, same pass) makes this a genuinely exercised
    // path there for the first time. `deleteAllRepresentations` now returns its
    // own promise (commonRepresentations.js, same pass) instead of firing and
    // forgetting -- awaited here so `redrawStage` doesn't start creating the
    // redrawn representations before the old ones actually finished being torn
    // down, the same "zoomed"-race class of bug already fixed repeatedly
    // elsewhere in this migration for creation, just in reverse order here.
    const loadAndDraw = async (str) => {

        closeModal('labels')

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

        //console.log(str)

        // delete all representations
        await deleteAllRepresentations()

        // delete all labels
        deleteAllLabels()

        // redraw everything
        await redrawStage()

        // DRAW CAPTIONS
        removeAllCaptions()
        if(str.captions.length > 0) drawAllCaptions(str.captions)

        // settings
        document.querySelector("#viewport").style.backgroundColor = '#' + str.settings.bgColor
        // cameraType is not set here: Molstar carries the projection mode per camera
        // snapshot (matrixToSnapshot's `mode` param), so the orientation applied by
        // the dirty trick below already carries it.

        // Ambient occlusion has a persistent stage-level setting under Molstar, so
        // undo/redo has to re-apply it or `settings.ambientOcclusion` and what is on
        // screen drift apart (tools/AmbientOcclusion.vue only applies on mount).
        // `?? true` because history entries captured before this setting existed
        // carry no such key.
        getMolstarModules().then((m) => {
            m.setAmbientOcclusion(m.getMolstarStage(), str.settings.ambientOcclusion ?? true)
        })

        // redraw timeline just in case
        timeline.object.redraw()

        // dirty trick for updating frame actions (this is what applies the visibility of the
        // current moment to everything just recreated); then wait until it has been drawn
        var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        await new Promise(resolve => setTimeout(resolve, 1))
        timeline.object.setTime(ct)
        const m = await getMolstarModules()
        await waitForNextDraw(m.getMolstarStage())

    }

    const redrawToCurrent = () => {
        redrawAgain = true
        if(redrawLoop) return redrawLoop

        // started on a microtask so `finally` can never run before this assignment
        // (which would leave redrawLoop stuck on an already-finished promise)
        redrawLoop = Promise.resolve().then(async () => {
            setStageHidden(true)
            try {
                while(redrawAgain) {
                    redrawAgain = false
                    const item = getCurrent()
                    const str = JSON.parse(history.structure.filter(entry => entry.id === item.id)[0].obj)
                    try {
                        await loadAndDraw(str)
                    } catch (e) {
                        console.error(`undo/redo: failed to redraw history item "${item.id}": ${e.message}`)
                    }
                }
            } finally {
                setStageHidden(false)
                redrawLoop = null
            }
        })

        return redrawLoop
    }

    const undo = async () => {

        const index = getIndex()

        const itemC = getCurrent()

        if(index === 0 && itemC.action === 'first') {
            console.log('already at the begginning of history')
            return false
        }

        getPrevious()

        await redrawToCurrent()

        setSaved(false)

    }

    const redo = async () => {

        const index = getIndex()

        if(index === history.stack.length - 1 ) {
            console.log('already at the end of history')
            return false
        }

        getNext()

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