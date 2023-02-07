import { computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'

export default function useCaptions() {

    const toast = useToast()
    const { settings, timeline, timelineModel, setKeyframeC } = structureSettings()
    const { 
        storeNewCaption, 
        getNextTimelineGapC, 
        getMaxCaptionNames,
        getRowKeyframesC,
        addCaption
    } = structureStorage()
    const { hex2rgba } = commonUtils()

    const currCaption = computed(() => settings.currentCaption)

    const createNewCaption = () => {

        if(!currCaption.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No caption selected', 
                detail: `Before creating a new caption, an existing one must be selected. The new caption will be added <strong>after this selected caption</strong>. If there
                is not enough space, the new caption will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log("New caption!")

        //console.log(timelineModel)

        var max_capt = getMaxCaptionNames()
        // new clip name
        const new_capt_name = `caption_${max_capt + 1}`

        let new_capt_kfs = [globals.representations.kf_min, globals.representations.kf_gap]
        let prevKeyframes = null
        let nxt_tml_gp = null
        // avoid in the first creation
        if(max_capt > 0) {
            const prev_capt_name = currCaption.value
            prevKeyframes = getRowKeyframesC(prev_capt_name)

            nxt_tml_gp = getNextTimelineGapC(prevKeyframes)
            new_capt_kfs = nxt_tml_gp.new_keyframes
        }

        // 
        const new_capt = storeNewCaption(new_capt_name, new_capt_kfs)

        // update timeline model
        timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0].keyframes.push(...new_capt.keyframes)

        // avoid in the first creation (only calculate limits from the second one onwards)
        if(prevKeyframes) {
            // sets previous clip maximum value
            timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === prevKeyframes[1].id)[0].max = prevKeyframes[1].val
            // sets new clip minimum value
            timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === new_capt.keyframes[0].id)[0].min = new_capt.keyframes[0].val
            // if new clip between clips, set max value for new and min for next clip
            if(nxt_tml_gp.limits.limit_new) {
                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === new_capt.keyframes[1].id)[0].max = nxt_tml_gp.limits.limit_new
                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === nxt_tml_gp.limits.next_clip)[0].min = nxt_tml_gp.limits.limit_next
            }
        }

        // dirty trick for "resetting" the timeline and avoid to load at the beggining representations that souldn't be there
        const currTime = timeline.getTime()
        timeline.setTime(currTime + globals.timeline.step)
        setTimeout(() => timeline.setTime(currTime), 1 )

        const props = {
            text: 'I\'m a text',
            background: '#000000',
            size: 50,
            opaque: true,
            color: '#ffffff',
            font: 'Arial',
            position: 'bc'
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

        // append html element to stage
        document.querySelector("#stage").appendChild(caption)

        //console.log(new_capt.keyframes[0].id)
        // sense posar-ho aquí ja es crida dos cops...
        //setKeyframeC(new_capt.keyframes[0].id)

        addCaption(new_capt_name, props)

        // ICONS FOR ALIGN:
        //<i class="fa-solid fa-t"></i> <i class="fa-solid fa-l"></i> <i class="fa-solid fa-xmark fa-rotate-by" style="--fa-rotate-angle: 45deg;"></i>

    }

    const setCaptionsVisibility = (caption, status) => {
        document.querySelectorAll(".caption").forEach(item => item.style.visibility = 'hidden' )

        if(caption && status) {
            try {
                document.querySelector(`#${caption}`).style.visibility = 'visible'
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
            case 'position': document.querySelector(`#${caption}`).classList.remove(...document.querySelector(`#${caption}`).classList);
                             document.querySelector(`#${caption}`).classList.add('caption', `caption-${val}`);
                             break;
        }

    }

    return  {

        createNewCaption,
        setCaptionsVisibility,
        updateCaption

    }

}