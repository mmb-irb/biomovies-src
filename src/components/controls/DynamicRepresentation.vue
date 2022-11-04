<template>
<div class="grid block-repr mt-2">
    <div class="col-6">
        <div class="p-inputgroup">
            <InputText type="text" v-model="settings.name" placeholder="Representation name" class="text-selection p-inputtext-sm" />
            <Button icon="fa-solid fa-check" class="p-button-sm switch-sel" @click="changeName"/>
        </div>
    </div>
    <div class="col-6 repr-menu">
        <Button :icon="visible ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash'" class="p-button-rounded p-button-outlined repr-button" @click="toggleVisibility" />
        <Button icon="fa-solid fa-clone" class="p-button-rounded p-button-outlined repr-button" :disabled="!visible" />
        <Button icon="fa-solid fa-trash-can" class="p-button-rounded p-button-outlined repr-button danger" @click="removeRepresentation" :disabled="!canRemove" />
        <Button :icon="show ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" class="p-button-rounded p-button-outlined collapse-button" @click="show = !show" :disabled="!visible" />
    </div>
    <div class="grid mt-1" v-if="show">
        <div class="col-12">
            <label class="label-repr">Selection</label>
            <Dropdown 
            v-if="!customSelection"
            v-model="modelSelection" 
            :options="listSelection" 
            optionLabel="name"
            @change="selectSelection"
            inputClass="p-inputtext-sm"
            />
            <div v-else class="cust-sel">
                <div class="p-inputgroup">
                    <Button icon="fa-regular fa-rectangle-list" class="switch-sel p-button-secondary" @click="switchSelection" />
                    <InputText type="text" v-model="selection" placeholder="Custom selection" class="text-selection p-inputtext-sm" />
                    <Button icon="fa-solid fa-check" class="p-button-sm" @click="setCustomSelection"/>
                </div>
            </div>
        </div>
        <div class="col-6">
            <label class="label-repr">Style</label>
            <Dropdown 
            v-model="modelStyle" 
            :options="listStyle" 
            optionLabel="name"
            @change="selectStyle"
            inputClass="p-inputtext-sm"
            />
        </div>
        <div class="col-6">
            <label class="label-repr">Color</label>

            <div style="display:flex;">
            <Dropdown 
            v-model="modelColor" 
            :options="listColor" 
            optionLabel="name"
            @change="selectColor"
            inputClass="p-inputtext-sm"
            />
            <div class="p-col-fixed" v-if="colorUniform" style="margin-left:.3rem;">
                <ColorPicker v-model="color"  />
            </div>
            </div>
        </div>
        <div class="col-6"><label class="label-repr">Opacity</label></div>
        <div class="col-6 slider-value">{{ opacity }}</div>
        <div class="col-12">
            <Slider v-model="opacity" class="opacity-slider" :min="0" :max="100" :step="1" />
        </div>
    </div>
</div>
</template>

