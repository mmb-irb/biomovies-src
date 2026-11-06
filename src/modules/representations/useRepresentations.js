import { ref, computed } from 'vue'
import { appToast } from '@/modules/common/notify'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import useLabels from '@/modules/structure/useLabels'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { reprSelection, selectionOfProperties, reprDrawProps } from '@/modules/structure/stageDiff'
import { revealCursor } from '@/modules/timeline/timelineZoom'
import globals from '@/globals'
// The molstar/* modules this file needs all transitively pull in the real `molstar`
// package, which Main.vue's `defineAsyncComponent(() => import(MolstarViewport))`
// keeps out of the app's normal startup path. This module is imported unconditionally
// by the always-mounted DynamicRepresentation.vue, so a static import here would undo
// that. Loaded lazily instead, resolved once and cached; by the time it can run
// (Controls.vue only renders once MolstarViewport.vue's onMounted has set stageLoaded)
// the module graph is already loaded, so the import() resolves from the bundler's cache.

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useRepresentations'),
            import('@/modules/molstar/drawRepresentation'),
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useComponents'),
            import('@/modules/molstar/useSelections')
        ]).then(([entityRefsMod, reprMod, drawMod, stageMod, componentsMod, selectionsMod]) => ({
            getMolstarRef: entityRefsMod.default().getRef,
            removeMolstarRef: entityRefsMod.default().removeRef,
            resolveColorSchemeName: reprMod.resolveColorSchemeName,
            resolveMolstarType: drawMod.resolveMolstarType,
            styleParams: drawMod.styleParams,
            getMolstarStage: stageMod.default().getStage,
            getCurrentStructureRef: componentsMod.getCurrentStructureRef,
            getComponentParentRef: componentsMod.getComponentParentRef,
            ...reprMod.default(),
            ...selectionsMod.default()
        }))
    }
    return molstarModulesPromise
}

// Phase 7d: found via the user's own manual testing -- dragging the distance slider
// (vs. a single click) fired a burst of rapid setSelectionRepresentation calls, each
// independently racing to commit/possibly-delete-and-recreate the SAME selection
// component. Molstar's own state.updateTree() does serialize the actual tree
// mutations (mol-state/state.js's own internal AsyncQueue), but each call in the
// burst still independently builds its own update against whatever the tree looked
// like at THAT call's synchronous build step -- an intermediate tick landing on an
// empty selection is correctly caught by createComponentFromSelection's own
// pre-check (7c-iii-b) and warned on, but a rapid enough burst still visibly
// produced "Node '...' is not present in the tree" -- a live representation's own
// parent component ending up gone mid-drag, with every later tick's build then
// targeting a ref that no longer existed. Debounced per repname instead of trying to
// make every individual tick provably safe: only the LAST value in a burst actually
// reaches Molstar, so at most one createComponentFromSelection call for a given
// representation is ever in flight at a time -- eliminates bursts of overlapping
// commits by construction, not just the one reported symptom of them. Scoped to
// this function only (not opacity/radius/color/type/visibility) since those are all
// plain in-place `.update()` calls with no delete/recreate path -- selection changes
// are the one operation that can make a ref disappear out from under a later call.
// repname -> { timer, resolve } of the update waiting for its timer
let selectionUpdateTimers = new Map()

// A redraw from storage (undo/redo, structure/stageDiff.js) keeps the representations that did not change: a
// selection change still waiting for its timer would land afterwards on a representation the redraw just synced (the
// one undone, or the same id drawn again), so the redraw drops the waiting ones first (the storage already has their
// selection: the redraw compares against it). Their promises resolve to false, like those of the updates a newer one
// replaces, so nothing chained on them (the interactions refresh) runs, and a command waiting for them goes on.
export const cancelPendingSelectionUpdates = () => {
    selectionUpdateTimers.forEach(waiting => {
        clearTimeout(waiting.timer)
        waiting.resolve(false)
    })
    selectionUpdateTimers.clear()
}

let currentRepresentationName = ref(null)

