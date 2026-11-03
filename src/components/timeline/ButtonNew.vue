<template>
  <SplitButton label="New" icon="fa-solid fa-plus" :model="items" class="p-button-rounded btn-new"></SplitButton>
</template>

<script>
import { computed } from 'vue'
import { exploration } from '@/modules/timeline/exploration'
import structureStorage from '@/modules/structure/structureStorage'
import useRepresentations from '@/modules/representations/useRepresentations'
import useTransitions from '@/modules/representations/useTransitions'
import useCaptions from '@/modules/captions/useCaptions'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { createNewClip, cloneClip } = useRepresentations()
        const { createTransition, createFadeIn, createFadeOut } = useTransitions()
        const { createNewCaption, cloneCaption } = useCaptions()
        const { getAllCaptions } = structureStorage()

        ipcRenderer.on("shortcut", async (type) => {
            // exploration mode (modules/timeline/exploration.js): the timeline is paused
            if(exploration.on) return
            switch(type) {
                case 'new-clip': 
                    createNewClip()
                    break;
                case 'new-clip-before': 
                    createNewClip('before')
                    break;
                case 'new-cloned-clip': 
                    cloneClip()
                    break;
                case 'new-cloned-clip-before': 
                    cloneClip('before')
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
                case 'new-description-before': 
                    createNewCaption('before')
                    break;
                case 'new-cloned-description': 
                    cloneCaption()
                    break;
                case 'new-cloned-description-before': 
                    cloneCaption('before')
                    break;

            }
        })

        // clips and descriptions go after the selected one (or at the end of the timeline when there is no room) or before
        // it (when there is room). With no description yet, a single "Description" (the first one goes at the start of
        // the timeline: after / before what would not mean anything); a cloned description copies the selected one.
        const descriptionItems = computed(() => getAllCaptions().length ? [
            {
                label: `Description After`,
                icon: 'fa-solid fa-message new-menu-icon menu-icon-after',
                command: () => {
                    createNewCaption()
                }
            },
            {
                label: `Description Before`,
                icon: 'fa-solid fa-message new-menu-icon menu-icon-before',
                command: () => {
                    createNewCaption('before')
                }
            },
            {
                label: `Cloned Description After`,
                icon: 'fa-solid fa-comments new-menu-icon menu-icon-after',
                command: () => {
                    cloneCaption()
                }
            },
            {
                label: `Cloned Description Before`,
                icon: 'fa-solid fa-comments new-menu-icon menu-icon-before',
                command: () => {
                    cloneCaption('before')
                }
            }
        ] : [
            {
                label: `Description`,
                icon: 'fa-solid fa-message new-menu-icon',
                command: () => {
                    createNewCaption()
                }
            }
        ])

        const items = computed(() => [
            {
                label: `Clip After`,
                icon: 'fa-solid fa-film new-menu-icon menu-icon-after',
                command: () => {
                    createNewClip()
                }
            },
            {
                label: `Clip Before`,
                icon: 'fa-solid fa-film new-menu-icon menu-icon-before',
                command: () => {
                    createNewClip('before')
                }
            },
            {
                label: `Cloned Clip After`,
                icon: 'fa-solid fa-photo-film new-menu-icon menu-icon-after',
                command: () => {
                    cloneClip()
                }
            },
            {
                label: `Cloned Clip Before`,
                icon: 'fa-solid fa-photo-film new-menu-icon menu-icon-before',
                command: () => {
                    cloneClip('before')
                }
            },
            {
                separator: true
            },
            {
                label: `Transition`,
                icon: 'fa-regular fa-hourglass fa-rotate-90 new-menu-icon',
                command: () => {
                    createTransition()
                }
            },
            {
                label: `Fade In`,
                icon: 'fa-solid fa-signal new-menu-icon',
                command: () => {
                    createFadeIn()
                }
            },
            {
                label: `Fade Out`,
                icon: 'fa-solid fa-signal fa-flip-horizontal new-menu-icon',
                command: () => {
                    createFadeOut()
                }
            },
            ...descriptionItems.value
        ].map(item => ({
            ...item,
            // the menu hides its items (aria-hidden) once one is chosen: the chosen one gives up the focus first, else the
            // browser warns "Blocked aria-hidden on an element because its descendant retained focus"
            command: (event) => {
                document.activeElement?.blur?.()
                return item.command(event)
            }
        })));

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
    /* "+ New" menu: icons in a fixed-width box so that the labels line up; the After / Before clip entries get a small
       caret after / before their film icon (Font Awesome glyphs caret-right / caret-left) */
    .new-menu-icon { width: 1.8em; display: inline-flex !important; align-items: center; justify-content: center; }
    .new-menu-icon.menu-icon-after::after, .new-menu-icon.menu-icon-before::after { font-size: .75em; margin: 0 1px; }
    .new-menu-icon.menu-icon-after::after { content: '\f0da'; }
    .new-menu-icon.menu-icon-before { flex-direction: row-reverse; }
    .new-menu-icon.menu-icon-before::after { content: '\f0d9'; }
    .p-tieredmenu.p-component { font-size: 14px; margin-top:.3rem; }
    .btn-new > .p-button:not(.p-button-icon-only):enabled:hover {
        background: var(--light-text);
        border-color: var(--light-text);
        color: var(--button-grey);
        cursor: default;
    }
</style>