import { computed } from 'vue'
import { appToast } from '@/modules/common/notify'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { EFFECT_DEFAULTS, effectDurations } from '@/modules/captions/captionEffects'
import { captionStateAt, splitCaptionProps, joinCaptionProps } from '@/modules/captions/captionAnimation'
import { applyCaptionState, createCaptionElement } from '@/modules/captions/captionDom'
export default function useCaptions() {

    // the toasts through their bus, not PrimeVue's useToast(): the commands (modules/commands) call this module outside
    // a component's setup(), where useToast() throws
    const toast = appToast
    const { settings, timeline, setKeyframeC, setProperty, getProperty, setCurrentCaption, setSaved, getTimelineRow, pushKeyframesToRow, setKeyframeBound } = structureSettings()
    const { 
        storeNewCaption,
        getNextTimelineGapC,
        getPreviousTimelineGapC,
        recalculateMaxMinKFC,
        getMaxCaptionNames,
        nextEntityId,
        getRowKeyframesC,
        addCaption,
        removeCaptionStorage,
        setCaptionBounds,
        getAllCaptions,
        getKeyframeInfo,
        getJoinableCaptions,
        setKeyframeValueC,
        updateCaptionStorage
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { hex2rgba } = commonUtils()
    const { drawAllCaptions } = commonRepresentations()

    // A description's element set for `time` (default: the timeline's cursor): place, size, opacity, appear / disappear
    // effects (captionAnimation.js, captionEffects.js). Also after the panel changes one of them.
    const refreshCaption = (caption, time = null) => {
        const el = caption ? document.getElementById(caption) : null
        const kfs = caption ? getRowKeyframesC(caption) : null
        const props = (getAllCaptions() || []).find(item => item.id === caption)?.props
        if(!el || !kfs?.[1] || !props) return
        const t = typeof time === 'number' ? time : (timeline.object?.getTime() ?? kfs[0].val)
        applyCaptionState(el, captionStateAt(props, kfs[0].val, kfs[1].val, t), props)
    }

    const currCaption = computed(() => settings.currentCaption)
    const captionProps = (caption) => (getAllCaptions() || []).find(item => item.id === caption)?.props

    const warnNoCaptionSelected = (before = false, clone = false) => {
        toast.add({
            severity:'warn',
            summary: 'No description selected',
            detail: clone
                ? `Select the description to clone (click one of its keyframes). The copy goes <strong>${before ? 'before it</strong>, if there is room' : 'after it</strong>, or at <strong>the end of the timeline</strong> when there is not enough space'}.`
                : before
                ? `Before creating a new description, an existing one must be selected. The new description will be added <strong>before this selected description</strong>, if there is room.`
                : `Before creating a new description, an existing one must be selected. The new description will be added <strong>after this selected description</strong>. If there is not enough space, the new description will be added at <strong>the end of the timeline</strong>.`,
            group: 'timeline',
            life: 15000
        });
    }

    // the props of a new description
    const newCaptionProps = () => ({
        text: 'I\'m a text',
        background: '#000000',
        size: 50,
        opaque: true,
        color: '#ffffff',
        font: 'Arial',
        position: 'bc',
        // dragged from the position (frame heights), opacity, and no change between the keyframes (captionAnimation.js)
        x: 0,
        y: 0,
        opacity: 1,
        animate: false,
        ...EFFECT_DEFAULTS
    })

    // `position`: 'after' the selected description (in the gap after it, or at the end of the timeline when there is no
    // room) or 'before' it (only when there is room, see getPreviousTimelineGapC), as for clips (useRepresentations.js
    // createNewClip). The first description of a project goes at the start of the timeline either way.
    const createNewCaption = (position = 'after') => placeCaption(position, false)

    // A copy of the selected description (its text, look, animation and effects, and its length), after or before it as
    // createNewCaption places a new one (useRepresentations.js cloneClip for clips).
    const cloneCaption = (position = 'after') => placeCaption(position, true)

    const placeCaption = (position, clone) => {

        const before = position === 'before'

        if(!currCaption.value && (clone || getProperty('firstCaption'))) {
            warnNoCaptionSelected(before, clone)
            return false;
        }

        console.log(clone ? "Cloned caption!" : "New caption!")

        //console.log(timelineModel)

        var isFirstCaption = getMaxCaptionNames() === 0
        // new clip name
        const new_capt_name = `id_${nextEntityId()}`

        let new_capt_kfs = [globals.representations.kf_min, globals.representations.kf_gap]
        let length = globals.representations.kf_gap
        let prevKeyframes = null
        let nxt_tml_gp = null
        let placementBefore = null
        // avoid in the first creation
        if(!isFirstCaption) {
            const prev_capt_name = currCaption.value
            prevKeyframes = getRowKeyframesC(prev_capt_name)

            // currentCaption can end up stale (pointing at a caption that no
            // longer exists) -- fall back to the same warning instead of
            // crashing on the lookups below
            if(!prevKeyframes || (clone && !captionProps(prev_capt_name))) {
                warnNoCaptionSelected(before, clone)
                return false;
            }
            // a copy is as long as its original
            if(clone) length = prevKeyframes[1].val - prevKeyframes[0].val

            if(before) {
                // checked before anything is created
                placementBefore = getPreviousTimelineGapC(prevKeyframes, length)
                if(!placementBefore) {
                    toast.add({
                        severity:'warn',
                        summary: 'No room before this description',
                        detail: `A new description needs at least <strong>${globals.representations.t_gap / 1000} s</strong> free before the selected description. Move the description to the right, or add the new one after it.`,
                        group: 'timeline',
                        life: 15000
                    });
                    return false;
                }
                new_capt_kfs = placementBefore.new_keyframes
            } else {
                nxt_tml_gp = getNextTimelineGapC(prevKeyframes, length)
                new_capt_kfs = nxt_tml_gp.new_keyframes
            }
        } else if(clone) {
            warnNoCaptionSelected(before, clone)
            return false;
        }

        // 
        const new_capt = storeNewCaption(new_capt_name, new_capt_kfs)

        // update timeline model
        pushKeyframesToRow(globals.timeline.captions, new_capt.keyframes)

        // avoid in the first creation (only calculate limits from the second one onwards)
        if(prevKeyframes && before) {
            // the description before (its last keyframe), the new one and the selected one (structureStorage
            // recalculateMaxMinKFGeneric sets each keyframe's limits and its neighbours')
            const ids = [placementBefore.prev_keyframe, new_capt.keyframes[0].id, new_capt.keyframes[1].id, prevKeyframes[0].id]
            ids.filter(Boolean).forEach(id => recalculateMaxMinKFC(id))
        } else if(prevKeyframes) {
            // sets previous clip maximum value
            setKeyframeBound(globals.timeline.captions, prevKeyframes[1].id, 'max', prevKeyframes[1].val)
            // sets new clip minimum value
            setKeyframeBound(globals.timeline.captions, new_capt.keyframes[0].id, 'min', new_capt.keyframes[0].val)
            // if new clip between clips, set max value for new and min for next clip
            if(nxt_tml_gp.limits.limit_new) {
                setKeyframeBound(globals.timeline.captions, new_capt.keyframes[1].id, 'max', nxt_tml_gp.limits.limit_new)
                setKeyframeBound(globals.timeline.captions, nxt_tml_gp.limits.next_clip, 'min', nxt_tml_gp.limits.limit_next)
            }
        }

        if(isFirstCaption) {
            timeline.object.redraw()
        }

        const props = clone ? JSON.parse(JSON.stringify(captionProps(currCaption.value))) : newCaptionProps()

        // create html element and append it to the stage
        document.querySelector("#stage").appendChild(createCaptionElement(new_capt_name, props))

        setProperty('firstCaption', true)

        // set time timeline to first frame of the new clip
        timeline.object.setTime(new_capt.keyframes[0].val)
        // set keyframe to first frame of the new clip
        // sense posar-ho aquí ja es crida dos cops...
        setKeyframeC(new_capt.keyframes[0].id)

        addCaption(new_capt_name, props)

        setCurrentCaption(new_capt_name)

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'caption', action: 'add', item_name: new_capt_name })

    }

    // the description shown at `time` (the others hidden), set for that time (refreshCaption)
    const setCaptionsVisibility = (caption, status, time = null) => {
        document.querySelectorAll(".caption").forEach(item => item.style.visibility = 'hidden' )

        if(caption && status) {
            try {
                document.querySelector(`#${caption}`).style.visibility = 'visible'
                refreshCaption(caption, time)
            } catch (e) { /* */ }
        }

    }

    // the element after a change of the panel (Caption.vue); the props are already changed in the storage
    const updateCaption = (caption, prop, val, bgcolor = null) => {

        switch(prop) {
            case 'text': document.querySelector(`#${caption}`).innerText = val
                         break;
            case 'font': document.querySelector(`#${caption}`).style.fontFamily = val
                         break;
            case 'color': document.querySelector(`#${caption}`).style.color = val
                         break;
            case 'background': document.querySelector(`#${caption}`).style.backgroundColor = hex2rgba(val, 0.6)
                         break;
            case 'opaque':  val ?
                            document.querySelector(`#${caption}`).style.backgroundColor = hex2rgba(bgcolor, 0.6) :
                            document.querySelector(`#${caption}`).style.backgroundColor = hex2rgba(bgcolor, 0)
                         break;
            // size, position, drag offset, opacity, animation, fades (captionAnimation.js): set for the cursor's time
            default: refreshCaption(caption)
        }

    }

    // `skipHistory`: the caller removes several items at once and pushes a single history entry itself
    const removeCaption = (caption, { skipHistory = false } = {}) => {

        console.log(`removing caption ${caption}`)

        // get caption bounds for recalculating min / max further
        setCaptionBounds(caption)

        // clean captions & captionNames from structureStorage 
        removeCaptionStorage(caption)

        // remove from timeline
        const row = getTimelineRow(globals.timeline.captions)
        row.keyframes = row.keyframes.filter(item => item.caption !== caption)

        timeline.object.redraw()

        // remove from html
        const node =  document.querySelector(`#${caption}`)
        node.parentNode.removeChild(node)

        setProperty('removeClip', { status: false, name: null })

        setCurrentCaption(null)

        // set saved to false & update history
        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'caption', action: 'remove', item_name: caption })
        }
        
    }

    // The description a selection is, when it is one whole description (both its keyframes and nothing else: Ctrl +
    // click on it, which also puts the cursor where it was clicked), or null
    const selectedWholeCaption = () => {
        const kfs = getProperty('multipleKFsPushC') || []
        if(kfs.length !== 2 || (getProperty('multipleKFsPush') || []).length) return null
        const a = getKeyframeInfo(kfs[0].id)
        const b = getKeyframeInfo(kfs[1].id)
        return a && b && a.parentKind === 'caption' && a.parentId === b.parentId ? a.parentId : null
    }

    // the timeline's keyframe objects of the descriptions row are copies of the stored ones once a project is reopened
    // or an undo has run: both get the new time
    const setDescriptionKeyframeTime = (kf, time) => {
        setKeyframeValueC(kf, time)
        const rowKf = getTimelineRow(globals.timeline.captions).keyframes.find(item => item.id === kf)
        if(rowKf) rowKf.val = time
    }

    // Splits the selected description (a whole one: Ctrl + click it where it must be cut, which puts the cursor there)
    // in two at the timeline cursor, as splitClip does for clips: it ends at the cursor and a copy of it starts one step
    // later, ending where it ended. What plays does not change (captionAnimation.js splitCaptionProps): the first part
    // appears as it did, the second disappears as it did, and an animated one goes on from where it was. The cut must be
    // outside its appear and disappear effects; each part lasts at least split_min.
    const splitCaption = () => {

        const caption = selectedWholeCaption()
        const props = caption ? captionProps(caption) : null
        if(!caption || !props) {
            toast.add({
                severity:'warn',
                summary: 'No description selected',
                detail: `Select the description to split with <strong>Ctrl + click</strong>, at the point where it must be cut: the cursor goes there. The description ends at the cursor and a copy of it starts right after.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        const step = globals.timeline.step
        const time = Math.round(timeline.object.getTime() / step) * step
        const kfs = getRowKeyframesC(caption)
        const start = kfs[0].val
        const end = kfs[1].val
        const min = globals.representations.split_min
        if(end - start < 2 * min + step) {
            toast.add({
                severity:'warn',
                summary: 'Description too short to split',
                detail: `Each part of a split description must last at least <strong>${min / 1000} s</strong>; this description lasts ${(end - start) / 1000} s.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }
        if(time - start < min || end - (time + step) < min) {
            const inside = time > start && time < end
            toast.add({
                severity:'warn',
                summary: inside ? 'Too close to the end of the description' : 'The cursor is not on the selected description',
                detail: inside
                    ? `Each part of a split description must last at least <strong>${min / 1000} s</strong>: Ctrl + click the description further from its start and its end.`
                    : `The description is cut at the timeline cursor: <strong>Ctrl + click the description</strong> where it must be cut (it selects it and moves the cursor there).`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }
        const { fadeIn, fadeOut } = effectDurations(props, start, end)
        if(time < start + fadeIn || time + step > end - fadeOut) {
            toast.add({
                severity:'warn',
                summary: 'The cursor is on an appear or disappear effect',
                detail: `A description is cut once it has appeared and before it starts to disappear: Ctrl + click it further from its ends, or shorten its <strong>Appear</strong> / <strong>Disappear</strong>.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        console.log("Split caption")

        const { first, second } = splitCaptionProps(props, start, end, time, time + step)
        const new_capt_name = `id_${nextEntityId()}`

        // the first part ends at the cursor
        setDescriptionKeyframeTime(kfs[1].id, time)
        updateCaptionStorage(caption, first)

        // the second part, from one step after the cursor to where the description ended
        const new_capt = storeNewCaption(new_capt_name, [time + step, end])
        pushKeyframesToRow(globals.timeline.captions, new_capt.keyframes)
        addCaption(new_capt_name, second)
        document.querySelector("#stage").appendChild(createCaptionElement(new_capt_name, second))

        // drag limits of the four keyframes and of their neighbours
        ;[kfs[0].id, kfs[1].id, new_capt.keyframes[0].id, new_capt.keyframes[1].id].forEach(id => recalculateMaxMinKFC(id))

        // cursor on the first keyframe of the second part, selected (as for clips)
        timeline.object.setTime(new_capt.keyframes[0].val)
        setCurrentCaption(new_capt_name)
        setKeyframeC(new_capt.keyframes[0].id)
        timeline.object.redraw()

        setProperty('removeClipEnabled', true)

        toast.add({
            severity:'info',
            summary: 'Description split',
            detail: `The description now ends at the cursor, and a <strong>copy</strong> of it plays from there to where it ended.`,
            group: 'timeline',
            life: 8000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'caption', action: 'split', item_name: new_capt_name })

    }

    // Joins two consecutive descriptions in one (the opposite of splitCaption, as joinClips for clips): the selection is
    // the last keyframe of a description and the first keyframe of the next one (structureStorage getJoinableCaptions).
    // The first takes the place of both (captionAnimation.js joinCaptionProps): it keeps its text and look -- when the
    // second's differ, which are then lost, the user is asked first --, appears as it did, disappears as the second did and
    // goes from its own values to the second's. The two parts of a split description give it back.
    const joinCaptions = async () => {

        const pair = getJoinableCaptions(getProperty('multipleKFsPushC'))
        if(!pair) {
            toast.add({
                severity:'warn',
                summary: 'Select two consecutive descriptions',
                detail: `Select the <strong>last keyframe of a description</strong> and, with <strong>Shift + click</strong>, the <strong>first keyframe of the description right after it</strong>.`,
                group: 'timeline',
                life: 10000
            });
            return false;
        }

        const { first, second } = pair
        const a = captionProps(first)
        const b = captionProps(second)
        if(!a || !b) return false
        const look = (p) => JSON.stringify([p.text, p.font, p.color, p.background, !!p.opaque])
        if(look(a) !== look(b) && !(await window.ipcRenderer.invoke('confirm-warning', 'The two descriptions do not have the same text and look. The joined description keeps those of the first one: the text and look of the second one will be lost.'))) return false

        console.log("Join captions")

        const kfsFirst = getRowKeyframesC(first)
        const end = getRowKeyframesC(second)[1].val
        const joined = joinCaptionProps(a, b)

        // the second description goes (storage, keyframes, frames, stage, timeline)
        removeCaption(second, { skipHistory: true })

        // the first one ends where the second ended
        setDescriptionKeyframeTime(kfsFirst[1].id, end)
        updateCaptionStorage(first, joined)
        ;[kfsFirst[0].id, kfsFirst[1].id].forEach(id => recalculateMaxMinKFC(id))

        // the selection held a keyframe that is gone
        setProperty('multipleKFsPushC', [])
        setProperty('removeClip', { status: false, name: null })

        // cursor on the joined description's first keyframe, selected (setTime to the time already shown refreshes nothing)
        const startTime = kfsFirst[0].val
        if(timeline.object.getTime() === startTime) timeline.object.setTime(startTime + globals.timeline.step)
        timeline.object.setTime(startTime)
        setCurrentCaption(first)
        setKeyframeC(kfsFirst[0].id)
        timeline.object.redraw()

        toast.add({
            severity:'info',
            summary: 'Descriptions joined',
            detail: look(a) === look(b)
                ? `The two descriptions are now <strong>one description</strong>.`
                : `The two descriptions are now <strong>one description</strong>, with the text and look of the first one.`,
            group: 'timeline',
            life: 8000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'caption', action: 'join', item_name: first })

    }

    const drawCaptions = (captions) => {
        drawAllCaptions(captions)
        
        // dirty trick for "resetting" the timeline and avoid to load all the captions at the same time
        timeline.object.setTime(100)
    }

    return  {

        createNewCaption,
        cloneCaption,
        splitCaption,
        joinCaptions,
        selectedWholeCaption,
        setCaptionsVisibility,
        refreshCaption,
        updateCaption,
        removeCaption,
        drawCaptions

    }

}