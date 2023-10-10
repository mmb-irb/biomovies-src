<template>
  <SplitButton label="New" icon="fa-solid fa-plus" :model="items" class="p-button-rounded btn-new"></SplitButton>
</template>

<script>
import { ref } from 'vue'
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

        const items = ref([
            {
                label: `Clip`,
                icon: 'fa-solid fa-film',
                command: () => {
                    createNewClip()
                }
            },
            {
                label: `Cloned Clip`,
                icon: 'fa-solid fa-photo-film',
                command: () => {
                    cloneClip()
                }
            },
            {
                label: `Transition`,
                icon: 'fa-regular fa-hourglass fa-rotate-90',
                command: () => {
                    createTransition()
                }
            },
            {
                label: `Fade In`,
                icon: 'fa-solid fa-signal',
                command: () => {
                    createFadeIn()
                }
            },
            {
                label: `Fade Out`,
                icon: 'fa-solid fa-signal fa-flip-horizontal',
                command: () => {
                    createFadeOut()
                }
            },
            {
                label: `Description`,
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
        background: var(--light-text); 
        border: 1px solid var(--light-text); 
        color: var(--button-grey);
        padding:.5rem .2rem .5rem .5rem; 
        font-size: 14px;
        height: 1.5rem;
        font-weight: 600;
    }
    .btn-new .p-button.p-button-icon-only { width:1.5rem; }
    .btn-new .p-button.p-button-icon-only .pi { font-size:12px; }
    /* trick for sibling rollover */
    .btn-new { height: 0; }
    .btn-new:hover .p-button { background: var(--button-light-grey);  border-color: var(--button-light-grey); color:var(--light-text); }
    .btn-new .p-button:hover,  .btn-new .p-button:hover ~ .p-button { color: var(--button-grey); background: var(--light-text); border-color: var(--light-text); }

    /*.p-tieredmenu { width:220px!important; }*/
    .p-tieredmenu.p-component { font-size: 14px; margin-top:.3rem; }
    .btn-new > .p-button:not(.p-button-icon-only):enabled:hover {
        background: var(--light-text);
        border-color: var(--light-text);
        color: var(--button-grey);
        cursor: default;
    }
</style>