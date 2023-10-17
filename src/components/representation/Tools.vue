<template>
    <div id="tools" >
        <div>
        <Center />
        <Background />
        <Measurements />
        <Label />
        <Camera />
        <CenterAtom />
        <Tooltips />
        <Rotations />
        <Letterboxing />
        <!--<Picture />-->
        <!--<PictureNGL />-->
        <!--<Notification />
        <Notification2 />-->
        </div>
    </div>
</template>

<script>
import Center from '@/components/representation/tools/Center'
import Background from '@/components/representation/tools/Background'
import Measurements from '@/components/representation/tools/Measurements'
import Label from '@/components/representation/tools/Label'
import Camera from '@/components/representation/tools/Camera'
import CenterAtom from '@/components/representation/tools/CenterAtom'
import Tooltips from '@/components/representation/tools/Tooltips'
import Rotations from '@/components/representation/tools/Rotations'
import Letterboxing from '@/components/representation/tools/Letterboxing'
import Picture from '@/components/representation/tools/Picture'
/*import PictureNGL from '@/components/representation/tools/PictureNGL'
import Notification from '@/components/representation/tools/Notification'
import Notification2 from '@/components/representation/tools/Notification2'*/
export default {
    components: { 
        Center, 
        Background, 
        Measurements, 
        Label, 
        Camera, 
        CenterAtom,
        Tooltips, 
        Rotations,
        Letterboxing,
        Picture, 
        /*PictureNGL, 
        Notification, 
        Notification2 */
    },
    setup() {

        const ipcRenderer = window.ipcRenderer

        ipcRenderer.on("full-screen", async (state) => {
            if(state) document.querySelector("#tools").style.display = 'none';
            else document.querySelector("#tools").style.display = 'block';
        });

        console.log("TOOOOLS???")
    }
}
</script>

<style>
    #tools.leftTranslate { -webkit-transition: .2s; -moz-transition: .2s; -ms-transition: .2s; -o-transition: .2s; transition: .2s; left: -50px!important; }
    #tools.rightTranslate { -webkit-transition: .2s; -moz-transition: .2s; -ms-transition: .2s; -o-transition: .2s; transition: .2s; left: .5%!important; }
    #tools { position: absolute; left: .5%; top: .5%;  width:40px; z-index:20; }
    #tools .p-button.p-button-icon-only { width:auto; width:2.2rem; height:2rem; margin-top:.2rem; border-color: #787878; }
    #tools .p-button.p-disabled { background:#d9d9d9; border-color:#ababab; color:#ababab; }
    @media (max-width: 600px) {
        #tools { left: 0; bottom: 2%; top:auto; width:100%; }
        #tools div { text-align: center; }
        #tools .p-button.p-button-icon-only { margin-right:.2rem; }
    }
</style>