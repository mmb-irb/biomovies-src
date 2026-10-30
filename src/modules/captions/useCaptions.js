import { computed } from 'vue'
import { appToast } from '@/modules/common/notify'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import structureStorage from '@/modules/structure/structureStorage'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { EFFECT_DEFAULTS, effectDurations } from '@/modules/captions/captionEffects'
import { captionStateAt, splitCaptionProps, joinCaptionProps, changeCaptionProps } from '@/modules/captions/captionAnimation'
import { applyCaptionState, createCaptionElement } from '@/modules/captions/captionDom'
import { revealCursor } from '@/modules/timeline/timelineZoom'

// the props of a new description (the New description button, the addDescription command)
export const newCaptionProps = () => ({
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

export default function useCaptions() {

    // the toasts through their bus, not PrimeVue's useToast(): the commands (modules/commands) call this module outside
    // a component's setup(), where useToast() throws
    const toast = appToast
    const { settings, timeline, setKeyframeC, setProperty, getProperty, setCurrentCaption, setSaved, getTimelineRow, pushKeyframesToRow } = structureSettings()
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

        const isFirstCaption = getMaxCaptionNames() === 0
        let new_capt_kfs = [globals.representations.kf_min, globals.representations.kf_gap]
        let length = globals.representations.kf_gap
        // avoid in the first creation
        if(!isFirstCaption) {
            const prev_capt_name = currCaption.value
            const prevKeyframes = getRowKeyframesC(prev_capt_name)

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
                const placementBefore = getPreviousTimelineGapC(prevKeyframes, length)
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
                new_capt_kfs = getNextTimelineGapC(prevKeyframes, length).new_keyframes
            }
        } else if(clone) {
            warnNoCaptionSelected(before, clone)
            return false;
        }

        const props = clone ? JSON.parse(JSON.stringify(captionProps(currCaption.value))) : newCaptionProps()
        return insertCaption(new_capt_kfs, props)

    }

    // The cursor on one of a description's keyframes ('start' / 'end'), selected, as a click on it in the timeline does:
    // the panel shows the description (Caption.vue). Moving the cursor clears the selection (useTimeline.js
    // onTimeChanged), so the selection comes second; on the keyframe already, the cursor steps into the description and
    // back, so that the stage shows it as it is now. The view scrolls to the cursor (timelineZoom.js revealCursor).
    const selectCaption = (caption, which = 'start') => {
        const kf = getRowKeyframesC(caption)?.[which === 'end' ? 1 : 0]
        if(!kf) return
        if(timeline.object.getTime() === kf.val) timeline.object.setTime(kf.val + (which === 'end' ? -1 : 1))
        timeline.object.setTime(kf.val)
        revealCursor(timeline.object)
        setCurrentCaption(caption)
        setKeyframeC(kf.id)
        timeline.object.redraw()
    }

    // Adds a description with `props` at `times` ([start, end], ms; the caller found the room on the descriptions' row):
    // its keyframes, their drag limits and their neighbours' (structureStorage recalculateMaxMinKFGeneric), its element on
    // the stage, and, as a click on it would, the cursor on its first keyframe, selected, the panel on it; one history
    // entry (none with `skipHistory`). Returns its id. The New / Cloned description buttons (placeCaption) find the room
    // next to the selected description; the addDescription command takes the time asked
    // (modules/commands/descriptionCommands.js).
    const insertCaption = (times, props, { skipHistory = false } = {}) => {

        // where the cursor was: an undo puts it back there (structureHistory.js pushToHistory)
        const cursorFrom = timeline.object.getTime()

        const isFirstCaption = getMaxCaptionNames() === 0
        const name = `id_${nextEntityId()}`
        const new_capt = storeNewCaption(name, times)
        pushKeyframesToRow(globals.timeline.captions, new_capt.keyframes)
        new_capt.keyframes.forEach(kf => recalculateMaxMinKFC(kf.id))
        if(isFirstCaption) timeline.object.redraw()

        // its props before the cursor goes to it: the timeline then sets it for that time (refreshCaption)
        addCaption(name, props)
        document.querySelector("#stage").appendChild(createCaptionElement(name, props))
        setProperty('firstCaption', true)

        selectCaption(name, 'start')

        if(!skipHistory) {
            setSaved(false)
            pushToHistory('timeline', { item_type: 'caption', action: 'add', item_name: name }, { from: cursorFrom })
        }
        return name
    }

    // Changes a description: `changes`, any of its props (text, font, color, background, opaque, easing, appear,
    // disappear, fadeIn / fadeOut in ms...), `values` at one of its keyframes, `which` (position, x, y, fx, fy, size,
    // opacity; the first keyframe's are its values all along when it is not animated), `animate` (whether it changes
    // between its keyframes) and `endValues` at its last keyframe: captionAnimation.js changeCaptionProps. On the stored
    // props, which the panel shows, then on the stage, for the cursor's time, and on the timeline (its bar draws the
    // effects and the opacity). The panel (Caption.vue) and the updateDescription command. History is the caller's.
    const changeCaption = (caption, changes = {}, options = {}) => {
        const props = captionProps(caption)
        if(!props) return false
        changeCaptionProps(props, { changes, ...options })
        updateCaptionStorage(caption, props)
        const el = document.getElementById(caption)
        if(el) {
            el.style.fontFamily = props.font
            el.style.color = props.color
        }
        // its text, background, place, size, opacity and effects (captionDom.js applyCaptionState)
        refreshCaption(caption)
        timeline.object?.redraw()
        return true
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
                detail: `Select the description to split with a <strong>double click</strong> (or Ctrl + click), at the point where it must be cut: the cursor goes there. The description ends at the cursor and a copy of it starts right after.`,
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
                    ? `Each part of a split description must last at least <strong>${min / 1000} s</strong>: double click the description further from its start and its end.`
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

        // cursor on the first keyframe of the second part, selected (as for clips); an undo puts it back at the cut
        const cursorFrom = timeline.object.getTime()
        timeline.object.setTime(new_capt.keyframes[0].val)
        setCurrentCaption(new_capt_name)
        setKeyframeC(new_capt.keyframes[0].id)
        timeline.object.redraw()


        toast.add({
            severity:'info',
            summary: 'Description split',
            detail: `The description now ends at the cursor, and a <strong>copy</strong> of it plays from there to where it ended.`,
            group: 'timeline',
            life: 8000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'caption', action: 'split', item_name: new_capt_name }, { from: cursorFrom })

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

        // cursor on the joined description's first keyframe, selected (setTime to the time already shown refreshes nothing);
        // an undo puts it back where it was
        const cursorFrom = timeline.object.getTime()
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
        pushToHistory('timeline', { item_type: 'caption', action: 'join', item_name: first }, { from: cursorFrom })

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
        selectCaption,
        insertCaption,
        changeCaption,
        removeCaption,
        drawCaptions

    }

}