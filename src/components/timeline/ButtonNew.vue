<template>
  <SplitButton label="New" icon="fa-solid fa-plus" :model="items" class="p-button-rounded btn-new"></SplitButton>
</template>

<script>
import { ref, onMounted } from 'vue'
import useRepresentations from '@/modules/representations/useRepresentations'
import useTransitions from '@/modules/representations/useTransitions'
import useCaptions from '@/modules/captions/useCaptions'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { createNewClip, cloneClip } = useRepresentations()
        const { createTransition, createFadeIn, createFadeOut } = useTransitions()
        const { createNewCaption } = useCaptions()

        ipcRenderer.on("shortcut", async (type) => {

            switch(type) {
                case 'new-clip': 
                    createNewClip()
                    break;
                case 'new-cloned-clip': 
                    cloneClip()
                    break;
                case 'new-transition': 
                    createTransition()
                    break;
                case 'new-fade-in': 
                    createFadeIn()
                    break;
                case 'new-fade-out': 
                    createFadeOut()
                    break;
                case 'new-description': 
                    createNewCaption()
                    break;

            }

        })

        // check platform
        var isMac = ipcRenderer.invoke('platform')
        const alt_cmd = ref(isMac ? '⌥' : 'Alt')
        const ctrl_cmd = ref(isMac ? '⌘' : 'Ctrl')

        const items = ref([
            {
                label: `Clip (${ctrl_cmd.value}+⇧+C)`,
                icon: 'fa-solid fa-film',
                command: () => {
                    createNewClip()
                }
            },
            {
                label: `Cloned Clip (${alt_cmd.value}+⇧+C)`,
                icon: 'fa-solid fa-photo-film',
                command: () => {
                    cloneClip()
                }
            },
            {
                label: `Transition (${alt_cmd.value}+⇧+T)`,
                icon: 'fa-regular fa-hourglass fa-rotate-90',
                command: () => {
                    createTransition()
                }
            },
            {
                label: `Fade In (${alt_cmd.value}+⇧+I)`,
                icon: 'fa-solid fa-signal',
                command: () => {
                    createFadeIn()
                }
            },
            {
                label: `Fade Out (${alt_cmd.value}+⇧+O)`,
                icon: 'fa-solid fa-signal fa-flip-horizontal',
                command: () => {
                    createFadeOut()
                }
            },
            {
                label: `Description (${ctrl_cmd.value}+⇧+D)`,
                icon: 'fa-solid fa-message',
                command: () => {
                    createNewCaption()
                }
            }
        ]);

        return  { items }
    }

}
</script>

<style>
    .btn-new .p-button { 
        margin-top:.4rem;
        background: #fff; 
        border: 1px solid #fff; 
        color:#6b9080;
        padding:.5rem .2rem .5rem .5rem; 
        font-size: 14px;
        height: 1.5rem;
        font-weight: 600;
    }
    .btn-new .p-button.p-button-icon-only { width:1.5rem; }
    .btn-new .p-button.p-button-icon-only .pi { font-size:12px; }
    /* trick for sibling rollover */
    .btn-new { height: 0; }
    .btn-new:hover .p-button { background: #a4c3b2;  border-color: #a4c3b2; color:#fff; }
    .btn-new .p-button:hover,  .btn-new .p-button:hover ~ .p-button { color:#6b9080; background: #fff; border-color: #fff; }

    .p-tieredmenu { width:220px!important; }
    .p-tieredmenu.p-component { font-size: 14px; margin-top:.3rem; }
    .btn-new > .p-button:not(.p-button-icon-only):enabled:hover {
        background: #fff;
        border-color: #fff;
        color:#6b9080;
        cursor: default;
    }
</style>