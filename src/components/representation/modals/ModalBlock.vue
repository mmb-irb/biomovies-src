<template>
    <Dialog v-model:visible="dialog.block" 
            :closable="false"
            :closeOnEscape="false" 
            :dismissableMask="false" 
            :modal="true" 
            :baseZIndex="2001"
            :draggable="false"
            :style="{ width: '40vw' }">
        <template #header>
            <i class="fas fa-spinner fa-pulse"></i> <h3>{{ blockUI.header }}</h3>
        </template>

        <p v-html="blockUI.message"></p>

    </Dialog>
</template>

<script>
import useModals from '@/modules/common/useModals'
export default {
    setup() {

        const { dialog, blockUI } = useModals()

        return { dialog, blockUI }
    }
}
</script>

<style>

</style>