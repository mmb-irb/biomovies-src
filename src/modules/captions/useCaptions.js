import { computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { FADE_DEFAULTS, fadeOpacityAt } from '@/modules/captions/captionFades'
export default function useCaptions() {

    const toast = useToast()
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
        getCaptionProperties
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { hex2rgba } = commonUtils()
    const { drawAllCaptions } = commonRepresentations()

    const currCaption = computed(() => settings.currentCaption)

    const warnNoCaptionSelected = (before = false) => {
        toast.add({
            severity:'warn',
            summary: 'No description selected',
            detail: before
                ? `Before creating a new description, an existing one must be selected. The new description will be added <strong>before this selected description</strong>, if there is room.`
                : `Before creating a new description, an existing one must be selected. The new description will be added <strong>after this selected description</strong>. If there is not enough space, the new description will be added at <strong>the end of the timeline</strong>.`,
            group: 'timeline',
            life: 15000
        });
    }

    // `position`: 'after' the selected description (in the gap after it, or at the end of the timeline when there is no
    // room) or 'before' it (only when there is room, see getPreviousTimelineGapC), as for clips (useRepresentations.js
    // createNewClip). The first description of a project goes at the start of the timeline either way.
    const createNewCaption = (position = 'after') => {

        const before = position === 'before'

        console.log(currCaption.value, getProperty('firstCaption'))

        if(!currCaption.value && getProperty('firstCaption')) {
            warnNoCaptionSelected(before)
            return false;
        }

        console.log("New caption!")

        //console.log(timelineModel)

        var isFirstCaption = getMaxCaptionNames() === 0
        // new clip name
        const new_capt_name = `id_${nextEntityId()}`

        let new_capt_kfs = [globals.representations.kf_min, globals.representations.kf_gap]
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
            if(!prevKeyframes) {
                warnNoCaptionSelected(before)
                return false;
            }

            if(before) {
                // checked before anything is created
                placementBefore = getPreviousTimelineGapC(prevKeyframes)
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
                nxt_tml_gp = getNextTimelineGapC(prevKeyframes)
                new_capt_kfs = nxt_tml_gp.new_keyframes
            }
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

        const props = {
            text: 'I\'m a text',
            background: '#000000',
            size: 50,
            opaque: true,
            color: '#ffffff',
            font: 'Arial',
            position: 'bc',
            ...FADE_DEFAULTS
        }

        // create html element 
        const caption = document.createElement("div")
        caption.setAttribute('id', new_capt_name)
        caption.classList.add('caption', 'caption-bc');
        caption.innerText = props.text
        caption.style.color = props.color
        caption.style.backgroundColor = hex2rgba(props.background, 0.6)
        caption.style.fontSize = `${props.size}px`
        caption.style.fontFamily = props.font
        caption.style.padding = '15px'

        // append html element to stage
        document.querySelector("#stage").appendChild(caption)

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

    // the description shown at `time` (the others hidden), at the opacity of its fades for that time (captionFades.js;
    // while the right panel edits it, main.css's .caption-editing shows it whole)
    const setCaptionsVisibility = (caption, status, time = null) => {
        document.querySelectorAll(".caption").forEach(item => item.style.visibility = 'hidden' )

        if(caption && status) {
            try {
                const el = document.querySelector(`#${caption}`)
                el.style.visibility = 'visible'
                const kfs = getRowKeyframesC(caption)
                el.style.opacity = typeof time === 'number' && kfs?.[1]
                    ? String(fadeOpacityAt(getCaptionProperties(caption), kfs[0].val, kfs[1].val, time))
                    : ''
            } catch (e) { /* */ }
        }

    }

    const updateCaption = (caption, prop, val, bgcolor = null) => {

        switch(prop) {
            case 'text': document.querySelector(`#${caption}`).innerText = val
                         break;
            case 'size': document.querySelector(`#${caption}`).style.fontSize = `${val}px`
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
            // only the position class is swapped: the others (caption-editing, see Caption.vue) stay
            case 'position': {
                                const el = document.querySelector(`#${caption}`)
                                el.classList.remove(...[...el.classList].filter(c => /^caption-(t|m|b)(l|c|r)$/.test(c)))
                                el.classList.add('caption', `caption-${val}`)
                                break;
                             }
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

    const drawCaptions = (captions) => {
        drawAllCaptions(captions)
        
        // dirty trick for "resetting" the timeline and avoid to load all the captions at the same time
        timeline.object.setTime(100)
    }

    return  {

        createNewCaption,
        setCaptionsVisibility,
        updateCaption,
        removeCaption,
        drawCaptions

    }

}