//import { reactive, ref, computed } from 'vue'
//import globals from '@/globals'

export default function useStatusBar() {

    // TODO, IN STAGE: if no keyframe selected, show
    // Click first a single keyframe for modifying stage 
    // if selected, show the others!!!

    const messages = {
        timeline: `<i class="fa-solid fa-plus" style="position:relative; margin-right:3px;"></i> To create new item, click on the <strong>New</strong> button
        <i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Click a single keyframe for modifying representations 
        <i class="fa-solid fa-film" style="position:relative; margin:0 3px 0 10px; "></i> To select a clip: Ctrl + click on the clip`,
        stage: `<i class="fa-solid fa-square fa-rotate-by" style="--fa-rotate-angle: 45deg; font-size:10px; position:relative; top:-1px; margin:0 3px 0 10px;"></i> Click a single keyframe for modifying stage 
        <img src="${require("@/assets/statusbar/left-mouse.png")}" style="height:15px; position:relative; top:-1px; margin-right:3px;" /> <span style="position:relative; top:-5px;">Mouse left click for rotation</span>
        <img src="${require("@/assets/statusbar/wheel-mouse.png")}" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse wheel for zoom</span>
        <img src="${require("@/assets/statusbar/right-mouse.png")}" style="height:15px; position:relative; top:-1px; margin:0 3px 0 10px;" /> <span style="position:relative; top:-5px;">Mouse right click for translation</span>`,
        controls: "Message for controls (TODO AND ADD TO MENU NEW REPRESENTATION, HIDE/SHOW ALL & COLLAPSE/EXPAND ALL!!)"
    }

    const setMessage = (area) => {
        if(document.querySelector("#status-bar #sb-tips"))
            document.querySelector("#status-bar #sb-tips").innerHTML = messages[area]
    }

    return {
        setMessage
    }

}