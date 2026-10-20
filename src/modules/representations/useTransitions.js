import { ref, computed } from 'vue'
import globals from '@/globals'
import { useToast } from 'primevue/usetoast'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useLabels from '@/modules/structure/useLabels'
import commonRepresentations from '@/modules/representations/commonRepresentations'

export default function useTransitions() {

    const toast = useToast()

    const {
        getRowKeyframes,
        storeNewTransition,
        storeNewFade,
        transitionExists,
        transitionExistsSingle,
        insertTransitionToRepresentations,
        insertFadeToRepresentations,
        nextEntityId,
        setClipBounds,
        removeTransitionStorage,
        getTransitionProperties,
        getPrevTimelineGapSingle,
        getNextTimelineGapSingle,
        getKeyframeInfo,
        getStoredKeyframe,
        getKeyframeOrientation,
        getAllRepresentations,
        getLabelsByClip
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { settings, timeline, setKeyframe, getProperty, setProperty, setCurrentClip, setSaved, getTimelineRow, pushKeyframesToRow, setKeyframeBound } = structureSettings()
    //const { enableControls } = mouseControls()
    const { /*cloneRepresentation,*/ setCurrentRepresentation, removeRegisteredRepresentations, removeRegisteredLabels } = useRepresentations()
    const { cloneLabel } = useLabels()
    // Phase 7g-ii/7g-iii follow-up (found by the user's own manual testing of a
    // transition's crossfade): `cloneListOfMeasurements` now used here too --
    // see the three call sites below for why.
    const { cloneListOfRepresentations, cloneListOfMeasurements } = commonRepresentations()

    const timelineStep = computed(() => settings.timelineStep)
    const kfPair = computed(() => settings.kfPair)

    const createTransition = async () => {

        if(!kfPair.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe pair selected', 
                detail: `Please select <strong>two consecutive keyframes</strong> of different clips with a minimum gap of ${globals.representations.t_gap}ms between them to insert the new transition.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        if(getKeyframeInfo(kfPair.value.kfs[0].id)?.parentKind === 'transition' || getKeyframeInfo(kfPair.value.kfs[1].id)?.parentKind === 'transition') {
            toast.add({ 
                severity:'warn', 
                summary: 'Bad keyframes', 
                detail: `One or both selected keyframes belong to a Transition or to a Fade, please <strong>select two consecutive keyframes</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        if(!kfPair.value.gap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap between keyframes', 
                detail: `Please leave a <strong>minimum gap of ${globals.representations.t_gap}ms</strong> between the selected keyframes to insert the new transition.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        if(transitionExists(kfPair.value)) {
            toast.add({ 
                severity:'warn', 
                summary: 'Transition already exists', 
                detail: `A transition between this keyframe pair already exists.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        console.log("Create transition")

        // new transition name
        const new_trans_name = `id_${nextEntityId()}`
        
        // get current component

        const new_trans = insertTransitionToRepresentations(new_trans_name, kfPair.value)

        // Phase 7g-iii follow-up: all three clone steps below are now awaited, same
        // reason `cloneClip`/`createNewClip` already are (7g-i/7g-ii) -- the
        // orientation-setting code further down (`timeline.object.setTime`) needs
        // every Molstar-side creation this function triggers to have already
        // finished, or whatever appears moments later can still visibly disturb the
        // camera after it's been set.
        //
        // clone all representations of the new_trans to stage
        await cloneListOfRepresentations(new_trans)

        // clone all measurements of the new_trans to stage: `new_trans.others` carries
        // `copy_of` (`insertTransitionToRepresentations`, `structureStorage.js`), which
        // `cloneListOfMeasurements` resolves the source ref through. Without live nodes
        // for the transition's own measurements the per-tick visibility/opacity sweeps
        // would have nothing to act on and they would stay invisible for the whole
        // transition.
        await cloneListOfMeasurements(new_trans)

        // labels
        // check if there are labels for the two clips
        var lbls1 = getLabelsByClip(kfPair.value.kfs[0].clip)
        var lbls2 = getLabelsByClip(kfPair.value.kfs[1].clip)

        // generate new labels if they exist in the two original clips
        await Promise.all([...lbls1, ...lbls2].map(o => {
            var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
            return cloneLabel(o.name, trs.id)
        }))

        //console.log(currComp)

        // Real bug found by the user's own manual testing (reported for
        // createFadeOut below, but this is the identical pattern): `kfPair.value`
        // is a snapshot captured once, back when the two keyframes were first
        // recognized as a suitable pair (`useTimeline.js`'s own
        // `setProperty('kfPair', { kfs: suitable.kfs, ... })`) -- its own
        // `.orientation` field is never refreshed after that. Any camera move
        // made afterward while one of these keyframes is selected (a plain
        // mouse-drag orbit already autosaves to the real keyframe via
        // `mouseObserver.js`'s own `bindOrientationSaving` -> `saveOrientation` ->
        // `setKeyframeOrientation`, no dedicated "confirm" step needed) updates
        // the REAL stored orientation but leaves this cached snapshot stale --
        // so a transition created right after rotating the view silently seeded
        // itself from whatever orientation the keyframe had *before* that
        // rotation, not the one actually visible on screen. `storeNewTransition`
        // only reads `.orientation` off `kfs[0]`/`kfs[1]`, so refreshing just
        // that field from the authoritative source (`getKeyframeOrientation`,
        // keyed by the stable `.id`) before this one call is enough.
        const freshKfPair = {
            ...kfPair.value,
            kfs: [
                { ...kfPair.value.kfs[0], orientation: getKeyframeOrientation(kfPair.value.kfs[0].id) },
                { ...kfPair.value.kfs[1], orientation: getKeyframeOrientation(kfPair.value.kfs[1].id) }
            ]
        }
        storeNewTransition(new_trans_name, freshKfPair)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_trans_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        // sets previous clip maximum value
        setKeyframeBound(getProperty('currentFile'), kfPair.value.kfs[0].id, 'max', kfPair.value.kfs[0].val)
        // sets next clip minimum value
        setKeyframeBound(getProperty('currentFile'), kfPair.value.kfs[1].id, 'min', kfPair.value.kfs[1].val)

        //console.log(newKeyframes)

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new transition
        timeline.object.setTime(new_time)
        // set keyframe to first frame of the new transition
        setKeyframe(new_kf)

        // not enable mouse controls becaus it's a transition
        // enableControls(stage)

        // set current representation
        // Not sure if this null will work. If not, get the first representation of the new clip (repr_X.1)
        // ????????????????
        setCurrentRepresentation(new_trans_name)
        // ????????????????

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'transition', action: 'add', item_name: new_trans_name })

    }

    // `skipHistory`: the caller removes several items at once and pushes a single history entry itself
    const removeTransition = (trans, { skipHistory = false } = {}) => {
        console.log(`removing transition ${trans}`)

        const trans_props = getTransitionProperties(trans)

        // get trans bounds for recalculating min / max further
        setClipBounds(trans)

        // capture this transition's own representation/measurement/label ids *before*
        // removeTransitionStorage deletes its entry from persisted storage -- the
        // live-NGL cleanup below runs after that deletion, so this is the last point
        // the exact id list is still available
        const transEntry = getAllRepresentations().filter(item => item.id === trans)[0]
        const ownIds = [...transEntry.list.map(r => r.name), ...transEntry.others.map(o => o.id)]
        const ownLabelIds = transEntry.labels.map(l => l.id)

        // clean representations & representationNames from strutureStorage
        removeTransitionStorage(trans)

        // remove trans representations & labels (ids captured above, before storage
        // deletion) -- storage's own .others[]/.labels[] for this transition were
        // already dropped wholesale by removeTransitionStorage above
        removeRegisteredRepresentations(ownIds)
        removeRegisteredLabels(ownLabelIds)

        const row = getTimelineRow(getProperty('currentFile'))
        row.keyframes = row.keyframes.filter(item => item.clip !== trans)

        // TODO: setTime TO LAST FRAME? TO LAST BEFORE REMOVED?
        timeline.object.setTime(0)

        // set to init representation of the transition
        setCurrentRepresentation(trans_props.init)

        setProperty('removeClip', { status: false, name: null })

        setCurrentClip(null)

        // set saved to false & update history
        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'transition', action: 'remove', item_name: trans })
        }

    }

    const createFadeIn = async () => {

        // the selected keyframe as it is now: split, join, removing a clip or dragging may have moved or deleted it
        // since it was selected (a deleted one crashed here: "Cannot read properties of undefined (reading 'position')")
        const cKF = getStoredKeyframe(getProperty('selectedKeyframe')?.id)
        if(!cKF) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe selected', 
                detail: `Please select <strong>a keyframe</strong> with a minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms before it to insert the Fade In transition.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        if(getKeyframeInfo(cKF.id)?.parentKind === 'transition') {
            toast.add({ 
                severity:'warn', 
                summary: 'Bad keyframe', 
                detail: `The selected keyframe belongs to a Transition or to a Fade, please <strong>select a clip keyframe</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        const multKfs = getProperty('multipleKFs')
        if(multKfs.length > 1) {
            toast.add({ 
                severity:'warn', 
                summary: 'More than one keyframe', 
                detail: `Fade In transition only works with a single keyframe selected.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        const type = getKeyframeInfo(cKF.id).position
        if(type !== 'start') {
            toast.add({ 
                severity:'warn', 
                summary: 'No initial keyframe selected', 
                detail: `For a Fade In transition, the initial keyframe of the clip must be selected.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        // check if there is a transition associated to this KF
        if(transitionExistsSingle(cKF.clip, 'end')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Transition already exists', 
                detail: `A transition associated to this keyframe already exists.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        const prev_tml = getPrevTimelineGapSingle(cKF)
        if(!prev_tml.hasGap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap', 
                detail: `Please leave a <strong>minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms</strong> between the selected keyframe and the previous one.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        console.log('fade in')

        // new transition name
        const new_trans_name = `id_${nextEntityId()}`
        
        // get current component

        const new_trans = insertFadeToRepresentations(new_trans_name, cKF.clip, 'in')

        console.log(new_trans)

        // clone all representations of the new_trans to stage (7g-iii follow-up:
        // awaited -- see createTransition's own comment above for why)
        await cloneListOfRepresentations(new_trans)

        // clone all measurements of the new_trans to stage: `new_trans.others` carries
        // `copy_of` (`insertTransitionToRepresentations`, `structureStorage.js`), which
        // `cloneListOfMeasurements` resolves the source ref through. Without live nodes
        // for the transition's own measurements the per-tick visibility/opacity sweeps
        // would have nothing to act on and they would stay invisible for the whole
        // transition.
        await cloneListOfMeasurements(new_trans)

        // labels
        // check if there are labels for the clip
        var lbls1 = getLabelsByClip(cKF.clip)
        // generate new labels if they exist in the clip
        await Promise.all(lbls1.map(o => {
            var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
            return cloneLabel(o.name, trs.id)
        }))

        // See createTransition's own comment above for the full explanation --
        // `cKF` (`settings.selectedKeyframe`) is a snapshot taken at selection
        // time; refresh its `.orientation` from the live source right before
        // this, the only call that reads it, so a camera move made after
        // selecting this keyframe isn't silently dropped.
        storeNewFade(new_trans_name, { ...cKF, orientation: getKeyframeOrientation(cKF.id) }, 'in', prev_tml.prev_val)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_trans_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        // sets next clip maximum value
        setKeyframeBound(getProperty('currentFile'), cKF.id, 'min', cKF.val)

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new transition
        timeline.object.setTime(new_time)
        // set keyframe to first frame of the new transition
        setKeyframe(new_kf)

        // set current representation
        setCurrentRepresentation(new_trans_name)

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'transition', action: 'add', item_name: new_trans_name })
    }

    const createFadeOut = async () => {

        // the selected keyframe as it is now: split, join, removing a clip or dragging may have moved or deleted it
        // since it was selected (a deleted one crashed here: "Cannot read properties of undefined (reading 'position')")
        const cKF = getStoredKeyframe(getProperty('selectedKeyframe')?.id)
        if(!cKF) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe selected', 
                detail: `Please select <strong>a keyframe</strong> with a minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms after it to insert the Fade Out transition.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        if(getKeyframeInfo(cKF.id)?.parentKind === 'transition') {
            toast.add({ 
                severity:'warn', 
                summary: 'Bad keyframe', 
                detail: `The selected keyframe belongs to a Transition or to a Fade, please <strong>select a clip keyframe</strong>.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        const multKfs = getProperty('multipleKFs')
        if(multKfs.length > 1) {
            toast.add({ 
                severity:'warn', 
                summary: 'More than one keyframe', 
                detail: `Fade Out transition only works with a single keyframe selected.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        const type = getKeyframeInfo(cKF.id).position
        if(type !== 'end') {
            toast.add({ 
                severity:'warn', 
                summary: 'No final keyframe selected', 
                detail: `For a Fade Out transition, the final keyframe of the clip must be selected.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        const next_tml = getNextTimelineGapSingle(cKF, globals.representations.t_gap)
        if(!next_tml.hasGap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap', 
                detail: `Please leave a <strong>minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms</strong> between the selected keyframe and the next one.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        // check if there is a transition associated to this KF
        if(transitionExistsSingle(cKF.clip, 'init')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Transition already exists', 
                detail: `A transition associated to this keyframe already exists.`,
                group: 'timeline',
                life: 15000
            });
            return false;
        }

        console.log('fade out')

        // new transition name
        const new_trans_name = `id_${nextEntityId()}`
        
        // get current component

        const new_trans = insertFadeToRepresentations(new_trans_name, cKF.clip, 'out')

        console.log(new_trans)

        // clone all representations of the new_trans to stage (7g-iii follow-up:
        // awaited -- see createTransition's own comment above for why)
        await cloneListOfRepresentations(new_trans)

        // clone all measurements of the new_trans to stage: `new_trans.others` carries
        // `copy_of` (`insertTransitionToRepresentations`, `structureStorage.js`), which
        // `cloneListOfMeasurements` resolves the source ref through. Without live nodes
        // for the transition's own measurements the per-tick visibility/opacity sweeps
        // would have nothing to act on and they would stay invisible for the whole
        // transition.
        await cloneListOfMeasurements(new_trans)

        // labels
        // check if there are labels for the clip
        var lbls1 = getLabelsByClip(cKF.clip)
        // generate new labels if they exist in the clip
        await Promise.all(lbls1.map(o => {
            var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
            return cloneLabel(o.name, trs.id)
        }))

        // Real bug found by the user's own manual testing: `cKF`
        // (`settings.selectedKeyframe`) is a snapshot taken back when this
        // keyframe was selected in the timeline (`useTimeline.js`'s own
        // `setProperty('selectedKeyframe', { ..., orientation: ... })`) -- its
        // `.orientation` field is never refreshed after that. A plain mouse-drag
        // orbit already autosaves to the REAL keyframe (`mouseObserver.js`'s own
        // `bindOrientationSaving` -> `saveOrientation` -> `setKeyframeOrientation`,
        // no separate "confirm" step), so rotating the view after selecting this
        // keyframe and before clicking Fade Out updated the real, live-visible
        // orientation but left this cached snapshot on the OLD one -- observed by
        // the user as the fade silently using some earlier ("default"/original
        // load) orientation instead of the one actually on screen. `storeNewFade`
        // only reads `.orientation` off the `kf` it's given, so refreshing just
        // that field from the authoritative source (`getKeyframeOrientation`,
        // keyed by the stable `.id`) right before this, the only call that reads
        // it, is enough.
        storeNewFade(new_trans_name, { ...cKF, orientation: getKeyframeOrientation(cKF.id) }, 'out', null, next_tml.next_val)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_trans_name)
        // update timeline model
        pushKeyframesToRow(getProperty('currentFile'), newKeyframes)

        // sets next clip maximum value
        setKeyframeBound(getProperty('currentFile'), cKF.id, 'max', cKF.val)

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new transition
        timeline.object.setTime(new_time)
        // set keyframe to first frame of the new transition
        setKeyframe(new_kf)

        // set current representation
        setCurrentRepresentation(new_trans_name)

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'transition', action: 'add', item_name: new_trans_name })

    }

    return {
        createTransition,
        removeTransition,
        createFadeIn,
        createFadeOut
    }

}