export default function useRepresentations() {

    // the toasts through their bus, not PrimeVue's useToast(): the commands (modules/commands) call this module outside
    // a component's setup(), where useToast() throws
    const toast = appToast
    const { 
        //representationNames, 
        setClipBounds,
        storeNewRepresentation, 
        getRowKeyframes, 
        addFirstRepresentation, 
        getNextTimelineGap, 
        getPreviousTimelineGap,
        recalculateMaxMinKF,
        cloneRepresentationFromClip,
        removeClipStorage,
        nextEntityId,
        getLastRepresentationNames,
        setKeyframeOrientation,
        getKeyframeOrientation,
        getKeyframeInfo,
        cleanClipStorage,
        checkRepresentationVisibility,
        getNumberOfOnlyClips,
        getTransitionInitEnd,
        adjustTrajectorySettings,
        getAllRepresentations,
        getRepresentationOwnerKey,
        reassociateClipTrans,
        getLabels,
        getLabelsByClip,
        updateRepresentationListProp,
        checkTransAndModifyReprProp,
        getFrameOrientation,
        setKeyframeValue,
        moveTransOutToClip,
        splitTrajectorySettings,
        getJoinableClips,
        sameClipContent,
        joinTrajectorySettings,
        getStoredKeyframe,
        addRepresentationToList,
        removeRepresentationFromList,
        updateRepresentationList,
        checkTransAndInsertToRepr,
        checkTransAndDelFromRepr,
        checkTransAndModifyRepr
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { settings, timeline, setKeyframe, getProperty, setProperty, setCurrentClip, setSaved, getTimelineRow, pushKeyframesToRow, setKeyframeBound } = structureSettings()
    const { cloneLabel } = useLabels()
    const { cloneListOfRepresentations, cloneRepresentation, cloneListOfMeasurements, deleteRepresentation } = commonRepresentations()
    //const timelineStep = computed(() => settings.timelineStep)
    const currClip = computed(() => settings.currentClip)
    const kfPair = computed(() => settings.kfPair)

    const setCurrentRepresentation = (name) => {
        if(name) {
            const entry = getAllRepresentations().filter(item => item.id === name)[0]
            if(entry?.type === 'trans') {
                currentRepresentationName.value = null
            } else {
                currentRepresentationName.value = name
                console.log('setting current representation to ', name)
            }
        }

        if(name === null) {
            currentRepresentationName.value = null

            console.log('setting current representation to null')
        }
    }

    const checkIfKfsSameClip = () => {
        if(kfPair.value) {
            var g1 = getKeyframeInfo(kfPair.value.kfs[0].id).parentId
            return getKeyframeInfo(kfPair.value.kfs[1].id).parentId === g1
        }

        //console.log(kfPair.value)

        return true
    }

    // where a new / cloned clip goes, for the toasts
    const placementNote = (before) => before
        ? `The new clip will be added <strong>before this selected clip</strong>, if there is room.`
        : `The new clip will be added <strong>after this selected clip</strong>. If there is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`

    const noRoomBefore = () => {
        toast.add({
            severity:'warn',
            summary: 'No room before this clip',
            detail: `A new clip needs at least <strong>${globals.representations.t_gap / 1000} s</strong> free before the selected clip (a fade in or a transition attached to it takes that place). Move the clip to the right, or add the new clip after it.`,
            group: 'timeline',
            life: 15000
        });
        return false;
    }

    // Selects a keyframe from code (after a new / cloned / split / joined clip) the way a click does: the current
    // keyframe and settings.selectedKeyframe, which Fade In / Fade Out read. Only the first was set: after a join the
    // fades then read a keyframe of the clip just deleted (the joined clip's first keyframe was already selected on
    // screen, so clicking it again sent no selection event to update it).
    const selectKeyframe = (kf) => {
        setKeyframe(kf)
        const stored = getStoredKeyframe(kf)
        setProperty('selectedKeyframe', stored ? { ...stored, orientation: JSON.parse(JSON.stringify(stored.orientation)) } : null)
    }

    // Adds a clip next to clip `anchor` at `times` ([start, end], ms), room the caller found or made on the timeline:
    // a copy of the anchor (its representations, measurements, labels and trajectory settings; `copy`) or a new clip
    // with the default representation (every atom in ball+stick, the trajectory settings reset). Both its keyframes
    // take the anchor's last camera, or its first when it goes `before` it. Then, as a click on it would: the cursor
    // on its first keyframe, selected, and the panel on it; one history entry (none with `skipHistory`). Returns its id.
    // The New Clip / Cloned Clip buttons (createNewClip, cloneClip) find the room next to the selected clip; the
    // editor's commands (modules/commands) make it by moving what follows (timeline/ripple.js).
    const insertClip = async (anchor, times, { copy = false, before = false, skipHistory = false } = {}) => {

        // where the cursor was: an undo puts it back there (structureHistory.js pushToHistory)
        const cursorFrom = timeline.object.getTime()
        const name = `id_${nextEntityId()}`

        // Every Mol* creation below is awaited before the cursor goes to the clip: what appears moments after the
        // camera is set could still disturb it (the new clip first showed "zoomed" instead of at the anchor's
        // orientation, until the cursor moved again).
        if(copy) {
            // the anchor's content with new ids (and the pairs old id -> new id of its labels and measurements)
            const cloned = cloneRepresentationFromClip(anchor, name)
            await cloneListOfRepresentations(cloned.clip)
            await cloneListOfMeasurements(cloned.clip, cloned.others)
            const labels = getLabelsByClip(anchor)
            await Promise.all(labels.map(o => cloneLabel(o.name, cloned.labels.filter(item => item.old === o.name)[0].new)))
        } else {
            // The default representation (globals.representations.initSettings) is stored with style 'licorice' (NGL's
            // default): a new clip's is drawn and stored as ball+stick, as the project's first clip and the panel's +
            // button do (licorice is a style of the list since 0.11.3, not the default).
            const first_repr_id = `id_${nextEntityId()}`
            addFirstRepresentation(name, first_repr_id)
            const ballStickStyle = globals.style.find(item => item.id === 'ball+stick')
            updateRepresentationListProp(name, first_repr_id, 'style', ballStickStyle)
            updateRepresentationListProp(name, first_repr_id, 'radius', ballStickStyle.radius.def)
            await cloneRepresentation(first_repr_id, ballStickStyle.id, {
                sele: globals.representations.initRepresentation.properties.sele,
                radius: ballStickStyle.radius.def / 10,
                opacity: 1,
                visible: true,
                color: globals.representations.initRepresentation.properties.color
            })
        }

        // the camera: where the anchor ends, or where it starts when the new clip goes before it
        const anchorKeyframes = getRowKeyframes(anchor)
        storeNewRepresentation(name, before ? anchorKeyframes[0].orientation : anchorKeyframes[1].orientation, times)
        const newKeyframes = getRowKeyframes(name)
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)
        // the drag limits of its keyframes and of its neighbours' towards them
        newKeyframes.forEach(kf => recalculateMaxMinKF(kf.id))

        // a new clip's trajectory settings start again (a copy keeps the anchor's)
        if(!copy) adjustTrajectorySettings(anchor, name)

        // The cursor on its first keyframe (on its last one if the cursor is already there: setTime only redraws on a
        // change), then the keyframe selected: a time change clears the selection, so the selection comes second.
        // (The New Clip button used to select first, which left nothing selected.)
        const onFirst = timeline.object.getTime() !== newKeyframes[0].val
        timeline.object.setTime(onFirst ? newKeyframes[0].val : newKeyframes[1].val)
        revealCursor(timeline.object)
        selectKeyframe(onFirst ? newKeyframes[0].id : newKeyframes[1].id)
        setCurrentRepresentation(name)

        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'clip', action: 'add', item_name: name }, { from: cursorFrom })
        }
        return name
    }

    // The New Clip / Cloned Clip buttons and menu items: the selected clip (a whole clip, or one of its keyframes) is
    // the anchor; the new one goes in the room after it (in the gap after it, or at the end of the timeline when there
    // is none) or before it (only when there is room, getPreviousTimelineGap). `copy`: cloned.
    const addClipNextToSelected = async (position, copy) => {

        const before = position === 'before'

        if(!currClip.value) {
            toast.add({
                severity:'warn', 
                summary: 'No clip selected', 
                detail: copy ? `Please select the clip to clone. ${placementNote(before)}` : `Before creating a new clip, an existing one must be selected. ${placementNote(before)}`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        if(!checkIfKfsSameClip()) {
            toast.add({ 
                severity:'warn', 
                summary: 'Keyframes must belong to the same clip', 
                detail: `Before creating a new clip, an existing one must be selected, and the two keyframes must belong to this same clip. ${placementNote(before)}`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        // a Ctrl + click on a transition or fade bar selects it as a whole too: a new clip used to throw then (its
        // trajectory settings were read from the transition, which has none)
        if(getAllRepresentations().find(item => item.id === currClip.value)?.type !== 'clip') {
            toast.add({ 
                severity:'warn', 
                summary: 'Not a clip', 
                detail: `A transition or a fade is selected: select a <strong>clip</strong> to add the new clip next to it. ${placementNote(before)}`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        // checked before anything is created
        const anchorKeyframes = getRowKeyframes(currClip.value)
        const placementBefore = before ? getPreviousTimelineGap(anchorKeyframes) : null
        if(before && !placementBefore) return noRoomBefore()
        const times = before ? placementBefore.new_keyframes : getNextTimelineGap(anchorKeyframes).new_keyframes

        console.log(copy ? 'Clone current clip' : 'New clip')
        return insertClip(currClip.value, times, { copy, before })
    }

    // `position`: 'after' or 'before' the selected clip (addClipNextToSelected)
    const createNewClip = (position = 'after') => addClipNextToSelected(position, false)
    const cloneClip = (position = 'after') => addClipNextToSelected(position, true)

    // Splits the selected clip (a whole clip, Ctrl + click, as for removing it) in two at the timeline cursor (Ctrl +
    // click puts it where the clip was clicked): the clip ends there, and an exact copy of it (its representations,
    // measurements and labels) starts one step later (items on the timeline are one step apart) and ends where the clip
    // ended. What plays does not change: the camera at the cursor (between the clip's two keyframe orientations) ends
    // the first part and starts the second, a trajectory goes on from the frame it had reached (structureStorage
    // splitTrajectorySettings), and a transition or fade out after the clip now follows the second part
    // (moveTransOutToClip). Each part lasts at least globals.representations.split_min.
    const splitClip = async () => {

        const clip = currClip.value
        const isClip = clip && getAllRepresentations().some(item => item.id === clip && item.type === 'clip')
        if(!isClip || !checkIfKfsSameClip()) {
            toast.add({
                severity:'warn',
                summary: 'No clip selected',
                detail: `Select the clip to split with a <strong>double click</strong> (or Ctrl + click), at the point where it must be cut: the cursor goes there. The clip ends at the cursor and an identical copy of it starts right after.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        const step = globals.timeline.step
        const time = Math.round(timeline.object.getTime() / step) * step

        const kfs = getRowKeyframes(clip)
        const start = kfs[0].val
        const end = kfs[1].val
        const min = globals.representations.split_min
        if(end - start < 2 * min + step) {
            toast.add({
                severity:'warn',
                summary: 'Clip too short to split',
                detail: `Each part of a split clip must last at least <strong>${min / 1000} s</strong>; this clip lasts ${(end - start) / 1000} s.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }
        if(time - start < min || end - (time + step) < min) {
            const inside = time > start && time < end
            toast.add({
                severity:'warn',
                summary: inside ? 'Too close to the end of the clip' : 'The cursor is not on the selected clip',
                detail: inside
                    ? `Each part of a split clip must last at least <strong>${min / 1000} s</strong>: double click the clip further from its start and its end.`
                    : `The clip is cut at the timeline cursor: <strong>double click the clip</strong> (or Ctrl + click it) where it must be cut (it selects the clip and moves the cursor there).`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        console.log("Split clip")

        const new_clip_name = `id_${nextEntityId()}`
        // the camera at the cursor (a plain copy: the interpolation gives a Matrix4) and at the clip's end
        const orientationAt = { elements: Array.from(getFrameOrientation(time, clip).elements) }
        const orientationEnd = JSON.parse(JSON.stringify(kfs[1].orientation))

        // storage: the copy, the transition / fade out after the clip, the trajectory frames (before the keyframes move)
        const clonedRepr = cloneRepresentationFromClip(clip, new_clip_name)
        moveTransOutToClip(clip, new_clip_name, clonedRepr.others, clonedRepr.labels)
        splitTrajectorySettings(clip, new_clip_name, time, time + step)

        // the first part ends at the cursor (storage and the timeline's own copy of the keyframe)
        const row = getTimelineRow(getProperty('currentFile'))
        setKeyframeValue(kfs[1].id, time)
        const rowKf = row.keyframes.find(item => item.id === kfs[1].id)
        if(rowKf) rowKf.val = time
        setKeyframeOrientation(kfs[1].id, orientationAt)

        // the second part, from one step after the cursor to the clip's old end
        storeNewRepresentation(new_clip_name, orientationAt, [time + step, end])
        const newKeyframes = getRowKeyframes(new_clip_name)
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)
        setKeyframeOrientation(newKeyframes[1].id, orientationEnd)

        // drag limits of the four keyframes and of their neighbours
        ;[kfs[0].id, kfs[1].id, newKeyframes[0].id, newKeyframes[1].id].forEach(id => recalculateMaxMinKF(id))

        // draw the copy, as cloneClip does (after the storage: its own model takes its frame from it)
        await cloneListOfRepresentations(clonedRepr.clip)
        await cloneListOfMeasurements(clonedRepr.clip, clonedRepr.others)
        const lbls = getLabelsByClip(clip)
        if(lbls.length) {
            await Promise.all(lbls.map(o => cloneLabel(o.name, clonedRepr.labels.filter(item => item.old === o.name)[0].new)))
        }

        // cursor on the first keyframe of the second part, selected (as cloneClip); an undo puts it back at the cut
        const cursorFrom = timeline.object.getTime()
        timeline.object.setTime(newKeyframes[0].val)
        selectKeyframe(newKeyframes[0].id)
        setCurrentRepresentation(new_clip_name)

        toast.add({
            severity:'info',
            summary: 'Clip split',
            detail: `The clip now ends at the cursor, and an <strong>identical copy</strong> of it plays from there to where it ended.`,
            group: 'timeline',
            life: 8000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'split', item_name: new_clip_name }, { from: cursorFrom })

    }

    // Joins two consecutive clips in one (the opposite of splitClip): the selection is the last keyframe of a clip and
    // the first keyframe of the clip right after it (no transition or fade between them, structureStorage
    // getJoinableClips). The first clip takes the place of both: it ends where the second ended, with the second's last
    // orientation, and keeps its own representations, measurements and labels -- when the second clip shows something
    // else, which is then lost, the user is asked first. A transition or fade out after the second clip now follows the
    // joined one; a trajectory playing in both gets both ranges (structureStorage joinTrajectorySettings).
    const joinClips = async () => {

        const pair = getJoinableClips(getProperty('multipleKFsPush'))
        if(!pair) {
            toast.add({
                severity:'warn',
                summary: 'Select two consecutive clips',
                detail: `Select the <strong>last keyframe of a clip</strong> and, with <strong>Shift + click</strong>, the <strong>first keyframe of the clip right after it</strong>. There can be no transition or fade between them.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        const { first, second } = pair
        const same = sameClipContent(first, second)
        if(!same && !(await window.ipcRenderer.invoke('confirm-warning', 'The two clips do not show the same representations. The joined clip keeps those of the first clip: the representations, measurements and labels of the second one will be lost.'))) return false

        console.log("Join clips")

        const kfsFirst = getRowKeyframes(first)
        const kfsSecond = getRowKeyframes(second)
        const end = kfsSecond[1].val
        const orientationEnd = JSON.parse(JSON.stringify(kfsSecond[1].orientation))
        const secondEntry = getAllRepresentations().find(item => item.id === second)
        const firstEntry = getAllRepresentations().find(item => item.id === first)
        const trans_out = secondEntry.trans_out

        // trajectory, before the second clip goes
        joinTrajectorySettings(first, second)

        // the transition / fade out after the second clip now follows the first. Same content: its copies of the
        // second clip's entities become copies of the first's (same order), nothing redrawn; otherwise new copies
        if(trans_out) {
            if(same) {
                const pairs = (key) => secondEntry[key].map((item, i) => ({ old: item.id, new: firstEntry[key][i]?.id }))
                moveTransOutToClip(second, first, pairs('others'), pairs('labels'))
            } else {
                await relinkTransition(trans_out, first, 'out', 'init')
            }
        }

        // the second clip goes (storage, keyframes, frames, stage, timeline)
        const ownIds = [...secondEntry.list.map(r => r.name), ...secondEntry.others.map(o => o.id), ...secondEntry.labels.map(l => l.id)]
        removeClipStorage(second)
        removeRegisteredRepresentations(ownIds)
        const row = getTimelineRow(getProperty('currentFile'))
        row.keyframes = row.keyframes.filter(item => item.clip !== second)

        // the first clip ends where the second ended
        setKeyframeValue(kfsFirst[1].id, end)
        const rowKf = row.keyframes.find(item => item.id === kfsFirst[1].id)
        if(rowKf) rowKf.val = end
        setKeyframeOrientation(kfsFirst[1].id, orientationEnd)
        ;[kfsFirst[0].id, kfsFirst[1].id].forEach(id => recalculateMaxMinKF(id))

        // the selection held a keyframe that is gone
        setProperty('multipleKFs', [])
        setProperty('multipleKFsPush', [])
        setProperty('removeClip', { status: false, name: null })
        setProperty('kfPair', null)

        // cursor on the joined clip's first keyframe, selected (setTime to the time already shown refreshes nothing); an
        // undo puts it back where it was
        const cursorFrom = timeline.object.getTime()
        const startTime = kfsFirst[0].val
        if(timeline.object.getTime() === startTime) timeline.object.setTime(startTime + globals.timeline.step)
        timeline.object.setTime(startTime)
        selectKeyframe(kfsFirst[0].id)
        setCurrentRepresentation(first)
        timeline.object.redraw()

        toast.add({
            severity:'info',
            summary: 'Clips joined',
            detail: same
                ? `The two clips are now <strong>one clip</strong>.`
                : `The two clips are now <strong>one clip</strong>, with the representations of the first one.`,
            group: 'timeline',
            life: 8000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'join', item_name: first }, { from: cursorFrom })

    }

    const checkOrphanTransition = (trans) => {
        console.log(trans)

        let isOrphan = false
        let t
        if(trans.in) {
            // get from representations if trans.in has init === null && end === null
            t = getTransitionInitEnd(trans.in)
            if(t.init === null & t.end === null ) isOrphan = true
        }

        if(trans.out) {
            // get from representations if trans.out has init === null && end === null
            t = getTransitionInitEnd(trans.out)
            if(t.init === null & t.end === null ) isOrphan = true
        }

        return isOrphan

    }

    // Phase 7g-iii follow-up: found by the user's own manual testing -- removing a
    // clip associated with a transition (or re-associating one, associateClipTrans
    // below) never reached Molstar at all for the discarded representations/
    // measurements/labels this cleans up. Both callers already resolve the exact
    // id list to discard (cleanClipStorage/reassociateClipTrans, backend-agnostic),
    // but the removal itself was 100% NGL-only -- every one of those live nodes was
    // left behind under the Molstar backend, exactly why a transition orphaned by
    // removing one of its two associated clips kept showing that clip's own
    // supposedly-discarded representation instead of behaving like a fade.
    // Parent-aware deletion (delete the wrapping selection component, not just the
    // leaf representation/measurement/label node) mirrors deleteRepresentation's
    // own established reasoning (commonRepresentations.js, 7c-iii-c) exactly, and
    // works identically across all three entity kinds (confirmed via 7g-ii's own
    // research: a measurement/label's parent is the SAME kind of
    // MultiStructureSelectionFromBundle selection node a representation's is) --
    // kept local rather than delegating to that function since its own NGL branch
    // calls a representation-specific `.dispose()`, not the annotation-specific
    // `component.removeAnnotation()` labels need below.
    //
    // The "Show interactions" overlay of a representation is a SEPARATE sibling node under the structure
    // (not part of the representation's own selection subtree), so it has to be removed explicitly,
    // BEFORE its owner (it is found through the owner's ref). Only deleteRepresentation did that: removing a
    // clip, or re-associating a transition, left every overlay of the removed representations behind,
    // untracked and visible in every other clip (user report, residual.png / overlap.png).
    const removeMolstarEntities = (ids) => {
        getMolstarModules().then(async m => {
            const plugin = m.getMolstarStage()
            for(const id of ids) {
                const ref = m.getMolstarRef(id)
                if(!ref) continue
                try {
                    await m.removeInteractionsRepresentation(plugin, ref)
                    const parentRef = plugin.state.data.cells.get(ref)?.transform?.parent
                    await m.removeRepresentation(plugin, parentRef || ref)
                } catch (e) {
                    console.warn(`removeMolstarEntities: could not remove "${id}" (${e.message}), continuing`)
                }
                m.removeMolstarRef(id)
            }
        })
    }

    // shared by removeClip/associateClipTrans -- both already have an exact-id list
    // (from cleanClipStorage/reassociateClipTrans) for the representations/measurements
    // and labels a transition association is discarding, so these look each one up
    // directly instead of regex-sweeping every live representation/annotation on the stage
    const removeRegisteredRepresentations = (ids) => removeMolstarEntities(ids)

    const removeRegisteredLabels = (ids) => removeMolstarEntities(ids)

    // `skipHistory`: the caller removes several items at once and pushes a single history entry itself
    const removeClip = (clip, { skipHistory = false } = {}) => {
        console.log(`removing clip ${clip}`)

        // check if it's the only clip (it can happend when there is only a clip AND a transition)
        if(getNumberOfOnlyClips() < 2) {
            toast.add({ 
                severity:'warn', 
                summary: 'Unable to remove clip', 
                detail: `The last clip of the timeline can't be removed.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        // get clip bounds for recalculating min / max further
        setClipBounds(clip)

        // capture this clip's own representation/measurement/label ids *before*
        // removeClipStorage deletes its entry from persisted storage -- the live-NGL
        // cleanup below runs after that deletion, so this is the last point the exact
        // id list is still available
        const clipEntry = getAllRepresentations().filter(item => item.id === clip)[0]
        const ownIds = [...clipEntry.list.map(r => r.name), ...clipEntry.others.map(o => o.id)]
        const ownLabelIds = clipEntry.labels.map(l => l.id)

        // clean representations & representationNames from structureStorage
        const trans = removeClipStorage(clip)

        // if transition associated to clip, clean Storage representations 
        // and remove transitions representations from stage
        let ts
        if(trans.in) {
            ts = cleanClipStorage(clip, trans.in)
            removeRegisteredRepresentations([...ts.transitions, ...ts.measurements])
            removeRegisteredLabels(ts.labels)
        }
        if(trans.out) {
            ts = cleanClipStorage(clip, trans.out)
            removeRegisteredRepresentations([...ts.transitions, ...ts.measurements])
            removeRegisteredLabels(ts.labels)
        }

        // warn about orphan transitions
        const orphan = checkOrphanTransition(trans)
        if(orphan) {
            toast.add({ 
                severity:'warn', 
                summary: 'Orphan transition', 
                detail: `There is a <strong>transition with no clips associated</strong>. It's recommended to remove it from the timeline.`,
                group: 'timeline',
                life: 10000
            });
        }

        // remove clip's own representations & labels (ids captured above, before
        // storage deletion) -- storage's own .others[]/.labels[] for this clip were
        // already dropped wholesale by removeClipStorage above, no further cleanup
        // of the central store needed
        removeRegisteredRepresentations(ownIds)
        removeRegisteredLabels(ownLabelIds)

        const row = getTimelineRow(getProperty('currentFile'))
        row.keyframes = row.keyframes.filter(item => item.clip !== clip)

        timeline.object.redraw()

        // set current representation to the last one of the timeline
        // TODO: SET TO LAST BEFORE REMOVED?
        var last_repr = getLastRepresentationNames()
        //console.log(last_repr)
        
        setCurrentRepresentation(last_repr)

        setProperty('removeClip', { status: false, name: null })

        setCurrentClip(null)

        // set saved to false & update history
        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'clip', action: 'remove', item_name: clip })
        }
    }

    // Links `clip` to one side of `transition` (trans_type 'out': the transition goes after the clip, which becomes its
    // 'init'; 'in': before it, its 'end'): the copies the transition had of the clip on that side are replaced by copies
    // of `clip`'s representations, measurements and labels, in storage (reassociateClipTrans) and on the stage. Used by
    // associateClipTrans and joinClips.
    const relinkTransition = async (transition, clip, trans_type, clip_type) => {

        // update storage structure
        const result_storage = reassociateClipTrans(transition, clip, trans_type, clip_type)
        const trans_representations = result_storage.tr

        // CLEAN STAGE FROM DISCARDED REPRESENTATIONS
        if(trans_representations) {
            removeRegisteredRepresentations([...trans_representations.transitions, ...trans_representations.measurements])
            removeRegisteredLabels(trans_representations.labels)
        }

        // DRAW NEW REPRESENTATIONS
        //
        // Awaited (same reason createNewClip/cloneClip/createTransition already
        // are -- 7g-i/7g-ii/7g-iii's own follow-ups): the orientation-setting code
        // below (timeline.object.setTime) needs every Molstar-side creation this
        // function triggers to have already finished, or whatever appears moments
        // later can still visibly disturb the camera after it's been set. This was
        // the one remaining unconfirmed instance of that same race, found while
        // fixing the other three -- not yet exercised by the user's own testing at
        // the time, fixed proactively here since it's the identical, already-
        // confirmed pattern.
        const clip_to_clone = result_storage.nc
        const clip_trans_relation = result_storage.rel
        await Promise.all(clip_to_clone.list.map(o => {
            var newProps = {
                sele: reprSelection(o.properties),
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }

            var new_trans_name = clip_trans_relation.filter(item => item.clp === o.id)[0].trns
            return cloneRepresentation(new_trans_name, o.properties.style.id, newProps)
        }))

        // DRAW NEW MEASUREMENTS
        //
        // 'trans' (not 't') -- matches structureStorage.js's getMeasurements own
        // type convention ('trans'/'clip', confirmed by reading it in full) and
        // every other real call site in this file (cloneClip's own 'clip', this
        // function's sibling createTransition/createFadeIn/createFadeOut's own
        // 'trans'). The previous 't' here never matched anything, so under NGL
        // this would have crashed (getMeasurements returning nothing to clone from)
        // the first time this path actually had a measurement to carry over --
        // a pre-existing, unrelated bug found while awaiting this call, fixed
        // alongside it rather than left in place.
        var new_trans_params = result_storage.nt
        await cloneListOfMeasurements(new_trans_params)

        // DRAW NEW LABELS
        await Promise.all(new_trans_params.labels.map(o => (
            // pass new label id (previously created in representations)
            cloneLabel(o.copy_of, o.id)
        )))

    }

    const associateClipTrans = async (kf1, kf2) => {

        const kf1Info = getKeyframeInfo(kf1.id)
        const kf2Info = getKeyframeInfo(kf2.id)

        // error when both of the kf's belong to a transition
        if(kf1Info.parentKind === 'transition' && kf2Info.parentKind === 'transition') {
            toast.add({
                severity: 'warn',
                summary: 'Two transition keyframes provided',
                detail: `In order to <strong>associate</strong> a clip and a transition, <strong>one of the keyframes</strong> must belong to a <strong>clip</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        // error when none of the kf's belong to a transition
        if(kf1Info.parentKind !== 'transition' && kf2Info.parentKind !== 'transition') {
            toast.add({
                severity: 'warn',
                summary: 'Two clip keyframes provided',
                detail: `In order to <strong>associate</strong> a clip and a transition, <strong>one of the keyframes</strong> must belong to a <strong>transition</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        //console.log(kf1, kf2)

        let transition_to_associate, kf_trans, clip_to_associate, kf_clip

        // get kf transition and save transition_to_associate
        if(kf1Info.parentKind === 'transition') {
            kf_trans = kf1.id
            transition_to_associate = kf1Info.parentId
        } else {
            kf_trans = kf2.id
            transition_to_associate = kf2Info.parentId
        }

        //console.log('transition to associate: ' + transition_to_associate)

        // check type of trans kf (start: init / end: end)
        let trans_type = getKeyframeInfo(kf_trans).position === 'start' ? 'out' : 'in'
        //console.log('type of transition: ' + trans_type)

        // get kf clip and save clip_to_associate
        if(kf1Info.parentKind === 'clip') {
            kf_clip = kf1.id
            clip_to_associate = kf1Info.parentId
        } else {
            kf_clip = kf2.id
            clip_to_associate = kf2Info.parentId
        }

        //console.log('clip to associate: ' + clip_to_associate)

        // check type of clip kf (start: init / end: end)
        let clip_type = getKeyframeInfo(kf_clip).position === 'start' ? 'end' : 'init'
        //console.log('type of clip: ' + clip_type)

        // the two keyframes must face each other: the START of a transition with the END of a clip (the clip goes
        // before it) or the END of a transition with the START of a clip (after it). Any other pair linked the clip
        // on one side of the transition and the transition on the other side of the clip (trans_out of a clip that
        // is the transition's end), and copied the orientation onto the wrong keyframe
        if((trans_type === 'out') !== (clip_type === 'init')) {
            toast.add({
                severity: 'warn',
                summary: 'Keyframes not facing each other',
                detail: `Select the <strong>first keyframe of the transition and the last keyframe of the clip before it</strong>, or the <strong>last keyframe of the transition and the first keyframe of the clip after it</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        const transEntry = getAllRepresentations().find(item => item.id === transition_to_associate)
        const clipEntry = getAllRepresentations().find(item => item.id === clip_to_associate)

        // the clip already has ANOTHER transition (or fade) on this side: linking it here would leave that one still
        // pointing to the clip while the clip points to this one
        const current = clipEntry && clipEntry[`trans_${trans_type}`]
        if(current && current !== transition_to_associate) {
            toast.add({
                severity: 'warn',
                summary: 'Clip already has a transition',
                detail: `This clip already has a <strong>${trans_type === 'out' ? 'transition or fade out after it' : 'transition or fade in before it'}</strong>. Remove it before associating another one.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        // the same clip on both sides of the transition
        const other_side = clip_type === 'init' ? 'end' : 'init'
        if(transEntry && transEntry[other_side] === clip_to_associate) {
            toast.add({
                severity: 'warn',
                summary: 'Same clip on both sides',
                detail: `This clip is already on the <strong>other side</strong> of the transition. A transition must go between <strong>two different clips</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        await relinkTransition(transition_to_associate, clip_to_associate, trans_type, clip_type)

        // console.log(getAllRepresentations())

        // an undo puts the cursor back where it was
        const cursorFrom = timeline.object.getTime()
        timeline.object.setTime(kf1.val)

        toast.add({ 
            severity:'info', 
            summary: 'Association completed', 
            detail: `The selected transition and clip have been properly associated.`,
            group: 'timeline',
            life: 10000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'group', action: 'associate' }, { from: cursorFrom })
    }

    // Aligns keyframes of the selection (multipleKFs, see getAlignableKeyframes) by copying an orientation:
    // type 3: every other one gets the first one's; type 4: every other one gets the last one's ("first" / "last" in
    // time); type 5: every other one gets the orientation of the one under the timeline cursor (a plain click on a
    // keyframe puts the cursor there and shows it on the stage; Shift + click and the rectangle selection do not move
    // it). (Types 1 and 2, the last one from the first one and the other way round, were removed in 0.8.0: with two
    // keyframes they did what 3 and 4 do.)
    const reorientFrames = (type) => {

        const multKfs = getProperty('multipleKFs')

        if(multKfs.length < 2) {
            var submsg1 = type === 3 ? 'first one' : type === 4 ? 'last one' : 'one under the timeline cursor'
            toast.add({ 
                severity:'warn', 
                summary: 'Not enough keyframes selected', 
                detail: `Please <strong>select at least two keyframes</strong> for applying the orientation of the ${submsg1} to all the others.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        if(type === 4) multKfs.sort((a,b) => b.val - a.val)
        else multKfs.sort((a,b) => a.val - b.val)

        // get source and destination KFs
        const kf_src = type === 5 ? multKfs.find(kf => kf.val === timeline.object.getTime()) : multKfs[0]
        if(!kf_src) {
            toast.add({
                severity:'warn',
                summary: 'No selected keyframe under the cursor',
                detail: `Put the timeline cursor on the keyframe to copy: <strong>click it first</strong>, then add the others with <strong>Shift + click</strong> (or a rectangle selection), which do not move the cursor.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }
        const kf_dsts = multKfs.filter(kf => kf !== kf_src)
        // set KF orientation for the other kf of the clip. The SOURCE orientation is read from
        // storage by id, not from the selection entry: `multKfs` carries the timeline model's
        // copy of the orientation, which every earlier rotation left stale (only storage was
        // updated), so aligning copied the pose from BEFORE the user's last rotation of that
        // keyframe -- "Align first keyframe with the last one" looked like it did nothing.
        // (setKeyframeOrientation stores a copy, so the keyframes do not share one orientation.)
        const orientation = getKeyframeOrientation(kf_src.id)
        kf_dsts.forEach(kf => setKeyframeOrientation(kf.id, orientation))

        // dirty trick for "resetting" the timeline and show new representation when current kf is the one that must change
        var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        setTimeout(() => timeline.object.setTime(ct), 1 )

        const detail = `${kf_dsts.length === 1 ? 'The <strong>other keyframe</strong>' : `The <strong>other ${kf_dsts.length} keyframes</strong>`} of the selection ${kf_dsts.length === 1 ? 'has' : 'have'} been aligned with the <strong>${type === 3 ? 'first one' : type === 4 ? 'last one' : 'one under the cursor'}</strong>.`
        toast.add({ 
            severity:'info', 
            summary: 'Keyframes reoriented', 
            detail,
            group: 'timeline',
            life: 10000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'keyframe', action: 'modify', item_name: kf_dsts.map(kf => kf.id).join(',') })

    }

    // Phase 7g-i: real per-tick visibility sweep for the Molstar backend --
    // "clip"/"transition" is pure application bookkeeping, not an NGL or Molstar
    // concept (confirmed by dedicated research: this app attaches every clip's
    // AND every transition's representations to one single, shared structure,
    // and fakes "the current clip" entirely by sweeping every known id's own
    // visibility every tick). molstar/useEntityRefs.js already mirrors ngl/
    // useEntityRefs.js's exact id->ref shape (7c-ii-a), so this reuses the SAME
    // id lists (`ownIds`/`otherIds`, already derived from storage, backend-
    // agnostic) and just resolves+sets through the Molstar registry/setter
    // instead of NGL's -- no new bookkeeping needed, only a second target for
    // an already-correct sweep. `setRepresentationVisibility` (molstar/
    // useRepresentations.js) is synchronous once resolved (a plain
    // `updateCellState` call, no commit to await), so this fires the whole
    // sweep in one microtask once getMolstarModules()'s cached promise settles,
    // not once per id.
    const setRepresentationsVisibility = (clip, status) => {
        // set all representations (and measurements) in the group 'clip' to status,
        // unless explicitly marked non-visible in storage
        const clipEntry = getAllRepresentations().filter(item => item.id === clip)[0]
        const ownIds = [...clipEntry.list.map(r => r.name), ...clipEntry.others.map(o => o.id)]

        // set every representation (and measurement) NOT in 'clip' to the opposite status
        const otherIds = getAllRepresentations().filter(item => item.id !== clip)
            .flatMap(item => [...item.list.map(r => r.name), ...item.others.map(o => o.id)])

        getMolstarModules().then(m => {
            const plugin = m.getMolstarStage()
            ownIds.forEach(id => {
                if(checkRepresentationVisibility(clip, id) === false) return
                const ref = m.getMolstarRef(id)
                if(ref) m.setRepresentationVisibility(plugin, ref, status)
            })
            otherIds.forEach(id => {
                const ref = m.getMolstarRef(id)
                if(ref) m.setRepresentationVisibility(plugin, ref, !status)
            })
        })
    }

    // Phase 7g-i: same sweep, for labels -- mirrors setRepresentationsVisibility
    // above exactly (labels have no persisted "explicitly hidden" flag the way a
    // clip's own representations do, so no checkRepresentationVisibility-style
    // guard is needed here, matching NGL's own version).
    const setLabelsVisibility = (representation, status) => {
        getMolstarModules().then(m => {
            const plugin = m.getMolstarStage()
            getLabels().forEach(label => {
                const ref = m.getMolstarRef(label.name)
                if(ref) m.setRepresentationVisibility(plugin, ref, label.repr === representation ? status : !status)
            })
        })
    }

    // Phase 7c-iii-b/7d: `selection` is whatever DynamicRepresentation.vue's own
    // selection dropdown/custom-text setters already pass NGL today -- a biomovies
    // keyword id ('water', '*', 'sidechain', ...) for the dropdown case, a free-text
    // string for the plain 'custom' case, or (7d) a `{distBased, base, distance,
    // wholeRes}` descriptor for the distance-based custom case (built by
    // DynamicRepresentation.vue's own getDistBasedSel(), see there for why it can't
    // just return an NGL-style selection string the way it does for the NGL
    // backend). `m.resolveSelectionQuery` (useSelections.js) tries the keyword
    // table first, then falls back to useSelections.js's own range+chain
    // custom-text parser (Phase 7d's own deliberately narrow subset of NGL's
    // grammar) -- whichever throws last is what the surrounding try/catch below
    // reports, same "clear error, no crash" pattern every other seam function
    // already follows. No separate persisted-key bookkeeping needed: `repname`
    // IS the selection component's own key, the same key it was created with in
    // molstar/useComponents.js's bootstrap (7c-iii-b), so this always updates
    // that same component in place (7c-ii-b).
    //
    // Lifted the try-keyword-then-fall-back-to-custom-text logic itself into
    // useSelections.js's own resolveSelectionQuery (Phase 7i follow-up) -- a
    // second, local copy of it living only here is exactly how
    // commonRepresentations.js's own cloneRepresentation ended up calling
    // `getKeywordSelection` directly with no fallback at all, silently dropping
    // every custom-selection representation on project reopen/clone.

    // Returns a Promise resolving once the actual, debounced update has committed (to true), or once it is dropped (to
    // false: a newer update of the same representation replaced it, a redraw cancelled it, or the representation is
    // gone) -- so that what must run AFTER the selection genuinely changes (the "Show interactions" refresh,
    // changeSelectionRepresentation) can chain onto it instead of guessing how long the debounce takes, and a command
    // can wait for it. `delay`: the debounce (the panel's controls; a command has no burst to absorb: 0).
    const setSelectionRepresentation = (repname, selection, delay = globals.timeOutHistory) => {
        const waiting = selectionUpdateTimers.get(repname)
        if(waiting) {
            clearTimeout(waiting.timer)
            waiting.resolve(false)
        }
        return new Promise((resolve) => {
            const timer = setTimeout(() => {
                selectionUpdateTimers.delete(repname)
                getMolstarModules().then(async (m) => {
                    const ref = m.getMolstarRef(repname)
                    if(!ref) { resolve(false); return }
                    try {
                        const query = m.resolveRepresentationSelection(selection)
                        // same parent as the component it replaces (its owner's structure), see molstar/useComponents.js
                        const plugin = m.getMolstarStage()
                        const parentRef = await m.getComponentParentRef(plugin, m.getCurrentStructureRef(), repname, getRepresentationOwnerKey(repname))
                        await m.createComponentFromSelection(plugin, parentRef, query, repname)
                    } catch (e) {
                        console.warn(e.message)
                    }
                    resolve(true)
                })
            }, delay)
            selectionUpdateTimers.set(repname, { timer, resolve })
        })
    }

    // The setters below return the promise of their Mol* update, resolved once it has committed: the cores further
    // down (changeRepresentation) wait for one before building the next.
    const setOpacityRepresentation = (repname, opacity) => getMolstarModules().then(m => {
        const ref = m.getMolstarRef(repname)
        if(ref) return m.setRepresentationOpacity(m.getMolstarStage(), ref, opacity / 100)
    })

    // New feature (user-requested): "Show interactions" toggle
    // (DynamicRepresentation.vue). Molstar-only -- re-implements Molstar's own
    // default click-to-focus overlay (disabled app-wide, per the user's own
    // earlier request) as an explicit per-representation switch instead (see
    // molstar/useRepresentations.js's own setInteractionsVisible for the full
    // reasoning). NGL has no equivalent concept to fall back to, so this is
    // simply a no-op under that backend rather than a silent partial feature.
    const setInteractionsRepresentation = (repname, visible) => getMolstarModules().then(async (m) => {
        const ref = m.getMolstarRef(repname)
        if(!ref) return
        try {
            await m.setInteractionsVisible(m.getMolstarStage(), ref, visible)
        } catch (e) {
            console.warn(e.message)
        }
    })

    // Phase 7c-iii-a: found by the user's own manual testing that a flat /10 (NGL's
    // own scale, an absolute Angstrom-ish radius) doesn't correspond to anything
    // sensible on the Molstar side -- confirmed by reading both size themes' own PD
    // defaults (node_modules/molstar/lib/mol-theme/size/{uniform,physical}.js):
    // 'uniform'.value is an absolute size (default 1, range 0-20, same *kind* of
    // number NGL's radius already is) but 'physical'.scale (ball+stick/spacefill,
    // the two style types actually reachable here with hasRadius true) is a
    // *multiplier* on each atom's own real van-der-Waals radius (default 1) --  a
    // completely different concept than an absolute radius, which is why /10 (giving
    // 0.1-0.6 for ball+stick's own 1-6 slider) only ever shrunk atoms to 10-60% of
    // real size and never looked "normal" at any slider position. Both themes'
    // *own* PD defaults happen to be exactly 1.0 either way, so normalizing the
    // slider by *this representation type's own biomovies-declared default*
    // (globals.js's style[].radius.def, already known by the caller -- see
    // DynamicRepresentation.vue's radius setter) maps the slider's default position
    // onto each theme's own natural "normal" appearance (full physical vdW size for
    // ball+stick/spacefill, matching what "spacefill" is actually supposed to mean),
    // and scales proportionally away from there -- correct for both themes at once,
    // without this seam needing to know which theme a given style resolves to.
    const setRadiusRepresentation = (repname, radius, styleId) => getMolstarModules().then(m => {
        const ref = m.getMolstarRef(repname)
        if(!ref) return
        const styleDef = globals.style.find(item => item.id === styleId)?.radius?.def
        return m.setRepresentationRadius(m.getMolstarStage(), ref, styleDef ? radius / styleDef : radius / 10)
    })

    const setColorRepresentation = (repname, colorScheme, color) => getMolstarModules().then(m => {
        const ref = m.getMolstarRef(repname)
        if(!ref) return
        // colorScheme is a biomovies scheme id ('sstruc', etc), not yet a
        // Molstar theme name -- resolveColorSchemeName (7c-ii-d) does that
        // translation; 'uniform' bypasses it the same way it does everywhere
        // else this polymorphic-color convention appears (resolveColorTheme,
        // drawRepresentation.js). DynamicRepresentation.vue's own color
        // dropdown already filters out scheme ids with no confirmed mapping
        // (just 'random' now) while this backend is active, but this still
        // guards against stale persisted state selecting one anyway (e.g. a
        // representation saved under NGL, then the flag flipped mid-session)
        // -- warns instead of leaving an unhandled promise rejection.
        let molstarColor
        try {
            molstarColor = colorScheme === 'uniform' ? color : m.resolveColorSchemeName(colorScheme)
        } catch (e) {
            console.warn(e.message)
            return
        }
        return m.setRepresentationColor(m.getMolstarStage(), ref, molstarColor)
    })

    // Phase 7c-iii-a: unlike NGL's own remove+recreate, Molstar's style switch is the in-place setRepresentationType
    // update established in 7c-ii-c -- same ref throughout, no removeRef/registerRef bookkeeping needed, and visibility
    // never needs recomputing/reapplying since the underlying node is never actually removed. The size goes back to the
    // new style's own default (setRepresentationType), which is the stored radius after a style change.
    const setMolecularRepresentation = (repname, molRepr) => getMolstarModules().then(m => {
        const ref = m.getMolstarRef(repname)
        if(!ref) return
        // DynamicRepresentation.vue's own style dropdown already filters out
        // ids with no confirmed Molstar mapping while this backend is active
        // (see its UNMAPPED_MOLSTAR_STYLES) -- this still guards against stale
        // persisted state selecting one anyway, same reasoning/pattern as
        // setColorRepresentation's own try/catch above.
        let molstarType
        try {
            molstarType = m.resolveMolstarType(molRepr)
        } catch (e) {
            console.warn(e.message)
            return
        }
        return m.setRepresentationType(m.getMolstarStage(), ref, m.getCurrentStructureRef(), molstarType, m.styleParams(molRepr))
    })

    const setVisibilityRepresentation = (repname, status) => getMolstarModules().then(m => {
        const ref = m.getMolstarRef(repname)
        if(ref) m.setRepresentationVisibility(m.getMolstarStage(), ref, status)
    })

    // The atoms a selection matches in the structure (any shape stageDiff.js selectionOfProperties gives), or a
    // SelectionError naming what was asked (useSelections.js checkSelection): a command checks a selection before it
    // changes anything.
    const checkRepresentationSelection = async (selection) => {
        const m = await getMolstarModules()
        return m.checkSelection(m.getMolstarStage(), m.getCurrentStructureRef(), selection)
    }

    // One change of a representation's selection, from the panel's selection controls (DynamicRepresentation.vue) or a
    // command: `changes` holds any of selection ({ name, id } of globals.selection), selectionText, distBased, distance
    // and wholeRes. The selection they ask for is checked against the structure first (useSelections.js
    // checkSelection), and only a valid one that matches atoms is stored, given to the transition copies and drawn:
    // { ok: true, atoms, drawn } (`drawn`: a promise, resolved once the stage has the new atoms). Otherwise nothing
    // changes: { ok: false, error }, the message naming what was asked. The panel used to store whatever was asked while
    // the stage kept the old atoms (a console warning only), and the representation was then lost at the next redraw.
    // `now`: drawn without the debounce of the panel's controls (setSelectionRepresentation). History and the saved
    // mark are the caller's.
    const changeSelectionRepresentation = async (clip, repr, changes, { now = false } = {}) => {
        const m = await getMolstarModules()
        // from here on nothing waits: two changes in a row (a blur and a click) each start from what the other stored
        const item = getAllRepresentations().find(entry => entry.id === clip)?.list.find(o => o.id === repr)
        if(!item) return { ok: false, error: `There is no representation ${repr} in ${clip}.` }
        const next = { ...item.properties, ...changes }
        const selection = selectionOfProperties(next)
        let atoms
        try {
            atoms = m.checkSelection(m.getMolstarStage(), m.getCurrentStructureRef(), selection)
        } catch (e) {
            if(e.name !== 'SelectionError') throw e
            return { ok: false, error: e.message }
        }
        // the descriptor of a distance-based selection is stored with it (what the redraw draws, stageDiff.js reprSelection)
        const stored = { ...changes, distSelection: (typeof selection === 'object') ? selection : '' }
        let copies = { in: null, out: null }
        Object.entries(stored).forEach(([prop, value]) => {
            updateRepresentationListProp(clip, repr, prop, value)
            copies = checkTransAndModifyReprProp(clip, repr, prop, value)
        })
        const delay = now ? 0 : globals.timeOutHistory
        // the "Show interactions" overlay follows the new atoms once they are drawn
        const draws = [setSelectionRepresentation(repr, selection, delay).then(applied => {
            if(applied && next.showInteractions) return setInteractionsRepresentation(repr, true)
        })]
        for(const copy of [copies.in, copies.out]) {
            if(copy) draws.push(setSelectionRepresentation(copy, selection, delay))
        }
        return { ok: true, atoms, drawn: Promise.all(draws) }
    }

    // The representation panel's other changes of a clip's representations (Controls.vue's + button,
    // DynamicRepresentation.vue) and the editor's commands on them (modules/commands/representationCommands.js), one
    // implementation for both. Each changes the representation in the storage, its copies in the transition or fade on
    // each side of the clip (structureStorage.js checkTransAnd...), and the stage, as for the clip on the stage: the
    // panel only edits that one, and the commands move the cursor to the clip first. The storage changes at once (a
    // history entry pushed right after the call has it); the promise returned resolves once Mol* has drawn everything.
    // History and the saved mark are the caller's.

    // Adds a representation with `properties` (all of them: representations/representationProperties.js) to clip
    // `clip`, hidden unless `visible`, with its copies; resolves to its id. The copies are drawn hidden: the timeline's
    // sweep shows them in their transition (until then they must not lie over the clip's).
    const addRepresentationToClip = async (clip, properties, { visible = true } = {}) => {
        const name = addRepresentationToList(clip, properties)
        const copies = checkTransAndInsertToRepr(clip, name, properties)
        if(!visible) {
            updateRepresentationList(clip, name, 'visible', false)
            checkTransAndModifyRepr(clip, name, 'visible', false)
        }
        const item = getAllRepresentations().find(entry => entry.id === clip).list.find(o => o.id === name)
        const drawProps = reprDrawProps(item)
        const draws = [cloneRepresentation(name, properties.style.id, drawProps)]
        for(const side of [copies.in, copies.out]) {
            if(side) draws.push(cloneRepresentation(side.representation, properties.style.id, { ...drawProps, visible: false }))
        }
        await Promise.all(draws)
        return name
    }

    // Removes representation `repr` from clip `clip`, with its copies (the caller makes sure the clip keeps one).
    const removeRepresentationFromClip = (clip, repr) => {
        removeRepresentationFromList(clip, repr)
        const copies = checkTransAndDelFromRepr(clip, repr)
        return Promise.all([repr, copies.in, copies.out].filter(Boolean).map(id => deleteRepresentation(id)))
    }

    // Changes some of a representation's properties besides its selection (changeSelectionRepresentation), in the
    // storage's shapes: style (an entry of globals.style; the radius goes back to the style's default), radius,
    // colorScheme (an entry of globals.colorScheme), color (the uniform scheme's, "#rrggbb"), opacity (0-1), visible and
    // showInteractions.
    const changeRepresentation = (clip, repr, changes) => {
        const item = getAllRepresentations().find(entry => entry.id === clip)?.list.find(o => o.id === repr)
        if(!item) return Promise.reject(new Error(`There is no representation ${repr} in ${clip}.`))
        let copies = { in: null, out: null }
        const store = (prop, value) => {
            updateRepresentationListProp(clip, repr, prop, value)
            copies = checkTransAndModifyReprProp(clip, repr, prop, value)
        }
        if(changes.style) {
            store('style', changes.style)
            // the new style's default radius, as the copies get (checkTransAndModifyReprProp)
            updateRepresentationListProp(clip, repr, 'radius', changes.style.radius ? changes.style.radius.def : null)
        }
        if(changes.radius !== undefined) store('radius', changes.radius)
        if(changes.colorScheme) store('colorScheme', changes.colorScheme)
        if(changes.color !== undefined) store('color', changes.color)
        if(changes.opacity !== undefined) store('opacity', changes.opacity)
        if(changes.showInteractions !== undefined) store('showInteractions', changes.showInteractions)
        if(changes.visible !== undefined) {
            updateRepresentationList(clip, repr, 'visible', changes.visible)
            copies = checkTransAndModifyRepr(clip, repr, 'visible', changes.visible)
        }
        // then the stage, one Mol* update after the other: each is built on the state the one before committed (a
        // radius built before a style change had committed would undo it)
        const p = item.properties
        const ids = [repr, copies.in, copies.out].filter(Boolean)
        return (async () => {
            for(const id of ids) {
                if(changes.style) await setMolecularRepresentation(id, p.style.id)
                if(changes.radius !== undefined) await setRadiusRepresentation(id, p.radius, p.style.id)
                if(changes.colorScheme || changes.color !== undefined) await setColorRepresentation(id, p.colorScheme.id, p.color)
                if(changes.opacity !== undefined) await setOpacityRepresentation(id, p.opacity * 100)
                if(changes.showInteractions !== undefined) await setInteractionsRepresentation(id, p.showInteractions)
            }
            // Shown on the stage only for the clip's own: a copy shows in its transition, by the timeline's sweep (the
            // panel used to show it at once, over the clip's); hidden, they all go at once.
            if(changes.visible !== undefined) {
                await setVisibilityRepresentation(repr, changes.visible)
                if(!changes.visible) await Promise.all([copies.in, copies.out].filter(Boolean).map(id => setVisibilityRepresentation(id, false)))
            }
        })()
    }

    return {
        currentRepresentationName,
        setCurrentRepresentation,
        createNewClip,
        cloneClip,
        insertClip,
        splitClip,
        joinClips,
        removeClip,
        reorientFrames,
        associateClipTrans,
        setRepresentationsVisibility,
        setLabelsVisibility,
        checkRepresentationSelection,
        changeSelectionRepresentation,
        addRepresentationToClip,
        removeRepresentationFromClip,
        changeRepresentation,
        removeRegisteredRepresentations,
        removeRegisteredLabels
    }

}