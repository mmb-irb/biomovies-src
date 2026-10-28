import { ref, computed } from 'vue'
import globals from '@/globals'
import { appToast } from '@/modules/common/notify'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useLabels from '@/modules/structure/useLabels'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { revealCursor } from '@/modules/timeline/timelineZoom'

export default function useTransitions() {

    // the toasts through their bus, not PrimeVue's useToast(): the commands (modules/commands) call this module outside
    // a component's setup(), where useToast() throws
    const toast = appToast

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
        getLabelsByClip,
        recalculateMaxMinKF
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

        return insertTransition(kfPair.value.kfs[0].clip, kfPair.value.kfs[1].clip)

    }

    // Puts the cursor on an item just made, on its first keyframe (on its last one when the cursor is already there:
    // setTime only redraws on a change), that keyframe selected (after: a time change clears the selection), and the
    // panel on it (the message of a transition)
    const showNewItem = (name) => {
        const newKeyframes = getRowKeyframes(name)
        const onFirst = timeline.object.getTime() !== newKeyframes[0].val
        timeline.object.setTime(onFirst ? newKeyframes[0].val : newKeyframes[1].val)
        revealCursor(timeline.object)
        setKeyframe(onFirst ? newKeyframes[0].id : newKeyframes[1].id)
        setCurrentRepresentation(name)
    }

    // Adds a transition from clip `from` to clip `to`, the next one, on the timeline between them: from one step after
    // the first ends to one step before the second starts (the caller made sure there is room and that neither has a
    // transition or a fade on that side). It holds copies of both clips' representations, measurements and labels,
    // drawn here; its keyframes take the cameras where the first clip ends and the second starts. The cursor goes to
    // it; one history entry (none with `skipHistory`). Returns its id. The Transition button (createTransition) gives
    // the selected pair of keyframes; the editor's commands (modules/commands) make the room first.
    const insertTransition = async (from, to, { skipHistory = false } = {}) => {

        // where the cursor was: an undo puts it back there (structureHistory.js pushToHistory)
        const cursorFrom = timeline.object.getTime()

        // the last keyframe of the first clip and the first of the second, as stored now (their cameras included: a
        // snapshot taken when they were selected would miss a camera move made since)
        const pair = { kfs: [getStoredKeyframe(getRowKeyframes(from)[1].id), getStoredKeyframe(getRowKeyframes(to)[0].id)], gap: true }

        const name = `id_${nextEntityId()}`
        const new_trans = insertTransitionToRepresentations(name, pair)

        // Every Mol* creation is awaited before the cursor goes to the transition (what appears moments after the
        // camera is set could disturb it). The measurements too: without live nodes the transition's per-tick
        // visibility and opacity sweeps have nothing to act on, and they stayed invisible for the whole transition.
        await cloneListOfRepresentations(new_trans)
        await cloneListOfMeasurements(new_trans)
        const labels = [...getLabelsByClip(from), ...getLabelsByClip(to)]
        await Promise.all(labels.map(o => cloneLabel(o.name, new_trans.labels.filter(item => item.copy_of === o.name)[0].id)))

        storeNewTransition(name, pair)
        pushKeyframesToRow(getProperty('currentFile'), getRowKeyframes(name))
        // the drag limits of its keyframes and of the clips' towards them
        getRowKeyframes(name).forEach(kf => recalculateMaxMinKF(kf.id))

        showNewItem(name)

        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'transition', action: 'add', item_name: name }, { from: cursorFrom })
        }
        return name
    }

    // Adds a fade in before clip `clip` or a fade out after it (`side` 'in' / 'out'), `length` ms long, one step from it
    // (the caller made sure there is room and no transition or fade on that side). It holds copies of the clip's
    // representations, measurements and labels, drawn here; both its keyframes take the clip's camera at that end. The
    // cursor goes to it; one history entry (none with `skipHistory`). Returns its id. The Fade In / Fade Out buttons
    // (createFadeIn, createFadeOut) give the selected keyframe and 400 ms (t_gap); the commands any length.
    const insertFade = async (clip, side, { length = globals.representations.t_gap, skipHistory = false } = {}) => {

        // where the cursor was: an undo puts it back there
        const cursorFrom = timeline.object.getTime()

        // the clip's keyframe at that end, as stored now (its camera included, see insertTransition)
        const kf = getStoredKeyframe(getRowKeyframes(clip)[side === 'in' ? 0 : 1].id)

        const name = `id_${nextEntityId()}`
        const new_trans = insertFadeToRepresentations(name, clip, side)

        // awaited, and the measurements too: see insertTransition
        await cloneListOfRepresentations(new_trans)
        await cloneListOfMeasurements(new_trans)
        const labels = getLabelsByClip(clip)
        await Promise.all(labels.map(o => cloneLabel(o.name, new_trans.labels.filter(item => item.copy_of === o.name)[0].id)))

        // the drag limits are worked out below from the neighbours
        storeNewFade(name, kf, side, side === 'in' ? 0 : null, side === 'out' ? 0 : null, length)
        pushKeyframesToRow(getProperty('currentFile'), getRowKeyframes(name))
        getRowKeyframes(name).forEach(item => recalculateMaxMinKF(item.id))
        recalculateMaxMinKF(kf.id)

        showNewItem(name)

        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'transition', action: 'add', item_name: name }, { from: cursorFrom })
        }
        return name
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

        // the cursor stays where it is (it went to 0: far from the place in a long timeline), as when a clip is removed
        timeline.object.redraw()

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

        return insertFade(cKF.clip, 'in')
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

        return insertFade(cKF.clip, 'out')

    }

    return {
        createTransition,
        insertTransition,
        removeTransition,
        createFadeIn,
        createFadeOut,
        insertFade
    }

}