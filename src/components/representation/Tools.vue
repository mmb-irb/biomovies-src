<template>
    <div id="tools" >
        <div>
        <Center />
        <Background />
        <Measurements />
        <Label />
        <Subtitles />
        <!-- TO REMOVE???? NO STAGE SELECTION
        <NavigationMode />
        -->
        <Camera />
        <Tooltips />
        <Picture />
        <Notification />
        <Notification2 />
        </div>
    </div>
</template>

<script>
import useStage from '@/modules/ngl/useStage'
import Center from '@/components/representation/tools/Center'
import Background from '@/components/representation/tools/Background'
import Measurements from '@/components/representation/tools/Measurements'
import Label from '@/components/representation/tools/Label'
import Subtitles from '@/components/representation/tools/Subtitles'
import NavigationMode from '@/components/representation/tools/NavigationMode'
import Camera from '@/components/representation/tools/Camera'
import Tooltips from '@/components/representation/tools/Tooltips'
import Picture from '@/components/representation/tools/Picture'
import Notification from '@/components/representation/tools/Notification'
import Notification2 from '@/components/representation/tools/Notification2'
export default {
    components: { Center, Background, Measurements, Label, Subtitles, NavigationMode, Camera, Tooltips, Picture, Notification, Notification2 },
    setup() {

        const { ipcRenderer } = window.require("electron");

        const { getStage } = useStage()

        const stage = getStage()

        ipcRenderer.on("full-screen", async (event, state) => {
            if(state) document.querySelector("#tools").style.display = 'none';
            else document.querySelector("#tools").style.display = 'block';
        });

        return { stage }
    }
}
</script>

<style>
    #tools { position: absolute; left: 1%; top: 1%;  width:40px; z-index:20; }
    #tools .p-button.p-button-icon-only { width:auto; width:2.2rem; height:2rem; margin-top:.2rem; }
    @media (max-width: 600px) {
        #tools { left: 0; bottom: 2%; top:auto; width:100%; }
        #tools div { text-align: center; }
        #tools .p-button.p-button-icon-only { margin-right:.2rem; }
    }
</style>