<script>
import { ref, computed, watch } from 'vue'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
export default {
    props: ["item", "parentName"],
    setup(props) {

        const { 
            representations, 
            removeRepresentationFromList, 
            updateRepresentationList, 
            updateRepresentationListProp
        } = structureSettings()

        // settings of this representation 
        let settings = computed(() => props.item)
        let canRemove = computed(() => representations.filter(item => item.id === props.parentName)[0].list.length > 1)

        /* REPRESENTATION MENU */

        // controls if representation is collapsed or not
        const show = computed({
            get: () => settings.value.show,
            set: val => updateRepresentationList(props.parentName, settings.value.id, 'show', val)
        })

        // controls if representation is visible or not
        const visible = computed({
            get: () => settings.value.visible,
            set: val => updateRepresentationList(props.parentName, settings.value.id, 'visible', val)
        })
        const toggleVisibility = () => {
            visible.value = !visible.value
            if(!visible.value) {
                show.value = false
            }
        }

        // *********************
        // *********************
        // TODO: CLONE REPRESENTATION!!!!!!
        // *********************
        // *********************

        const removeRepresentation = () => {
            console.log(`removing ${settings.value.id}`)
            removeRepresentationFromList(props.parentName, settings.value.id)
        }

        /* NAME */ 

        const changeName = () => {
            //console.log(settings.value.name)
            updateRepresentationList(props.parentName, settings.value.id, 'name', settings.value.name)
        }
        
        /* SELECTION */

        const customSelection = computed(() => settings.value.properties.selection.id === 'custom')
        const modelSelection = computed({
            get: () => settings.value.properties.selection,
            set: val => updateRepresentationListProp(props.parentName, settings.value.id, 'selection', val)
        })
        const listSelection = globals.selection
        const selection = computed({
            get: () => {
                if(settings.value.properties.selection.id === 'custom'){
                    return settings.value.properties.selectionText
                } else return ''
            },
            set: val => updateRepresentationListProp(props.parentName, settings.value.id, 'selectionText', val)
        })
        // not working yet, make it computed!!
        let lastSel = settings.value.properties.selection.id

        const selectSelection = (e) => {
            if(e.value.id === 'custom') {
                //customSelection.value = true
            } else {
                lastSel = e.value.id
                //updateRepresentationListProp(props.parentName, settings.value.id, 'selectionText', e.value.id)
            }
        }

        const switchSelection = () => {
            //customSelection.value = false
            // back to last selection before custom
            modelSelection.value = globals.selection.filter(item => item.id === lastSel)[0]
        }

        const setCustomSelection = () => {
            //console.log(selection.value)
            updateRepresentationListProp(props.parentName, settings.value.id, 'selectionText', selection.value)
        }

        /* STYLE */

        const modelStyle = computed({
            get: () => settings.value.properties.style,
            set: val => updateRepresentationListProp(props.parentName, settings.value.id, 'style', val)
        })
        const listStyle = globals.style

        const selectStyle = (e) => {
            //console.log(props.parentName, settings.value.id, 'style', e.value.id)
            updateRepresentationListProp(props.parentName, settings.value.id, 'style', e.value)
        }

        /* COLOR */

        // **********
        //let modelColor = ref({ name: 'Secondary structure', id: 'sstruc', color:'#9600fa' })
        //let modelColor = ref(settings.value.properties.colorScheme)
        const modelColor = computed({
            get: () => settings.value.properties.colorScheme,
            set: val => updateRepresentationListProp(props.parentName, settings.value.id, 'colorScheme', val)
        })
        // *******
        const listColor = globals.colorScheme
        //const colorUniform = ref(false)
        const colorUniform = computed(() => settings.value.properties.colorScheme.id === 'uniform')
        //const color = ref('f1f1f1')
        const color = computed({
            get: () => {
                //console.log(settings.value.properties.colorScheme.color)
              return  settings.value.properties.color
            },
            set: val => {
                // sembla que entra aquí només crear una nova representació i guarda el darrer valor O_O'
                //console.log(settings.value.properties.colorScheme)
                let col = val
                if (!col.startsWith('#') && col.length < 7) col = '#' + val
                updateRepresentationListProp(props.parentName, settings.value.id, 'color', col)
            }
        })

        const selectColor = (e) => {
            console.log(e.value.id)
            //colorUniform.value = e.value.id === 'uniform'
        }

        watch(color, (col, prevColor) => {
            if (color.value !== undefined && colorUniform.value) color.value = col
        })

        /* OPACITY */

        const opacity = computed({
            get: () => Math.round(settings.value.properties.opacity * 100),
            set: val => updateRepresentationListProp(props.parentName, settings.value.id, 'opacity', val / 100)
        })        

        return {
            show, settings, canRemove,
            toggleVisibility, visible,
            changeName,
            selection, customSelection, modelSelection, listSelection, selectSelection, switchSelection, setCustomSelection,
            modelStyle, listStyle, selectStyle,
            modelColor, listColor, selectColor, colorUniform, color, 
            opacity,
            removeRepresentation
        }

    }
}
</script>

<style>
    .block-repr { background: #434844; padding: .6rem 0; }
    .block-repr .col-6, .block-repr .col-12 { padding-top:0; }
    .repr-menu { padding-bottom: 0!important; display: flex; justify-content: space-evenly; }
    .repr-menu .repr-button {
        color: #fff!important;
        height: 2rem!important;
        width: 2rem!important;
        font-size: 12px;
        margin: 0.1rem 0 0 0;
        background: transparent;
        border-color: #fff!important;
    }
    .repr-menu .repr-button:hover { background: #4b584e!important;}
    .repr-menu .repr-button.danger:hover { background: rgb(196, 1, 1)!important;}
    .repr-menu .collapse-button {
        color: #ccc!important;
        height: 2rem!important;
        width: 2rem!important;
        font-size: 12px;
        margin: 0.1rem 0 0 0.6rem;
        background: transparent;
        border-color: #555!important;
    }
    .label-repr { display: flex; }
    .text-selection { width: 100%; border:none; }
    .switch-sel { height: 2.2rem; }
    .cust-sel { display: flex; }
    /*.opacity-slider { width: 95%; margin: auto;}*/
    /* slider */
    .opacity-slider.p-slider.p-slider-horizontal { width: 90%; margin: 0 5%; background: #ccc; }
    .opacity-slider.p-slider .p-slider-range { background: #fff; }
    .opacity-slider.p-slider .p-slider-handle { border-color: #96a499; }
    .opacity-slider.p-slider:not(.p-disabled) .p-slider-handle:hover { background: #6fa981;  border-color: #fff; }
    .slider-value { text-align:right; font-weight: 700; font-size: .8rem;}
</style>