<template>
    <Dialog v-model:visible="dialog.labels" 
            :closable="true"
            :closeOnEscape="true" 
            :dismissableMask="true" 
            :modal="true" 
            :baseZIndex="2001"
            :style="{ width: '60vw', opacity:'0.95' }"
            id="dialog-labels">
        <template #header>
            <i class="fa-solid fa-tags"></i> <h3>{{ header }}</h3>
        </template>

        <LabelsList />

        <template #footer>
            <Button :label="labelClose" icon="pi pi-times" class="p-button-outlined" @click="closeThisModal" />
        </template>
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
    .measurements-list .even-line { background: #f1f1f1; margin-bottom:.5rem!important; }
    .measurements-list .odd-line { background: #d6e1dc; margin-bottom:.5rem!important; }
    .measurements-list .repr-button {
        color:#546974!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        background:transparent;
        border-color:#546974!important;
    }
    .measurements-list .repr-button:hover { background: #c75959!important; border-color:#c75959!important; color:#ffffff!important;}
</style>