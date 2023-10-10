<template>
    <Dialog v-model:visible="dialog.labels" 
            :closable="true"
            :closeOnEscape="true" 
            :dismissableMask="true" 
            :modal="true" 
            :baseZIndex="2001"
            :style="{ width: '60vw', opacity:'0.98' }"
            id="dialog-labels">
        <template #header>
            <i class="fa-solid fa-tags"></i> <h3>{{ header }}</h3>
        </template>

        <LabelsList />

        <!--<template #footer>
            <Button :label="labelClose" icon="pi pi-times" class="p-button-outlined" @click="closeThisModal" />
        </template>-->
    </Dialog>
</template>

<script>
import { reactive, toRefs } from 'vue'
import useModals from '@/modules/common/useModals'
import LabelsList from '@/components/representation/modals/labels/LabelsList'
export default {
    components: { LabelsList },
    setup() {

        const { dialog, closeModal } = useModals()

        /* MODAL */

        const page = reactive({
            header:'Labels',
            labelClose: 'Close'
        })

        const closeThisModal = () => {
            closeModal('labels')
        }

        return { 
            ...toRefs(page), dialog, closeThisModal
        }
    }
}
</script>

<style>
    .p-dialog .p-inputtext { font-size: .75rem; padding: .2rem; background: var(--input-background); border-color: var(--common-grey); color: var(--input-color);}
    .p-dialog .p-inputnumber { height: 1.5rem; }
    .measurements-list .p-inputnumber.p-component { height:1.5rem; }
    .measurements-list .p-inputnumber-button-group .p-button.p-button-icon-only { width: 1.6rem; }
    .measurements-list .even-line { background: var(--table-even); margin-bottom:.5rem!important; }
    .measurements-list .odd-line { background: var(--table-odd); margin-bottom:.5rem!important; }
    .measurements-list .repr-button {
        color:var(--light-text)!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        background:transparent;
        border-color:#6a6a6a!important;
    }
    .measurements-list .repr-button:hover { background: #c75959!important; border-color:#c75959!important; color:var(--light-text)!important; }
    .measurements-list .p-colorpicker-preview { width:1.3rem; height: 1.3rem; }
</style>