import { computed } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'

export default function useStatusBar() {

    const { timeline, getKeyframe, getKeyframeC, getProperty, setProperty } = structureSettings()

    const themeColors = globals.themeColors

    const isKeyFrame = computed(() => getKeyframe() !== null)
    const isKeyFrameCaption = computed(() => getKeyframeC() !== null)
    const isTraj = computed(() => getProperty('isTraj'))

    const messages = {
        timeline: computed(() => {
            if(isKeyFrame.value) {
                return `<i class="fa-solid fa-plus" style="position:relative; margin-right:3px;"></i> To create new item, click on the <strong>New</strong> button
                        <i class="fa-solid fa-image" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> See right panel for modifying <strong>clip representations</strong> 
                        <i class="fa-solid fa-film" style="position:relative; margin:0 3px 0 10px; "></i> To select a <strong>whole clip</strong>: Ctrl + click on the clip`
            } else if (isKeyFrameCaption.value) {
                return `<i class="fa-solid fa-plus" style="position:relative; margin-right:3px;"></i> To create new item, click on the <strong>New</strong> button
                        <i class="fa-solid fa-text-height" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> See right panel for modifying <strong>description properties</strong> 
                        <i class="fa-solid fa-film" style="position:relative; margin:0 3px 0 10px; "></i> To select a <strong>whole clip</strong>: Ctrl + click on the clip`
            } else {
                return `<i class="fa-solid fa-plus" style="position:relative; margin-right:3px;"></i> To create new item, click on the <strong>New</strong> button
                        <i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Click on a <strong>clip / description keyframe</strong> for modifying properties 
                        <i class="fa-solid fa-film" style="position:relative; margin:0 3px 0 10px; "></i> To select a <strong>whole clip</strong>: Ctrl + click on the clip`
            }
        }),
        stage: computed(() => {
            if(isKeyFrame.value) {
                return `<img src="${require("@/assets/statusbar/left-mouse.png")}" style="height:15px; position:relative; top:-1px; margin-right:3px; /*filter: invert(100%);*/" /> <span style="position:relative; top:-5px;">Mouse left click for rotation</span>
                        <img src="${require("@/assets/statusbar/wheel-mouse.png")}" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse wheel for zoom</span>
                        <img src="${require("@/assets/statusbar/right-mouse.png")}" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse right click for translation</span>`
            } else {
                return `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Click on a single <strong>clip keyframe</strong> for modifying stage`
            }
        }),
        controls: computed(() => {
            if(isKeyFrame.value) {
                return `<i class="fa-solid fa-image" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Create, modify, clone, hide / show and remove <strong>clip representations</strong>
                        <i class="fa-regular fa-object-group" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Select a <strong>set of molecules</strong> from your structure
                        <i class="fa-solid fa-palette" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Modify <strong>visualization</strong> of selected molecules ${isTraj.value ? 'and <strong>trajectory</strong> properties' : ''}`
            } else if (isKeyFrameCaption.value) {
                return `<i class="fa-solid fa-text-height" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Modify <strong>description text and properties</strong>`
            } else {
                return `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Click on a <strong>clip / description keyframe</strong> for modifying representation ${isTraj.value ? 'and <strong>trajectory</strong> ' : ''} properties`
            }
        })
    }

    const setMessage = (area) => {
        if(document.querySelector("#status-bar #sb-tips"))
            document.querySelector("#status-bar #sb-tips").innerHTML = messages[area].value
    }

    const changeTheme = () => {

        const theme = getProperty('theme') === 'dark' ? 'light' : 'dark'
        setProperty('theme', theme)

        const tc = themeColors.css
        const cssRoot = document.documentElement;

        for (const key in tc) {
            cssRoot.style.setProperty(key, tc[key][theme])
        }

        const options = timeline.object.getOptions();
        const tm = themeColors.timeline
        options.fillColor = tm.fillColor[theme]
        options.headerFillColor = tm.headerFillColor[theme]
        options.tickColor = tm.tickColor[theme]
        options.labelsColor = tm.labelsColor[theme]
        options.rowsStyle.fillColor = tm.rowsStyle.fillColor[theme]
        options.timelineStyle.strokeColor = tm.timelineStyle.strokeColor[theme]
        options.timelineStyle.capStyle.fillColor = tm.timelineStyle.capStyle.fillColor[theme]
        timeline.object.setOptions(options)

    }

    return {
        setMessage,
        changeTheme
    }

}