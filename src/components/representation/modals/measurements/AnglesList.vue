<template>
    <p v-if="anglesList.length > 0" class="margin-bottom-30">The list below shows all the angles found in the current clip. You can remove them and modify size and color.
        If <strong>only the lines</strong> are needed (<strong>without label</strong>), please set <strong>0 as Label size</strong>.
        To create a new one, <strong>
        you must press {{ alt_cmd }} key and click on three atoms with the <u>mouse right button</u> keeping the {{ alt_cmd }} key pressed</strong>.
    </p>
    <p v-else class="margin-bottom-30">There are no angles in the current clip. To create a new one, <strong>
        you must press {{ alt_cmd }} key and click on three atoms with the <u>mouse right button</u> keeping the {{ alt_cmd }} key pressed</strong>.
    </p>

    <div v-if="anglesList.length > 0" class="measurements-list">
        <div class="grid margin-bottom-10 bold">
            <div class="col-5 dialog-table-header"> Atom triple </div>
            <div class="col-2 dialog-table-header"> Angle </div>
            <div class="col-2 dialog-table-header"> Label size </div>
            <div class="col-1 dialog-table-header"> Color </div>
            <div class="col-1 dialog-table-header" v-tooltip.top="{ value: 'Fades in and out with its clip in transitions and fades. Unchecked: it appears when its clip starts and goes when it ends.', class: 'tooltip-over-window' }"> Fade </div>
            <div class="col-1 dialog-table-header">  </div>
        </div>
        <div v-for="(item, index) in anglesList" :key="item.id" :class="'grid ' + ((index % 2 === 0) ? 'even-line' : 'odd-line')">
            <div class="col-5" style="font-size:.875rem; padding-top:.6rem; user-select:none;" v-html="item.sele[0] + ' <i class=&quot;fas fa-long-arrow-alt-left&quot;></i> ' + item.sele[1] + ' <i class=&quot;fas fa-long-arrow-alt-right&quot;></i> ' + item.sele[2]">
            </div>
            <div class="col-2" style="font-size:.875rem; padding-top:.6rem; user-select:none;">
                {{ item.angle }}°
            </div>
            <div class="col-2">
                <InputNumber inputId="angle-size" v-model="item.size" @input="changeSize(item.id, $event)" showButtons :step="1" :min="0" :max="10" inputStyle="width:100%" />
            </div>
            <div class="col-1" style="padding-top:.5rem">
                <ColorPicker v-model="item.color" class="custom-panel" @click="clickPicker(item.id)" />
            </div>
            <div class="col-1" style="padding-top:.6rem">
                <Checkbox :modelValue="item.transitions" :binary="true" @update:modelValue="changeTransitions(item.id, $event)" v-tooltip.left="{ value: 'Fades in and out with its clip in transitions and fades. Unchecked: it appears when its clip starts and goes when it ends.', class: 'tooltip-over-window' }" />
            </div>
            <div class="col-1" style="">
                <Button 
                    icon="far fa-trash-alt" 
                    class="button-rounded button-outlined repr-button" 
                    @click="removeMeasurement(item.id)"/>
            </div>
        </div>
    </div>
</template>

<script>
import { ref, onMounted } from 'vue'
import useMeasurementEditor from '@/modules/utils/useMeasurementEditor'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { list: anglesList, changeSize, changeTransitions, colors, clickPicker, removeMeasurement } = useMeasurementEditor({
            key: 'angles',
            pathSegment: 'angle',
            atomProp: 'atomTriple',
            atomCount: 3,
            sizeMin: 0,
            sizeMax: 10,
            historyItemType: 'dist'
        })

        let alt_cmd = ref('')
        onMounted(async () => {
            // check platform
            var platform = await ipcRenderer.invoke('platform')
            var isMac = platform.isMac
            alt_cmd.value = isMac ? '⌥' : 'Alt'
        })

        return {
            anglesList,
            changeSize, changeTransitions,
            colors, clickPicker,
            removeMeasurement,
            alt_cmd
        }
    }

}
</script>

<style>
    .custom-panel .p-colorpicker-overlay-panel {
        transform-origin: right bottom!important;
        top: auto!important;
        left:auto!important;
        bottom: 32px!important;
        right: 0px!important;
    }
    #angle-size.p-inputtext.p-component.p-inputnumber-input { pointer-events: none; }
</style>