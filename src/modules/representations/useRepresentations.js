import { ref, computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import useLabels from '@/modules/structure/useLabels'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { reprSelection, selectionOfProperties } from '@/modules/structure/stageDiff'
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
let selectionUpdateTimers = new Map()

// A redraw from storage (undo/redo, structure/stageDiff.js) keeps the representations that did not change: a
// selection change still waiting for its timer would land afterwards on a representation the redraw just synced (the
// one undone, or the same id drawn again), so the redraw drops the waiting ones first (the storage already has their
// selection: the redraw compares against it). Their promises never resolve, like those of the updates a newer one
// replaces, so nothing chained on them (the interactions refresh) runs.
export const cancelPendingSelectionUpdates = () => {
    selectionUpdateTimers.forEach(timer => clearTimeout(timer))
    selectionUpdateTimers.clear()
}

let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const toast = useToast()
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
        getStoredKeyframe
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { settings, timeline, setKeyframe, getProperty, setProperty, setCurrentClip, setSaved, getTimelineRow, pushKeyframesToRow, setKeyframeBound } = structureSettings()
    const { cloneLabel } = useLabels()
    const { cloneListOfRepresentations, cloneRepresentation, cloneListOfMeasurements } = commonRepresentations()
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

    // bounds of a clip inserted before the selected one: the new clip's keyframes, the selected clip's first one and the
    // last one of the item before (recalculateMaxMinKF sets each keyframe's own bound and its neighbour's)
    const setBoundsBefore = (newKeyframes, selectedKeyframes, placement) => {
        const ids = [placement.prev_keyframe, newKeyframes[0].id, newKeyframes[1].id, selectedKeyframes[0].id].filter(Boolean)
        ids.forEach(id => recalculateMaxMinKF(id))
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

    // `position`: 'after' the selected clip (in the gap after it, or at the end of the timeline when there is no room)
    // or 'before' it (only when there is room, see getPreviousTimelineGap)
    const createNewClip = async (position = 'after') => {

        const before = position === 'before'

        if(!currClip.value) {
            toast.add({
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Before creating a new clip, an existing one must be selected. ${placementNote(before)}`,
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

        // checked before anything is created
        const placementBefore = before ? getPreviousTimelineGap(getRowKeyframes(currClip.value)) : null
        if(before && !placementBefore) return noRoomBefore()

        console.log("New clip")

        // new clip name
        const new_repr_name = `id_${nextEntityId()}`
        // id of the new clip's first (and only, at creation time) representation
        const first_repr_id = `id_${nextEntityId()}`
        // previous clip name (the new one will be exactly after this one)
        const prev_repr_name = currClip.value

        // Phase 7g-i follow-up: a real gap found by the user's own manual
        // testing -- this used to call currComp.addRepresentation(...) directly,
        // a raw NGL call with no Molstar branch at all, so a brand-new clip's
        // first representation was never created under the Molstar backend at
        // all (the clip's own metadata/keyframes were still stored correctly,
        // it just had nothing to show). Fixed by routing through the same
        // backend-resolution seam Controls.vue's own createNewRepresentation
        // already established for adding a representation to an *existing*
        // clip -- moved addFirstRepresentation (persists the entry) earlier so
        // its own style/radius can be patched first, exactly mirroring that
        // precedent: globals.representations.initSettings.style is 'licorice'
        // (Phase 2, no confirmed Molstar mapping), substituted for ball+stick
        // and the persisted entry patched to match, so the dropdown doesn't
        // show "Licorice" for something rendering as ball-and-stick (the same
        // latent bug 7c-i-a's own bootstrap and 7c-iii-d's createNewRepresentation
        // already fixed for their own creation paths).
        addFirstRepresentation(new_repr_name, first_repr_id)
        const props = {
            sele: globals.representations.initRepresentation.properties.sele,
            radius: globals.representations.initRepresentation.properties.radius,
            opacity: 1,
            visible: true,
            color: globals.representations.initRepresentation.properties.color
        }
        const ballStickStyle = globals.style.find(item => item.id === 'ball+stick')
        const style = ballStickStyle.id
        props.radius = ballStickStyle.radius.def / 10
        updateRepresentationListProp(new_repr_name, first_repr_id, 'style', ballStickStyle)
        updateRepresentationListProp(new_repr_name, first_repr_id, 'radius', ballStickStyle.radius.def)
        // create new representation (first one of new clip)
        // Awaited (cloneRepresentation now returns a Promise, Phase 7g-i
        // follow-up) -- a real bug found by the user's own manual testing: the
        // new clip's representation appeared "zoomed" instead of at the
        // previous clip's own last-keyframe orientation on the very first
        // render, only correcting itself once the timeline cursor moved again.
        // Root cause was a race, not a wrong orientation value -- setKeyframe/
        // timeline.object.setTime below (which triggers useTimeline.js's own
        // applyOrientationToMolstar, setting the camera to exactly this
        // orientation) used to fire while this function's own Molstar-side
        // representation creation was still in flight (fire-and-forget); this
        // now completes first, so nothing created moments later can visibly
        // disturb the camera position after it's already been set correctly.
        await cloneRepresentation(first_repr_id, style, props)
        // get keyframes from selected clip
        const prevKeyframes = getRowKeyframes(prev_repr_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to selected clip (either next to selected clip or at the end of the timeline)
        // *******************
        const nxt_tml_gp = before ? null : getNextTimelineGap(prevKeyframes)
        const new_repr_kfs = before ? placementBefore.new_keyframes : nxt_tml_gp.new_keyframes
        //const kfs_time = [prevKeyframes[1].val + timelineStep.value, prevKeyframes[1].val + timelineStep.value + globals.representations.kf_gap]
        //console.log(kfs_time)
        // *******************
        // store clip: it starts where the selected clip ends, or (before it) ends where the selected clip starts
        storeNewRepresentation(new_repr_name/*, newRepr*/, before ? prevKeyframes[0].orientation : prevKeyframes[1].orientation, new_repr_kfs)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_repr_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        if(before) {
            setBoundsBefore(newKeyframes, prevKeyframes, placementBefore)
        } else {
            // sets previous clip maximum value
            setKeyframeBound(getProperty('currentFile'), prevKeyframes[1].id, 'max', prevKeyframes[1].val)
            // sets new clip minimum value
            setKeyframeBound(getProperty('currentFile'), newKeyframes[0].id, 'min', newKeyframes[0].val)
            // if new clip between clips, set max value for new and min for next clip
            if(nxt_tml_gp.limits.limit_new) {
                setKeyframeBound(getProperty('currentFile'), newKeyframes[1].id, 'max', nxt_tml_gp.limits.limit_new)
                setKeyframeBound(getProperty('currentFile'), nxt_tml_gp.limits.next_clip, 'min', nxt_tml_gp.limits.limit_next)
            }
        }

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id

        // set keyframe to first frame of the new clip
        selectKeyframe(new_kf)

        // set current representation
        setCurrentRepresentation(new_repr_name)

        // (representation entry already persisted earlier, before it needed
        // patching for the Molstar ball+stick substitution -- see above)

        // adjust trajectories (tricky)
        adjustTrajectorySettings(prev_repr_name, new_repr_name)

        // set time timeline to first frame of the new clip
        timeline.object.setTime(new_time)

        /*
        * think of how to recalculate the gaps between representations when frame rate is changed
        */

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'add', item_name: new_repr_name })
    }

    // `position`: as createNewClip
    const cloneClip = async (position = 'after') => {

        const before = position === 'before'

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Please select the clip to clone. ${placementNote(before)}`,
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

        // checked before anything is created
        const placementBefore = before ? getPreviousTimelineGap(getRowKeyframes(currClip.value)) : null
        if(before && !placementBefore) return noRoomBefore()

        console.log("Clone current clip")

        // new clip name
        const new_clip_name = `id_${nextEntityId()}`
        // previous clip name (the new one will be exactly after this one)
        const prev_clip_name = currClip.value
        
        // get current component

        // get new clip (cloned from old one)
        const clonedRepr = cloneRepresentationFromClip(prev_clip_name, new_clip_name)
        const new_clip = clonedRepr.clip
        // get array of equivalences between original label id and cloned label id
        const labelsOldNew = clonedRepr.labels
        // get array of equivalences between original measurement id and cloned measurement id (Phase 7g-ii)
        const othersOldNew = clonedRepr.others

        // clone all representations of the old_clip to stage
        //
        // Awaited (Phase 7g-ii, same reason `createNewClip` above already awaits its
        // own `cloneRepresentation` call, 7g-i follow-up): the orientation-setting
        // code below (`timeline.object.setTime`) needs every Molstar-side creation
        // this function triggers to have already finished, or whatever appears
        // moments later can still visibly disturb the camera after it's been set.
        await cloneListOfRepresentations(new_clip)

        // clone all measurements of the old_clip to stage
        await cloneListOfMeasurements(new_clip, othersOldNew)

        // labels
        // check if there are labels for the original clip
        var lbls = getLabelsByClip(prev_clip_name)
        if(lbls.length) {
            await Promise.all(lbls.map(o => {
                // pass new label id (previously created in representations)
                const newFullId = labelsOldNew.filter(item => item.old === o.name)[0].new
                return cloneLabel(o.name, newFullId)
            }))
        }

        // create useLabels.cloneLabel

        //console.log(currComp)

        // get keyframes from selected clip
        const prevKeyframes = getRowKeyframes(prev_clip_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to selected clip (either next to selected clip or at the end of the timeline)
        const nxt_tml_gp = before ? null : getNextTimelineGap(prevKeyframes)
        const new_repr_kfs = before ? placementBefore.new_keyframes : nxt_tml_gp.new_keyframes
        // store clip: it starts where the selected clip ends, or (before it) ends where the selected clip starts
        storeNewRepresentation(new_clip_name, /*newRepr,*/ before ? prevKeyframes[0].orientation : prevKeyframes[1].orientation, new_repr_kfs)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_clip_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        if(before) {
            setBoundsBefore(newKeyframes, prevKeyframes, placementBefore)
        } else {
            // sets previous clip maximum value
            setKeyframeBound(getProperty('currentFile'), prevKeyframes[1].id, 'max', prevKeyframes[1].val)
            // sets new clip minimum value
            setKeyframeBound(getProperty('currentFile'), newKeyframes[0].id, 'min', newKeyframes[0].val)
            // if new clip between clips, set max value for new and min for next clip
            if(nxt_tml_gp.limits.limit_new) {
                setKeyframeBound(getProperty('currentFile'), newKeyframes[1].id, 'max', nxt_tml_gp.limits.limit_new)
                setKeyframeBound(getProperty('currentFile'), nxt_tml_gp.limits.next_clip, 'min', nxt_tml_gp.limits.limit_next)
            }
        }

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new clip
        timeline.object.setTime(new_time)
        // set keyframe to first frame of the new clip
        selectKeyframe(new_kf)

        // set current representation
        // Not sure if this null will work. If not, get the first representation of the new clip (repr_X.1)
        // ????????????????
        setCurrentRepresentation(new_clip_name)
        // ????????????????

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'add', item_name: new_clip_name })

    }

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
                detail: `Select the clip to split with <strong>Ctrl + click</strong>, at the point where it must be cut: the cursor goes there. The clip ends at the cursor and an identical copy of it starts right after.`,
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
                    ? `Each part of a split clip must last at least <strong>${min / 1000} s</strong>: Ctrl + click the clip further from its start and its end.`
                    : `The clip is cut at the timeline cursor: <strong>Ctrl + click the clip</strong> where it must be cut (it selects the clip and moves the cursor there).`,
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

        // cursor on the first keyframe of the second part, selected (as cloneClip)
        timeline.object.setTime(newKeyframes[0].val)
        selectKeyframe(newKeyframes[0].id)
        setCurrentRepresentation(new_clip_name)

        setProperty('removeClipEnabled', true)

        toast.add({
            severity:'info',
            summary: 'Clip split',
            detail: `The clip now ends at the cursor, and an <strong>identical copy</strong> of it plays from there to where it ended.`,
            group: 'timeline',
            life: 8000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'split', item_name: new_clip_name })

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

        // cursor on the joined clip's first keyframe, selected (setTime to the time already shown refreshes nothing)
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
        pushToHistory('timeline', { item_type: 'clip', action: 'join', item_name: first })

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
        pushToHistory('timeline', { item_type: 'group', action: 'associate' })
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

    // Returns a Promise (Molstar branch) resolving once the actual, debounced
    // update has committed -- needed so callers that must run something
    // AFTER the selection genuinely changes (DynamicRepresentation.vue's own
    // "Show interactions" refresh, see setInteractionsRepresentation below)
    // can chain onto it instead of guessing how long the debounce takes.
    // Every existing caller already ignores the return value, so this is
    // purely additive -- "returned but unawaited behaves like the old
    // fire-and-forget" is already an established pattern elsewhere in this
    // migration.
    const setSelectionRepresentation = (repname, selection) => {
        clearTimeout(selectionUpdateTimers.get(repname))
        return new Promise((resolve) => {
            selectionUpdateTimers.set(repname, setTimeout(() => {
                selectionUpdateTimers.delete(repname)
                getMolstarModules().then(async (m) => {
                    const ref = m.getMolstarRef(repname)
                    if(!ref) { resolve(); return }
                    try {
                        const query = m.resolveRepresentationSelection(selection)
                        // same parent as the component it replaces (its owner's structure), see molstar/useComponents.js
                        const plugin = m.getMolstarStage()
                        const parentRef = await m.getComponentParentRef(plugin, m.getCurrentStructureRef(), repname, getRepresentationOwnerKey(repname))
                        await m.createComponentFromSelection(plugin, parentRef, query, repname)
                    } catch (e) {
                        console.warn(e.message)
                    }
                    resolve()
                })
            }, globals.timeOutHistory))
        })
    }

    const setOpacityRepresentation = (repname, opacity) => {
        getMolstarModules().then(m => {
            const ref = m.getMolstarRef(repname)
            if(ref) m.setRepresentationOpacity(m.getMolstarStage(), ref, opacity / 100)
        })
    }

    // New feature (user-requested): "Show interactions" toggle
    // (DynamicRepresentation.vue). Molstar-only -- re-implements Molstar's own
    // default click-to-focus overlay (disabled app-wide, per the user's own
    // earlier request) as an explicit per-representation switch instead (see
    // molstar/useRepresentations.js's own setInteractionsVisible for the full
    // reasoning). NGL has no equivalent concept to fall back to, so this is
    // simply a no-op under that backend rather than a silent partial feature.
    const setInteractionsRepresentation = (repname, visible) => {
        getMolstarModules().then(async (m) => {
            const ref = m.getMolstarRef(repname)
            if(!ref) return
            try {
                await m.setInteractionsVisible(m.getMolstarStage(), ref, visible)
            } catch (e) {
                console.warn(e.message)
            }
        })
    }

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
    const setRadiusRepresentation = (repname, radius, styleId) => {
        getMolstarModules().then(m => {
            const ref = m.getMolstarRef(repname)
            if(!ref) return
            const styleDef = globals.style.find(item => item.id === styleId)?.radius?.def
            m.setRepresentationRadius(m.getMolstarStage(), ref, styleDef ? radius / styleDef : radius / 10)
        })
    }

    const setColorRepresentation = (repname, colorScheme, color) => {
        getMolstarModules().then(m => {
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
            m.setRepresentationColor(m.getMolstarStage(), ref, molstarColor)
        })
    }

    // Phase 7c-iii-a: unlike NGL's own remove+recreate (below), Molstar's style
    // switch is the in-place setRepresentationType update established in 7c-ii-c --
    // same ref throughout, no removeRef/registerRef bookkeeping needed, and (unlike
    // NGL) visibility never needs recomputing/reapplying since the underlying node is
    // never actually removed. `props`/`visibility` (NGL-specific: a full prop set for
    // the freshly redrawn representation, and the timeline-recomputed visibility that
    // recreation would otherwise lose) are therefore unused on this path.
    const setMolecularRepresentation = (repname, mol_repr, props, visibility = true) => {
        getMolstarModules().then(m => {
            const ref = m.getMolstarRef(repname)
            if(!ref) return
            // DynamicRepresentation.vue's own style dropdown already filters out
            // ids with no confirmed Molstar mapping while this backend is active
            // (see its UNMAPPED_MOLSTAR_STYLES) -- this still guards against stale
            // persisted state selecting one anyway, same reasoning/pattern as
            // setColorRepresentation's own try/catch above.
            let molstarType
            try {
                molstarType = m.resolveMolstarType(mol_repr)
            } catch (e) {
                console.warn(e.message)
                return
            }
            m.setRepresentationType(m.getMolstarStage(), ref, m.getCurrentStructureRef(), molstarType)
        })
    }

    // One change of a representation's selection, from the panel's selection controls (DynamicRepresentation.vue) or a
    // command: `changes` holds any of selection ({ name, id } of globals.selection), selectionText, distBased, distance
    // and wholeRes. The selection they ask for is checked against the structure first (useSelections.js
    // checkSelection), and only a valid one that matches atoms is stored, given to the transition copies and drawn:
    // { ok: true, atoms }. Otherwise nothing changes: { ok: false, error }, the message naming what was asked. The panel
    // used to store whatever was asked while the stage kept the old atoms (a console warning only), and the
    // representation was then lost at the next redraw. History and the saved mark are the caller's.
    const changeSelectionRepresentation = async (clip, repr, changes) => {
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
        // the "Show interactions" overlay follows the new atoms once they are drawn
        setSelectionRepresentation(repr, selection).then(() => {
            if(next.showInteractions) setInteractionsRepresentation(repr, true)
        })
        if(copies.in) setSelectionRepresentation(copies.in, selection)
        if(copies.out) setSelectionRepresentation(copies.out, selection)
        return { ok: true, atoms }
    }

    const setVisibilityRepresentation = (repname, status) => {
        getMolstarModules().then(m => {
            const ref = m.getMolstarRef(repname)
            if(ref) m.setRepresentationVisibility(m.getMolstarStage(), ref, status)
        })
    }

    return {
        currentRepresentationName,
        setCurrentRepresentation,
        createNewClip,
        cloneClip,
        splitClip,
        joinClips,
        removeClip,
        reorientFrames,
        associateClipTrans,
        setRepresentationsVisibility,
        setLabelsVisibility,
        setSelectionRepresentation,
        changeSelectionRepresentation,
        setOpacityRepresentation,
        setInteractionsRepresentation,
        setRadiusRepresentation,
        setColorRepresentation,
        setMolecularRepresentation,
        setVisibilityRepresentation,
        removeRegisteredRepresentations,
        removeRegisteredLabels
    }

}