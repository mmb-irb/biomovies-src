<template>
    <div id="tools">
        <!-- KEEP IN SYNC: the start screen draws a still copy of this tools strip (src/components/common/EditorBackdrop.vue). When adding, removing or reordering a tool, or changing its icon, size or colours, update it there as well. -->
        <div>
        <Handler />
        <div id="tools-buttons">
            <Explore />
            <Center />
            <Background />
            <Measurements />
            <Label />
            <Camera />
            <CenterAtom />
            <Tooltips />
            <Rotations />
            <Letterboxing />
            <AmbientOcclusion />
            <Sequence />
        </div>
        </div>
    </div>
</template>

<script>
import { onMounted } from 'vue'
import Handler from '@/components/representation/tools/Handler'
import Explore from '@/components/representation/tools/Explore'
import Center from '@/components/representation/tools/Center'
import Background from '@/components/representation/tools/Background'
import Measurements from '@/components/representation/tools/Measurements'
import Label from '@/components/representation/tools/Label'
import Camera from '@/components/representation/tools/Camera'
import CenterAtom from '@/components/representation/tools/CenterAtom'
import Tooltips from '@/components/representation/tools/Tooltips'
import Rotations from '@/components/representation/tools/Rotations'
import Letterboxing from '@/components/representation/tools/Letterboxing'
import AmbientOcclusion from '@/components/representation/tools/AmbientOcclusion'
import Sequence from '@/components/representation/tools/Sequence'
export default {
    components: {
        Handler,
        Explore,
        Center,
        Background,
        Measurements,
        Label,
        Camera,
        CenterAtom,
        Tooltips,
        Rotations,
        Letterboxing,
        AmbientOcclusion,
        Sequence,
    },
    setup() {

        onMounted(() => {

            // Make the TOOLS element draggable:
            dragElement(document.querySelector("#tools"));

            function dragElement(elmnt) {
                var pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
                if (document.querySelector("#handler")) {
                    // if present, the header is where you move the DIV from:
                    document.querySelector("#handler").onmousedown = dragMouseDown;
                } else {
                    // otherwise, move the DIV from anywhere inside the DIV:
                    elmnt.onmousedown = dragMouseDown;
                }

                function dragMouseDown(e) {
                    e = e || window.event;
                    e.preventDefault();

                    /*let stgh = document.querySelector("#stage").clientHeight
                    let tpos = document.querySelector("#tools").offsetTop
                    let th = document.querySelector("#tools").clientHeight
                    if((stgh - th) < tpos) document.querySelector("#tools").style.top = `${stgh - th}px`*/


                    // get the mouse cursor position at startup:
                    pos3 = e.clientX;
                    pos4 = e.clientY;
                    document.onmouseup = closeDragElement;
                    // call a function whenever the cursor moves:
                    document.onmousemove = elementDrag;
                }

                function elementDrag(e) {
                    e = e || window.event;
                    e.preventDefault();
                    // calculate the new cursor position:
                    pos1 = pos3 - e.clientX;
                    pos2 = pos4 - e.clientY;
                    pos3 = e.clientX;
                    pos4 = e.clientY;

                    // get stage size
                    let stgw = document.querySelector("#stage").clientWidth
                    let stgh = document.querySelector("#stage").clientHeight

                    // get new calculated positions
                    let new_top_pos = elmnt.offsetTop - pos2
                    let new_left_pos = elmnt.offsetLeft - pos1

                    // set the element's new position controlling boundaries
                    if(new_top_pos > 0 && (new_top_pos + elmnt.clientHeight) < stgh)
                        elmnt.style.top = new_top_pos + "px";
                    if(new_left_pos > 0 && (new_left_pos + elmnt.clientWidth) < stgw)
                        elmnt.style.left = new_left_pos + "px";

                }

                function closeDragElement() {
                    // stop moving when mouse button is released:
                    document.onmouseup = null;
                    document.onmousemove = null;
                }
            }

        })

        //console.log("TOOOOLS???")
    }
}
</script>

<style>
    /* top: 18 px, near the stage's top (the "Preparing..." note is at the top right: MolstarViewport.vue
       .stage-preparing); EditorBackdrop.vue .ss-tools copies it */
    #tools.leftTranslate { -webkit-transition: .2s; -moz-transition: .2s; -ms-transition: .2s; -o-transition: .2s; transition: .2s; left: -50px!important; }
    #tools.rightTranslate { -webkit-transition: .2s; -moz-transition: .2s; -ms-transition: .2s; -o-transition: .2s; transition: .2s; left: .5%!important; }
    #tools { position: absolute; left: .5%; top: 18px;  width:45px; z-index:20; background: var(--tools-background); border: solid 1px #d1d1d1df; padding: .25rem 0rem .25rem 0; border-radius: 5px; }
    #tools .p-button.p-button-icon-only { width:auto; width:2.2rem; height:2rem; margin-top:.2rem; }
    #tools .p-button.p-disabled { background:#d9d9d9; border-color:transparent; color:#ababab; }
    @media (max-width: 600px) {
        #tools { left: 0; bottom: 2%; top:auto; width:100%; }
        #tools div { text-align: center; }
        #tools .p-button.p-button-icon-only { margin-right:.2rem; }
    }
</style>