<template>
    <p v-if="labelsList.length > 0" class="margin-bottom-30">The list below shows all the labels found in the current clip. You can remove them and modify text, size and 
        background color. 
        To create a new one, <strong>
        you must press {{ alt_cmd }} key and click on an atom</strong>, the label will be positioned near this atom.
    </p>
    <p v-else class="margin-bottom-30">There are no labels in the current clip. To create a new one, <strong>
        you must press {{ alt_cmd }} key and click on an atom</strong>, the label will be positioned near this atom.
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
            <div class="col-2" style="font-size:.875rem; padding-top:.6rem; user-select:none; ">
                {{ item.selection }}
            </div>
            <div class="col-4">
                <div class="p-inputgroup">
                    <InputText type="text" v-model="item.props.text" placeholder="Label text" />
                </div>
            </div>
            <div class="col-2">
                <InputNumber inputId="label-size" v-model="item.props.size" @input="changeSize(item.name, $event)" showButtons :step="1" :min="10" :max="40" inputStyle="width:100%" />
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
import useLabels from '@/modules/structure/useLabels'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { getStage } = useStage()
        const { getLabels, updateLabels, updateLabelProperty, deleteLabel } = useLabels()
        const { currentRepresentationName } = useRepresentations()
        const { setSaved } = structureSettings()
        const { removeStorageLabel, updateStorageLabel, checkTransAndDelLbl, checkTransAndModifyLbl } = structureStorage()
        const { pushToHistory } = structureHistory()
        
        const stage = getStage()
        const currReprName = computed(() => currentRepresentationName.value)
        let labels = getLabels()
        const labelsList = computed(() => getLabels().filter(item => item.repr === currReprName.value))
        let timeOutLb

        let alt_cmd = ref('')
        onMounted(async () => {
            // check platform
            var platform = await ipcRenderer.invoke('platform')
            var isMac = platform.isMac
            alt_cmd.value = isMac ? '⌥' : 'Alt'
        })

        /* LABEL TEXT */

        watch(labelsList.value, (newValues, prevValues) => {
            newValues.forEach(item => {
                changeText(item.name, item.props.text)
            });

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)

        })
        
        const changeText = (id, txt) => {
            // update labels
            labels.filter(item => item.name === id)[0].props.text = txt
            updateLabelProperty(stage, labels.filter(item => item.name === id)[0])
            updateLabels(labels)
            updateStorageLabel(currReprName.value, id, 'text', txt)

            // check if associated transition
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'text', txt)
            if(trans.in) {
                labels.filter(item => item.name === trans.in)[0].props.text = txt
                updateLabelProperty(stage, labels.filter(item => item.name === trans.in)[0])
                updateLabels(labels)
            }
            if(trans.out) {
                labels.filter(item => item.name === trans.out)[0].props.text = txt
                updateLabelProperty(stage, labels.filter(item => item.name === trans.out)[0])
                updateLabels(labels)
            }
        }

        /* LABEL SIZE */

        const changeSize = (id, e) => {
            //check min / max
            let val = e.value
            /*if(val < 10) val = 10
            if(val > 40) val = 40*/
            // update labels
            labels.filter(item => item.name === id)[0].props.size = val
            updateLabelProperty(stage, labels.filter(item => item.name === id)[0])
            updateLabels(labels)
            updateStorageLabel(currReprName.value, id, 'size', val)

            // check if associated transition
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'size', val)
            if(trans.in) {
                labels.filter(item => item.name === trans.in)[0].props.size = val
                updateLabelProperty(stage, labels.filter(item => item.name === trans.in)[0])
                updateLabels(labels)
            }
            if(trans.out) {
                labels.filter(item => item.name === trans.out)[0].props.size = val
                updateLabelProperty(stage, labels.filter(item => item.name === trans.out)[0])
                updateLabels(labels)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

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
            const id = currentIndex
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            // update labels
            labels.filter(item => item.name === id)[0].props.color = nc
            updateLabelProperty(stage, labels.filter(item => item.name === id)[0])
            updateLabels(labels)
            updateStorageLabel(currReprName.value, id, 'color', nc)

            // check if associated transition
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'color', nc)
            if(trans.in) {
                labels.filter(item => item.name === trans.in)[0].props.color = nc
                updateLabelProperty(stage, labels.filter(item => item.name === trans.in)[0])
                updateLabels(labels)
            }
            if(trans.out) {
                labels.filter(item => item.name === trans.out)[0].props.color = nc
                updateLabelProperty(stage, labels.filter(item => item.name === trans.out)[0])
                updateLabels(labels)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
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
            const id = currentIndex
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            // update labels
            labels.filter(item => item.name === id)[0].props.background = nc
            updateLabelProperty(stage, labels.filter(item => item.name === id)[0])
            updateLabels(labels)
            updateStorageLabel(currReprName.value, id, 'background', nc)

            // check if associated transition
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'background', nc)
            if(trans.in) {
                labels.filter(item => item.name === trans.in)[0].props.background = nc
                updateLabelProperty(stage, labels.filter(item => item.name === trans.in)[0])
                updateLabels(labels)
            }
            if(trans.out) {
                labels.filter(item => item.name === trans.out)[0].props.background = nc
                updateLabelProperty(stage, labels.filter(item => item.name === trans.out)[0])
                updateLabels(labels)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

        const clickPicker = (id) => {
            currentIndex = id
        }

        /* REMOVE */

        const removeLabel = (id) => {
            labels = labels.filter(item => item.name !== id)
            currentIndex = null

            deleteLabel(stage, id)

            updateLabels(labels)

            //var lb = trans.in.match(globals.timeline.mt_regex)[3]

            removeStorageLabel(currReprName.value, id)

            //console.log(id)

            const trans = checkTransAndDelLbl(currReprName.value, id)
            if(trans.in) {
                //var id_in = trans.in.match(globals.timeline.mt_regex)[3]
                //console.log(trans.in)
                deleteLabel(stage, trans.in)
                labels = labels.filter(item => item.name !== trans.in)
                updateLabels(labels)
            }
            if(trans.out) {
                //var id_out = trans.out.match(globals.timeline.mt_regex)[3]
                //console.log(trans.out)
                deleteLabel(stage, trans.out)
                labels = labels.filter(item => item.name !== trans.out)
                updateLabels(labels)
            }

        }

        /* WATCHERS COLORS */

        watch(bgcolors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeBackground(newValues.filter(item => item.id === currentIndex)[0].bgcolor)
        })

        watch(colors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeColor(newValues.filter(item => item.id === currentIndex)[0].color)
        })

        /* TRANSPARENCY */

        const changeTransparency = (id, value) => {
            // update labels
            labels.filter(item => item.name === id)[0].props.opaque = value
            updateLabelProperty(stage, labels.filter(item => item.name === id)[0])
            updateLabels(labels)
            updateStorageLabel(currReprName.value, id, 'opaque', value)

            // check if associated transition
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'opaque', value)
            if(trans.in) {
                labels.filter(item => item.name === trans.in)[0].props.opaque = value
                updateLabelProperty(stage, labels.filter(item => item.name === trans.in)[0])
                updateLabels(labels)
            }
            if(trans.out) {
                labels.filter(item => item.name === trans.out)[0].props.opaque = value
                updateLabelProperty(stage, labels.filter(item => item.name === trans.out)[0])
                updateLabels(labels)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }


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