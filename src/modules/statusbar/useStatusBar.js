import { computed } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import { exploration } from '@/modules/timeline/exploration'
import { singleClipKeyframe, clipAtCursor, stageInteraction } from '@/modules/timeline/stageInteraction'
import leftMouseImg from '@/assets/statusbar/left-mouse.png'
import wheelMouseImg from '@/assets/statusbar/wheel-mouse.png'
import rightMouseImg from '@/assets/statusbar/right-mouse.png'
import { KEYS } from '@/modules/common/shortcutKeys'

export default function useStatusBar() {

    const { timeline, getKeyframe, getKeyframeC, getProperty, setProperty } = structureSettings()

    const ipcRenderer = window.ipcRenderer
    const themeColors = globals.themeColors

    const isKeyFrame = computed(() => getKeyframe() !== null)
    // one clip keyframe alone: what makes the stage move the camera and the tools available (timeline/stageInteraction.js,
    // tools/Center.vue). A whole clip or several keyframes selected still leave a current keyframe, which made the
    // stage hint describe the mouse controls while the stage did not respond.
    const isSingleClipKeyFrame = singleClipKeyframe
    const isKeyFrameCaption = computed(() => getKeyframeC() !== null)
    // nothing selected and the timeline cursor resting on a clip: the right panel edits that clip (Controls.vue), but
    // not while the timeline plays; the stage takes clicks for it (its labels, distances and angles)
    const isClipAtCursor = clipAtCursor
    const isTraj = computed(() => getProperty('isTraj'))
    // exploration mode (modules/timeline/exploration.js)
    const exploring = computed(() => exploration.on)

    // one hint of the timeline: an icon and a short text (the first one without the left gap)
    const tmlHint = (icon, text, first = false, iconStyle = '') =>
        `<i class="${icon}" style="font-size:10px; position:relative; top:-1px; margin:${first ? '0 3px 0 0' : '0 3px 0 10px'};${iconStyle}"></i> ${text}`
    // what the timeline does with the mouse, whatever is selected (useTimeline.js onMouseDown / onSelected, timelineZoom.js)
    const timelineMouseHints = [
        tmlHint('fa-solid fa-arrow-pointer', '<strong>Shift + click</strong>: select several'),
        tmlHint('fa-solid fa-film', `<strong>Double click</strong> (or ${KEYS.ctrl} + click): whole clip or description`),
        tmlHint('fa-solid fa-arrows-left-right', '<strong>Drag</strong> a selection to move it'),
        tmlHint('fa-solid fa-magnifying-glass', `<strong>${KEYS.ctrl} + wheel</strong>: zoom`)
    ].join(' ')

    const messages = {
        timeline: computed(() => {
            if(exploring.value) {
                return `${tmlHint('fa-solid fa-binoculars', '<strong>Exploring the stage</strong>: the timeline is paused', true)}
                        ${tmlHint('fa-solid fa-arrow-rotate-left', '<strong>Back to timeline</strong> button or <strong>Esc</strong> to go back')}`
            } else if(isKeyFrame.value || isClipAtCursor.value) {
                return `${tmlHint('fa-solid fa-image', 'Right panel: <strong>clip representations</strong>', true)} ${timelineMouseHints}`
            } else if (isKeyFrameCaption.value) {
                return `${tmlHint('fa-solid fa-text-height', 'Right panel: <strong>description properties</strong>', true)} ${timelineMouseHints}`
            } else {
                return `${tmlHint('fa-solid fa-plus', '<strong>New</strong> button: new items', true)}
                        ${tmlHint('fa-solid fa-grip-lines-vertical', 'Place the <strong>cursor</strong> on a clip to edit it')} ${timelineMouseHints}`
            }
        }),
        stage: computed(() => {
            if(isSingleClipKeyFrame.value || exploring.value) {
                return `<img src="${leftMouseImg}" class="img-sbar" style="height:15px; position:relative; top:-1px; margin-right:3px; " /> <span style="position:relative; top:-5px;">Mouse left click for <strong>rotation</strong></span>
                        <img src="${wheelMouseImg}" class="img-sbar" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse wheel for <strong>zoom</strong></span>
                        <img src="${rightMouseImg}" class="img-sbar" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse right click for <strong>translation</strong></span>
                        ${exploring.value ? '<i class="fa-solid fa-binoculars" style="font-size:10px; position:relative; top:-5px; margin:0 3px 0 10px;"></i> <span style="position:relative; top:-5px;">Exploring: the camera is <strong>not saved</strong></span>' : ''}`
            } else if (stageInteraction.value === 'pick') {
                // the clip under the cursor: only clicks (timeline/stageInteraction.js, molstar/mouseObserver.js)
                return `<i class="fa-solid fa-ruler" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> <strong>${KEYS.alt} + click</strong> two atoms: <strong>distance</strong>
                        <i class="fa-solid fa-ruler-combined" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>${KEYS.alt} + right click</strong> three: <strong>angle</strong>
                        <i class="fa-solid fa-tags" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>${KEYS.alt} + Shift + click</strong> one: <strong>label</strong>
                        <i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> A single <strong>clip keyframe</strong> to move the camera`
            } else if (isKeyFrameCaption.value) {
                // the description the right panel edits can be dragged (Caption.vue)
                return `<i class="fa-solid fa-up-down-left-right" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> <strong>Drag</strong> the <strong>description</strong> to move it (animated: at the keyframe the cursor is on)
                        <i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Click on a single <strong>clip keyframe</strong> for modifying Stage`
            } else {
                return `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Click on a single <strong>clip keyframe</strong> for modifying Stage
                        <i class="fa-solid fa-binoculars" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Explore</strong> tool to look around without changing the keyframes`
            }
        }),
        tools: computed(() => {
            if(isSingleClipKeyFrame.value) {
                return `<i class="fa-solid fa-up-down-left-right" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> <strong>Drag</strong> handler for <strong>moving Tools</strong> around the Stage
                        <i class="fa-solid fa-solid fa-arrow-down-up-across-line" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Double click</strong> on handler for <strong>collapsing</strong> / <strong>expanding</strong> Tools`
            } else {
                return `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Click on a single <strong>clip keyframe</strong> for enabling <strong>all tools</strong>
                        <i class="fa-solid fa-up-down-left-right" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Drag</strong> handler for <strong>moving Tools</strong> around the Stage
                        <i class="fa-solid fa-solid fa-arrow-down-up-across-line" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> <strong>Double click</strong> on handler for <strong>collapsing</strong> / <strong>expanding</strong> Tools`
            }
        }),
        controls: computed(() => {
            if(isKeyFrame.value || isClipAtCursor.value) {
                return `<i class="fa-solid fa-image" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Create, modify, clone, hide / show and remove <strong>clip representations</strong>
                        <i class="fa-regular fa-object-group" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Select a <strong>set of molecules</strong> from your structure
                        <i class="fa-solid fa-palette" style="font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Modify <strong>visualization</strong> of selected molecules ${isTraj.value ? 'and <strong>trajectory</strong> properties' : ''}`
            } else if (isKeyFrameCaption.value) {
                return `<i class="fa-solid fa-text-height" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Modify <strong>description text and properties</strong>`
            } else {
                return `<i class="fa-solid fa-grip-lines-vertical" style="font-size:10px; position:relative; top:-1px; margin-right:3px;"></i> Place the timeline <strong>cursor</strong> on a <strong>clip</strong> for modifying representation ${isTraj.value ? 'and <strong>trajectory</strong> ' : ''}properties, or click a <strong>description keyframe</strong>`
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

        // modify timeline options. setOptions re-applies the `zoom` OPTION (animation-timeline-js _setOptions), which is
        // the initial zoom, not the current one: the timeline went back to its initial zoom on every theme change. The
        // current zoom goes in with the colours, and the scroll position is put back.
        const options = timeline.object.getOptions();
        const tm = themeColors.timeline
        const scrollLeft = timeline.object.scrollLeft
        options.zoom = timeline.object.getZoom()
        options.fillColor = tm.fillColor[theme]
        options.headerFillColor = tm.headerFillColor[theme]
        options.tickColor = tm.tickColor[theme]
        options.labelsColor = tm.labelsColor[theme]
        options.rowsStyle.fillColor = tm.rowsStyle.fillColor[theme]
        options.timelineStyle.strokeColor = tm.timelineStyle.strokeColor[theme]
        options.timelineStyle.capStyle.fillColor = tm.timelineStyle.capStyle.fillColor[theme]
        timeline.object.setOptions(options)
        timeline.object.scrollLeft = scrollLeft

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