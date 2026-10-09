import { ref, computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import mouseControls from '@/modules/ngl/mouseControls'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useLabels from '@/modules/structure/useLabels'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
import globals from '@/globals'
// Phase 7c-iii-a: this module's own generic name/location (vs. ngl/useRepresentations.js,
// which doesn't exist -- everything NGL-specific lives directly here) is exactly the
// backend-resolution seam the Phase 7c intro's research flagged as missing: real
// wiring for setSelectionRepresentation is deferred (Molstar has no arbitrary-
// selection-string parsing yet -- see Phase 3's own deferred list), but the 5
// functions below (opacity/radius/color/style/visibility) now resolve to either
// backend depending on the same dev-only flag Phase 7c-i-a already introduced.
// Defaults to the NGL path with zero behavior change whenever the flag is off (every
// real user of this app, today) -- only resolves to Molstar when MolstarViewport.vue
// is the active viewport.
//
// devBackendFlag.js is a plain vue `ref`, no molstar dependency -- safe to import
// statically (Main.vue already does). The rest of the molstar/* modules this seam
// needs all transitively pull in the real `molstar` package, which is what Main.vue's
// own `defineAsyncComponent(() => import(MolstarViewport))` (7c-i-a) was specifically
// built to keep OUT of the app's normal startup path. This module, unlike
// MolstarViewport.vue, is imported unconditionally by the real, always-mounted
// DynamicRepresentation.vue -- a static import here would silently undo that same
// protection for every real user, on every launch, regardless of whether the flag is
// ever touched. Loaded lazily instead, resolved once and cached; by the time the
// Molstar branch below can actually run (Controls.vue only renders once
// MolstarViewport.vue's own onMounted has already set stageLoaded), that same module
// graph is already loaded and evaluated via MolstarViewport.vue's own static imports,
// so this dynamic import() resolves from the bundler's module cache, not a fresh fetch.
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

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

let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const toast = useToast()
    const { getStage } = useStage()
    const { currentComponentName/*, currentComponent*/ } = useComponents()
    const { 
        //representationNames, 
        setClipBounds,
        storeNewRepresentation, 
        getRowKeyframes, 
        addFirstRepresentation, 
        getNextTimelineGap, 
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
        reassociateClipTrans,
        getLabels,
        getLabelsByClip,
        updateRepresentationListProp
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { settings, timeline, setKeyframe, getProperty, setProperty, setCurrentClip, setSaved, getTimelineRow, pushKeyframesToRow, setKeyframeBound } = structureSettings()
    const { enableControls } = mouseControls()
    const { drawNewRepresentation } = drawRepresentation()
    const { cloneLabel } = useLabels()
    const { cloneListOfRepresentations, cloneRepresentation, cloneListOfMeasurements } = commonRepresentations()
    const { registerRef, getRef, removeRef } = useEntityRefs()

    const { useMolstarBackend } = useDevBackendFlag()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)
    //const currComp = computed(() => currentComponent.value)
    //const timelineStep = computed(() => settings.timelineStep)
    const currClip = computed(() => settings.currentClip)
    const kfPair = computed(() => settings.kfPair)

    const setCurrentRepresentation = (value, name) => {
        if(name) {
            const entry = getAllRepresentations().filter(item => item.id === name)[0]
            if(entry?.type === 'trans') {
                currentRepresentation.value = null
                currentRepresentationName.value = null
            } else {
                currentRepresentation.value = value
                //currentRepresentationName.value = currentRepresentation.value.name
                currentRepresentationName.value = name
                console.log('setting current representation to ', name)
            }
        }

        if(value === null && name === null) {
            currentRepresentation.value = null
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

    const createNewClip = async () => {

        if(!currClip.value) {
            toast.add({
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Before creating a new clip, an existing one must be selected. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(!checkIfKfsSameClip()) {
            toast.add({ 
                severity:'warn', 
                summary: 'Keyframes must belong to the same clip', 
                detail: `Before creating a new clip, an existing one must be selected, and the two keyframes must belong to this same clip. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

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
        let style = globals.representations.initRepresentation.style
        if(useMolstarBackend.value) {
            const ballStickStyle = globals.style.find(item => item.id === 'ball+stick')
            style = ballStickStyle.id
            props.radius = ballStickStyle.radius.def / 10
            updateRepresentationListProp(new_repr_name, first_repr_id, 'style', ballStickStyle)
            updateRepresentationListProp(new_repr_name, first_repr_id, 'radius', ballStickStyle.radius.def)
        }
        // create new representation (first one of new clip) -- cloneRepresentation's
        // own NGL branch calls drawRepresentation.js's drawNewRepresentation, which
        // already creates the live NGL representation AND registers its ref
        // internally, so this single call replaces the old raw
        // currComp.addRepresentation(...) + registerRef(...) pair entirely (for both
        // backends) rather than running alongside it -- calling both would have
        // created the NGL representation twice.
        //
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
        await cloneRepresentation(stage, first_repr_id, style, props)
        // getRef(first_repr_id) resolves to the just-created NGL Representation
        // under NGL, or undefined under Molstar (cloneRepresentation's own Molstar
        // branch never registers into ngl/useEntityRefs.js) -- either way is exactly
        // what setCurrentRepresentation's own `value` param below needs: a live NGL
        // object when there is one, matching MolstarViewport.vue's own bootstrap
        // precedent of passing null for this same param under the Molstar backend.
        const newRepr = getRef(first_repr_id)

        // get keyframes from selected clip
        const prevKeyframes = getRowKeyframes(prev_repr_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to selected clip (either next to selected clip or at the end of the timeline)
        // *******************
        const nxt_tml_gp = getNextTimelineGap(prevKeyframes)
        const new_repr_kfs = nxt_tml_gp.new_keyframes
        //const kfs_time = [prevKeyframes[1].val + timelineStep.value, prevKeyframes[1].val + timelineStep.value + globals.representations.kf_gap]
        //console.log(kfs_time)
        // *******************
        // store clip
        storeNewRepresentation(new_repr_name/*, newRepr*/, prevKeyframes[1].orientation, new_repr_kfs)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_repr_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        // sets previous clip maximum value
        setKeyframeBound(getProperty('currentFile'), prevKeyframes[1].id, 'max', prevKeyframes[1].val)
        // sets new clip minimum value
        setKeyframeBound(getProperty('currentFile'), newKeyframes[0].id, 'min', newKeyframes[0].val)
        // if new clip between clips, set max value for new and min for next clip
        if(nxt_tml_gp.limits.limit_new) {
            setKeyframeBound(getProperty('currentFile'), newKeyframes[1].id, 'max', nxt_tml_gp.limits.limit_new)
            setKeyframeBound(getProperty('currentFile'), nxt_tml_gp.limits.next_clip, 'min', nxt_tml_gp.limits.limit_next)
        }

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id

        // set keyframe to first frame of the new clip
        setKeyframe(new_kf)

        // enable mouse controls
        enableControls(stage)

        // set current representation
        setCurrentRepresentation(newRepr, new_repr_name)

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

    const cloneClip = async () => {

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Please select the clip to clone. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(!checkIfKfsSameClip()) {
            toast.add({ 
                severity:'warn', 
                summary: 'Keyframes must belong to the same clip', 
                detail: `Before creating a new clip, an existing one must be selected, and the two keyframes must belong to this same clip. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log("Clone current clip")

        // new clip name
        const new_clip_name = `id_${nextEntityId()}`
        // previous clip name (the new one will be exactly after this one)
        const prev_clip_name = currClip.value
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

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
        await cloneListOfRepresentations(new_clip, stage)

        // clone all measurements of the old_clip to stage
        await cloneListOfMeasurements(new_clip, stage, 'clip', othersOldNew)

        // labels
        // check if there are labels for the original clip
        var lbls = getLabelsByClip(prev_clip_name)
        if(lbls.length) {
            await Promise.all(lbls.map(o => {
                // pass new label id (previously created in representations)
                const newFullId = labelsOldNew.filter(item => item.old === o.name)[0].new
                return cloneLabel(currComp, o.name, newFullId, new_clip_name)
            }))
        }

        // create useLabels.cloneLabel

        //console.log(currComp)

        // get keyframes from selected clip
        const prevKeyframes = getRowKeyframes(prev_clip_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to selected clip (either next to selected clip or at the end of the timeline)
        const nxt_tml_gp = getNextTimelineGap(prevKeyframes)
        const new_repr_kfs = nxt_tml_gp.new_keyframes
        // store clip
        storeNewRepresentation(new_clip_name, /*newRepr,*/ prevKeyframes[1].orientation, new_repr_kfs)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_clip_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        // sets previous clip maximum value
        setKeyframeBound(getProperty('currentFile'), prevKeyframes[1].id, 'max', prevKeyframes[1].val)
        // sets new clip minimum value
        setKeyframeBound(getProperty('currentFile'), newKeyframes[0].id, 'min', newKeyframes[0].val)
        // if new clip between clips, set max value for new and min for next clip
        if(nxt_tml_gp.limits.limit_new) {
            setKeyframeBound(getProperty('currentFile'), newKeyframes[1].id, 'max', nxt_tml_gp.limits.limit_new)
            setKeyframeBound(getProperty('currentFile'), nxt_tml_gp.limits.next_clip, 'min', nxt_tml_gp.limits.limit_next)
        }

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new clip
        timeline.object.setTime(new_time)
        // set keyframe to first frame of the new clip
        setKeyframe(new_kf)

        // enable mouse controls
        enableControls(stage)

        // set current representation
        // Not sure if this null will work. If not, get the first representation of the new clip (repr_X.1)
        // ????????????????
        setCurrentRepresentation(null, new_clip_name)
        // ????????????????

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'add', item_name: new_clip_name })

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
    const removeRegisteredRepresentations = (ids) => {
        if(useMolstarBackend.value) {
            removeMolstarEntities(ids)
            return
        }
        const comp = stage.getComponentsByName(currCompName.value).list[0]
        ids.forEach(id => {
            const item = getRef(id)
            if(!item) return
            comp.removeRepresentation(item)
            removeRef(id)
        })
    }

    const removeRegisteredLabels = (ids) => {
        if(useMolstarBackend.value) {
            removeMolstarEntities(ids)
            return
        }
        const comp = stage.getComponentsByName(currCompName.value).list[0]
        ids.forEach(id => {
            const annotation = getRef(id)
            if(!annotation) return
            comp.removeAnnotation(annotation)
            removeRef(id)
        })
    }

    const removeClip = (clip) => {
        console.log(`removing clip ${clip}`)

        // check if it's the only clip (it can happend when there is only a clip AND a transition)
        if(getNumberOfOnlyClips() < 2) {
            toast.add({ 
                severity:'warn', 
                summary: 'Unable to remove clip', 
                detail: `The last clip of the timeline can't be removed.`,
                group: 'bc',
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
                group: 'bc',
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
        
        setCurrentRepresentation(null, last_repr)

        setProperty('removeClip', { status: false, name: null })

        setCurrentClip(null)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'remove', item_name: clip })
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
                group: 'bc',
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
                group: 'bc',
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

        // update storage structure
        const result_storage = reassociateClipTrans(transition_to_associate, clip_to_associate, trans_type, clip_type)
        const trans_representations = result_storage.tr

        // CLEAN STAGE FROM DISCARDED REPRESENTATIONS
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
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
            let sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.properties.selectionText
            } else {
                sele = o.properties.selection.id
            }

            var newProps = {
                sele: sele,
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }

            var new_trans_name = clip_trans_relation.filter(item => item.clp === o.id)[0].trns
            return cloneRepresentation(stage, new_trans_name, o.properties.style.id, newProps)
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
        await cloneListOfMeasurements(new_trans_params, stage, 'trans')

        // DRAW NEW LABELS
        await Promise.all(new_trans_params.labels.map(o => (
            // pass new label id (previously created in representations)
            cloneLabel(currComp, o.copy_of, o.id, transition_to_associate)
        )))

        // console.log(getAllRepresentations())

        timeline.object.setTime(kf1.val)

        toast.add({ 
            severity:'info', 
            summary: 'Association completed', 
            detail: `The selected transition and clip have been properly associated.`,
            group: 'bc',
            life: 10000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'group', action: 'associate' })
        
    }

    const reorientFrames = (type) => {

        const multKfs = getProperty('multipleKFs')

        if(multKfs.length < 2) {
            var submsg1 = (type === 1) ? 'first one to the last one' : 'last one to the first one'
            toast.add({ 
                severity:'warn', 
                summary: 'Not enough keyframes selected', 
                detail: `Please <strong>select at least two keyframes</strong> for applying the orientation of the ${submsg1}.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        if(type === 1) multKfs.sort((a,b) => a.val - b.val)
        else multKfs.sort((a,b) => b.val - a.val)

        // get source and destination KF
        const kf_src = multKfs[0]
        const kf_dst = multKfs[multKfs.length - 1]
        // set KF orientation for the other kf of the clip. The SOURCE orientation is read from
        // storage by id, not from the selection entry: `multKfs` carries the timeline model's
        // copy of the orientation, which every earlier rotation left stale (only storage was
        // updated), so aligning copied the pose from BEFORE the user's last rotation of that
        // keyframe -- "Align first keyframe with the last one" looked like it did nothing.
        setKeyframeOrientation(kf_dst.id, getKeyframeOrientation(kf_src.id))

        // dirty trick for "resetting" the timeline and show new representation when current kf is the one that must change
        var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        setTimeout(() => timeline.object.setTime(ct), 1 )

        var submsg2 = (type === 2) ? ['first', 'last'] : ['last', 'first']
        toast.add({ 
            severity:'info', 
            summary: 'Keyframes reoriented', 
            detail: `The <strong>${submsg2[0]} keyframe</strong> of the selection has been aligned with the <strong>${submsg2[1]} one</strong>.`,
            group: 'bc',
            life: 10000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'keyframe', action: 'modify', item_name: kf_dst.id })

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

        if(useMolstarBackend.value) {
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
            return
        }

        ownIds.forEach(id => {
            if(checkRepresentationVisibility(clip, id) !== false) getRef(id)?.setVisibility(status)
        })
        otherIds.forEach(id => getRef(id)?.setVisibility(!status))
    }

    // Phase 7g-i: same sweep, for labels -- mirrors setRepresentationsVisibility
    // above exactly (labels have no persisted "explicitly hidden" flag the way a
    // clip's own representations do, so no checkRepresentationVisibility-style
    // guard is needed here, matching NGL's own version).
    const setLabelsVisibility = (representation, status) => {
        if(useMolstarBackend.value) {
            getMolstarModules().then(m => {
                const plugin = m.getMolstarStage()
                getLabels().forEach(label => {
                    const ref = m.getMolstarRef(label.name)
                    if(ref) m.setRepresentationVisibility(plugin, ref, label.repr === representation ? status : !status)
                })
            })
            return
        }
        getLabels().forEach(label => {
            getRef(label.name)?.setVisibility(label.repr === representation ? status : !status)
        })
    }

    // canonical "the representation" for a clip/transition id: its first-created
    // representation (getClipRepresentations/getAllRepresentations' list is in
    // creation order), replacing the old regex match that relied on NGL's own
    // reprList ordering happening to return the same one
    const getRepresentationByName = (name) => {
        const entry = getAllRepresentations().filter(item => item.id === name)[0]
        if(!entry || !entry.list.length) return undefined
        return getRef(entry.list[0].name)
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
    const setSelectionRepresentation = (stage, repname, selection) => {
        if(useMolstarBackend.value) {
            clearTimeout(selectionUpdateTimers.get(repname))
            return new Promise((resolve) => {
                selectionUpdateTimers.set(repname, setTimeout(() => {
                    getMolstarModules().then(async (m) => {
                        const ref = m.getMolstarRef(repname)
                        if(!ref) { resolve(); return }
                        try {
                            const query = (selection && selection.distBased)
                                ? m.createDistanceBasedSelection(m.resolveSelectionQuery(selection.base), selection.distance, selection.wholeRes)
                                : m.resolveSelectionQuery(selection)
                            await m.createComponentFromSelection(m.getMolstarStage(), m.getCurrentStructureRef(), query, repname)
                        } catch (e) {
                            console.warn(e.message)
                        }
                        resolve()
                    })
                }, globals.timeOutHistory))
            })
        }
        getRef(repname)?.setSelection( selection )
        // NGL branch is synchronous -- returns an already-resolved promise so
        // every caller can always chain `.then(...)` regardless of backend,
        // instead of needing its own defensive `Promise.resolve(...)` wrap.
        return Promise.resolve()
    }

    const setOpacityRepresentation = (stage, repname, opacity) => {
        if(useMolstarBackend.value) {
            getMolstarModules().then(m => {
                const ref = m.getMolstarRef(repname)
                if(ref) m.setRepresentationOpacity(m.getMolstarStage(), ref, opacity / 100)
            })
            return
        }
        getRef(repname)?.setParameters( { opacity: (opacity / 100) } )
    }

    // New feature (user-requested): "Show interactions" toggle
    // (DynamicRepresentation.vue). Molstar-only -- re-implements Molstar's own
    // default click-to-focus overlay (disabled app-wide, per the user's own
    // earlier request) as an explicit per-representation switch instead (see
    // molstar/useRepresentations.js's own setInteractionsVisible for the full
    // reasoning). NGL has no equivalent concept to fall back to, so this is
    // simply a no-op under that backend rather than a silent partial feature.
    const setInteractionsRepresentation = (stage, repname, visible) => {
        if(useMolstarBackend.value) {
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
    const setRadiusRepresentation = (stage, repname, radius, styleId) => {
        if(useMolstarBackend.value) {
            getMolstarModules().then(m => {
                const ref = m.getMolstarRef(repname)
                if(!ref) return
                const styleDef = globals.style.find(item => item.id === styleId)?.radius?.def
                m.setRepresentationRadius(m.getMolstarStage(), ref, styleDef ? radius / styleDef : radius / 10)
            })
            return
        }
        getRef(repname)?.setParameters( { radius: (radius / 10) } )
    }

    const setColorRepresentation = (stage, repname, colorScheme, color) => {
        if(useMolstarBackend.value) {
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
            return
        }
        const item = getRef(repname)
        if(!item) return
        if(colorScheme === 'uniform') item.setColor( color )
        else item.setColor( colorScheme )
    }

    // Phase 7c-iii-a: unlike NGL's own remove+recreate (below), Molstar's style
    // switch is the in-place setRepresentationType update established in 7c-ii-c --
    // same ref throughout, no removeRef/registerRef bookkeeping needed, and (unlike
    // NGL) visibility never needs recomputing/reapplying since the underlying node is
    // never actually removed. `props`/`visibility` (NGL-specific: a full prop set for
    // the freshly redrawn representation, and the timeline-recomputed visibility that
    // recreation would otherwise lose) are therefore unused on this path.
    const setMolecularRepresentation = (stage, repname, mol_repr, props, visibility = true) => {
        if(useMolstarBackend.value) {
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
            return
        }
        // get current component
        var comp = stage.getComponentsByName(currCompName.value).list[0]
        // remove current representation, if it already exists
        const item = getRef(repname)
        if(item) {
            comp.removeRepresentation(item)
            removeRef(repname)
        }
        // create new representation
        drawNewRepresentation(comp, mol_repr, repname, props, visibility)

        // dirty trick for "resetting" the timeline and avoid to load all the captions at the same time
        /*var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        setTimeout(() => timeline.object.setTime(ct), 1 )*/

        // COMPROVAR QUE timeline.object.getTime() ÉS ENTRE ELS FRAMES DEL CLIP (parent de repname)
        // SI NO HI ÉS, ANAR AL 1R KF
        //timeline.object.setTime(1100)

        // I QUE DESPRÉS SELECCIONI ELS DOS FRAMES A PODER SER (SELECCIONAR CLIP, HEHE) O UN (timeline.select???)
    }

    const setVisibilityRepresentation = (stage, repname, status) => {
        if(useMolstarBackend.value) {
            getMolstarModules().then(m => {
                const ref = m.getMolstarRef(repname)
                if(ref) m.setRepresentationVisibility(m.getMolstarStage(), ref, status)
            })
            return
        }
        getRef(repname)?.setVisibility( status )
    }

    const setVisibilityClip = (stage, groupname, status) => {
        const clipEntry = getAllRepresentations().filter(item => item.id === groupname)[0]
        clipEntry.list.forEach(r => getRef(r.name)?.setVisibility(status))
    }

    return {
        currentRepresentation,
        currentRepresentationName,
        setCurrentRepresentation,
        createNewClip,
        cloneClip,
        removeClip,
        reorientFrames,
        associateClipTrans,
        setRepresentationsVisibility,
        setLabelsVisibility,
        getRepresentationByName,
        setSelectionRepresentation,
        setOpacityRepresentation,
        setInteractionsRepresentation,
        setRadiusRepresentation,
        setColorRepresentation,
        setMolecularRepresentation,
        setVisibilityRepresentation,
        setVisibilityClip,
        removeRegisteredRepresentations,
        removeRegisteredLabels
    }

}