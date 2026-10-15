import { computed } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import leftMouseImg from '@/assets/statusbar/left-mouse.png'
import wheelMouseImg from '@/assets/statusbar/wheel-mouse.png'
import rightMouseImg from '@/assets/statusbar/right-mouse.png'

export default function useStatusBar() {

    const { timeline, getKeyframe, getKeyframeC, getProperty, setProperty } = structureSettings()

    const ipcRenderer = window.ipcRenderer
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
                return `<img src="${leftMouseImg}" class="img-sbar" style="height:15px; position:relative; top:-1px; margin-right:3px; " /> <span style="position:relative; top:-5px;">Mouse left click for <strong>rotation</strong></span>
                        <img src="${wheelMouseImg}" class="img-sbar" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse wheel for <strong>zoom</strong></span>
                        <img src="${rightMouseImg}" class="img-sbar" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse right click for <strong>translation</strong></span>`
            } else {
                return `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Click on a single <strong>clip keyframe</strong> for modifying Stage`
            }
        }),
        tools: computed(() => {
            if(isKeyFrame.value) {
                return `<i class="fa-solid fa-up-down-left-right" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> <strong>Drag</strong> handler for <strong>moving Tools</strong> around the Stage
                        <i class="fa-solid fa-solid fa-arrow-down-up-across-line" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Double click</strong> on handler for <strong>collapsing</strong> / <strong>expanding</strong> Tools`
            } else {
                return `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Click on a single <strong>clip keyframe</strong> for enabling <strong>all tools</strong>
                        <i class="fa-solid fa-up-down-left-right" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Drag</strong> handler for <strong>moving Tools</strong> around the Stage
                        <i class="fa-solid fa-solid fa-arrow-down-up-across-line" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Double click</strong> on handler for <strong>collapsing</strong> / <strong>expanding</strong> Tools`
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
        }),
        gvertical: computed(() => {
            return `<i class="fa-solid fa-down-left-and-up-right-to-center fa-rotate-by" style="--fa-rotate-angle: -45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Drag and drop to modify <strong>Stage</strong> and <strong>Timeline</strong> sizes`
        }),
        gcorner: computed(() => {
            return `<i class="fa-solid fa-up-down-left-right" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Drag and drop to modify <strong>Stage</strong>, <strong>Representations</strong> and <strong>Timeline</strong> sizes at once`
        }),
        ghorizontal: computed(() => {
            return `<i class="fa-solid fa-down-left-and-up-right-to-center fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Drag and drop to modify <strong>Stage</strong> and <strong>Representations</strong> sizes`
        })
    }

    const setMessage = (area) => {
        if(document.querySelector("#status-bar #sb-tips"))
            document.querySelector("#status-bar #sb-tips").innerHTML = messages[area].value
    }

    const changeTheme = async(t = null) => {

        let theme

        if(!t) {
            theme = getProperty('theme') === 'dark' ? 'light' : 'dark'
            setProperty('theme', theme)
        } else theme = t

        const tc = themeColors.css
        const cssRoot = document.documentElement;

        // modify css variables
        for (const key in tc) {
            cssRoot.style.setProperty(key, tc[key][theme])
        }

        // modify timeline options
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

        // trick for images in status bar
        const fltr = theme === 'dark' ? '0' : '100'
        document.querySelectorAll(".img-sbar").forEach(item => item.style.filter = `invert(${fltr}%)`)

        // flipping theme icon when clicking
        document.querySelector('#sb-theme i').classList.add('fa-flip')
        setTimeout(() => {
            document.querySelector('#sb-theme i').classList.remove('fa-flip')
            document.querySelector('#sb-theme i').classList.add('fa-flip-horizontal')
        }, 500);

        // modify menu item 
        //var isMac = await ipcRenderer.invoke('platform')
        var mt = theme === 'dark' ? 'light' : 'dark'
        //var menu_id = isMac ? 7 : 3
        ipcRenderer.send("modify-menu-theme", { theme: mt/*, menu_id: menu_id*/ })

    }

    return {
        setMessage,
        changeTheme
    }

}