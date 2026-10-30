<template>
    <p v-if="labelsList.length > 0" class="margin-bottom-30">The list below shows all the labels found in the current clip. You can remove them and modify text, size and 
        background color. 
            To create a new one, <strong>
            you must press {{ alt_cmd }} and &#8679; keys and click on an atom with the <u>mouse left button</u></strong>, the label will be positioned near this atom.
    </p>
    <p v-else class="margin-bottom-30">There are no labels in the current clip. To create a new one, <strong>
            you must press {{ alt_cmd }} and &#8679; keys and click on an atom with the <u>mouse left button</u></strong>, the label will be positioned near this atom.
    </p>

    <div v-if="labelsList.length > 0" class="measurements-list">
        <div class="grid margin-bottom-10 bold">
            <div class="col-2 dialog-table-header"> Atom position </div>
            <div class="col-4 dialog-table-header"> Text </div>
            <div class="col-2 dialog-table-header"> Label size </div>
            <div class="col-1 dialog-table-header"> Color </div>
            <div class="col-2 dialog-table-header"> Background </div>
            <div class="col-1 dialog-table-header">  </div>
        </div>
        <div v-for="(item, index) in labelsList" :key="item.name" :class="'grid ' + ((index % 2 === 0) ? 'even-line' : 'odd-line')">
            <div class="col-2" style="font-size:.875rem; padding-top:.6rem; user-select:none; " v-html="item.selection">
            </div>
            <div class="col-4">
                <div class="p-inputgroup">
                    <InputText type="text" v-model="item.props.text" placeholder="Label text" @input="changeText(item.name, item.props.text)" />
                </div>
            </div>
            <div class="col-2">
                <InputNumber inputId="label-size" v-model="item.props.size" @input="changeSize(item.name, $event)" showButtons :step="1" :min="10" :max="200" inputStyle="width:100%" />
            </div>
            <div class="col-1 *bg-color" style="">
                <ColorPicker v-model="item.props.color" class="custom-panel" @click="clickPicker(item.name)" />
            </div>
            <div class="col-2 bg-color" style="">
                <ColorPicker v-model="item.props.background" class="custom-panel" @click="clickPicker(item.name)" />
                <InputSwitch v-model="item.props.opaque" @change="changeTransparency(item.name, item.props.opaque)" />
            </div>
            <div class="col-1" style="">
                <Button 
                    icon="far fa-trash-alt" 
                    class="button-rounded button-outlined repr-button" 
                    @click="removeLabel(item.name)"/>
            </div>
        </div>
    </div>
</template>

<script>
import { computed, watch, ref, onMounted } from 'vue'
import globals from '@/globals'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
// The changes themselves are molstar/labelsAndMeasurements.js's (shared with the Alt-clicks and the editor's commands),
// loaded lazily, not statically imported: this component is always mounted (ModalLabels.vue), and every molstar/*
// module transitively pulls in the real `molstar` package.
let coresPromise = null
const getCores = () => coresPromise || (coresPromise = import('@/modules/molstar/labelsAndMeasurements'))

export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { currentRepresentationName } = useRepresentations()
        const { setSaved } = structureSettings()
        const { getLabels } = structureStorage()
        const { pushToHistory } = structureHistory()

        const currReprName = computed(() => currentRepresentationName.value)
        const labelsList = computed(() => getLabels().filter(item => item.repr === currReprName.value))
        let timeOutLb

        // a property of a label changed, in its copies in the clip's transitions too (labelsAndMeasurements.js
        // changeLabel); one undo step once the edits stop for a moment
        const changeLabelProp = (id, prop, value) => {
            const clip = currReprName.value
            getCores().then(c => c.changeLabel(clip, id, { [prop]: value }))
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

        let alt_cmd = ref('')
        onMounted(async () => {
            // check platform
            var platform = await ipcRenderer.invoke('platform')
            var isMac = platform.isMac
            alt_cmd.value = isMac ? '⌥' : 'Alt'
        })

        /* LABEL TEXT */

        const changeText = (id, txt) => changeLabelProp(id, 'text', txt)

        /* LABEL SIZE */

        const changeSize = (id, e) => changeLabelProp(id, 'size', e.value)

        /* COLOR */

        const colors = computed({
            get: () => {
                const c = []
                for(const d of labelsList.value) {
                    c.push({ id: d.name, color: d.props.color})
                }
                return c
            },
            set: val => console.log(val)
        })

        const changeColor = (color) => {
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            changeLabelProp(currentIndex, 'color', nc)
        }

        /* BACKGROUND */

        let currentIndex = null

        const bgcolors = computed({
            get: () => {
                const c = []
                for(const d of labelsList.value) {
                    c.push({ id: d.name, bgcolor: d.props.background})
                }
                return c
            },
            set: val => console.log(val)
        })

        const changeBackground = (color) => {
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            changeLabelProp(currentIndex, 'background', nc)
        }

        const clickPicker = (id) => {
            currentIndex = id
        }

        /* REMOVE */

        const removeLabel = (id) => {
            currentIndex = null
            const clip = currReprName.value
            // one step (as a distance's removal; it used to do neither), an edit still waiting for its own goes in it
            clearTimeout(timeOutLb)
            getCores().then(c => {
                // the storage changes at once (removeLabelFromClip, before it waits for Mol*): the step has it
                c.removeLabelFromClip(clip, id)
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'remove' })
            })
        }

        /* WATCHERS COLORS */

        watch(bgcolors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeBackground(newValues.filter(item => item.id === currentIndex)[0].bgcolor)
        })

        watch(colors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeColor(newValues.filter(item => item.id === currentIndex)[0].color)
        })

        /* TRANSPARENCY */

        const changeTransparency = (id, value) => changeLabelProp(id, 'opaque', value)


        return { 
            alt_cmd,
            labelsList, 
            changeText,
            changeSize,
            clickPicker,
            removeLabel,
            changeTransparency
        }
    }

}
</script>

<style>
    /* switch TODO */
    .bg-color { padding: 0.26rem!important; }
    .bg-color .p-inputswitch.p-component { position:relative; top:.35rem; left:1rem; }
    /*.bg-color .p-inputswitch .p-inputswitch-slider:before { background:#ced4da; border: 3px solid #fff;width:1rem; height:1rem; margin-top:-.7rem; }
    .bg-color .p-inputswitch.p-inputswitch-checked .p-inputswitch-slider { background:#ffffff!important;}
    .bg-color .p-inputswitch.p-inputswitch-checked .p-inputswitch-slider:before { background:#6b9080; border-color:#6b9080; }*/

    .dialog-table-header { font-size: .875rem; user-select: none; color:var(--dialog-text); }

    #label-size.p-inputtext.p-component.p-inputnumber-input { pointer-events: none; }
</style>