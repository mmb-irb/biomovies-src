<template>
    <div class="grid block-repr mt-2">
        <div class="grid mt-1">
            <div class="col-12"> <label class="label-repr">Description text</label></div>
            <div class="col-12">
                <div class="p-inputgroup">
                    <!--<Textarea v-model="modelText" rows="3" cols="30" placeholder="Caption text" class="text-selection p-inputtext-sm ta-caption" />-->
                    <InputText type="text" v-model="modelText" placeholder="Description" class="text-selection p-inputtext-sm" />
                </div>
            </div>
            
            <div class="col-6"><label class="label-repr">Font size</label></div>
            <div class="col-6 slider-value">{{ modelSize }}</div>
            <div class="col-12">
                <Slider v-model="modelSize" class="opacity-slider" :min="20" :max="80" :step="1" />
            </div>
            
            <div class="col-6 mt-1"><label class="label-repr">Font family</label></div>
            <div class="col-6 mt-1"> <label class="label-repr">Font color</label></div>
            <div class="col-6">
                <Dropdown 
                v-model="modelFont" 
                :options="fonts" 
                optionLabel="name" 
                placeholder="Select a Font Family" 
                inputClass="p-inputtext-sm">
                    <template #value="slotProps">
                        <div :class="`caption-${slotProps.value.id}`">
                            {{slotProps.value.name}}
                        </div>
                    </template>
                    <template #option="slotProps">
                        <div :class="`caption-${slotProps.option.id}`">
                            {{slotProps.option.name}}
                        </div>
                    </template>
                </Dropdown>
            </div>
            <div class="col-6">
                <div style="text-align:left"><ColorPicker v-model="modelFontColor" /></div>
            </div>

            <div class="col-6 mt-1"><label class="label-repr">Background color</label></div>
            <div class="col-6 mt-1"> <label class="label-repr">Background visibility</label></div>
            <div class="col-6">
                <div style="text-align:left"><ColorPicker v-model="modelBGColor" /></div>
            </div>
            <div class="col-6">
                <div style="text-align:left"><InputSwitch v-model="modelBGOpaque" class="sw-caption" /></div>
            </div>

            <div class="col-12 mt-1"> <label class="label-repr">Position</label></div>
            <div class="col-12">
                <Dropdown 
                v-model="modelPosition" 
                :options="positions" 
                optionLabel="name" 
                placeholder="Select a Font Family" 
                inputClass="p-inputtext-sm">
                    <template #value="slotProps">
                        <span v-html="slotProps.value.icon"></span>&nbsp; {{slotProps.value.name}}
                    </template>
                    <template #option="slotProps">
                        <span v-html="slotProps.option.icon"></span>&nbsp; {{slotProps.option.name}}
                    </template>
                </Dropdown>
            </div>
        </div>
    </div>
</template>

<script>
import { ref, computed, onUpdated, onMounted } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import useCaptions from '@/modules/captions/useCaptions'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
export default {
    props: ["caption"],
    setup(props) {

        const { 
            getCaptionProperties, 
            updateCaptionStorage        
        } = structureStorage()
        const { 
            updateCaption        
        } = useCaptions()
        const { setSaved } = structureSettings()
        const { pushToHistory } = structureHistory()

        const fonts = ref(globals.captions.fonts);
        const positions = ref(globals.captions.positions);

        let properties = ref(getCaptionProperties(props.caption))
        let timeOutCpt

        onMounted(() => {
            properties.value = getCaptionProperties(props.caption)
        })

        onUpdated(() => {
            properties.value = getCaptionProperties(props.caption)
        })

        /* TEXT */

        const modelText = computed({
            get: () => properties.value.text,
            set: val => {
                changeCaptionProperty('text', val)

                // set saved to false & update history
                clearTimeout(timeOutCpt)
                timeOutCpt = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('captions', { item_type: 'text', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        /* FONT SIZE */

        const modelSize = computed({
            get: () => properties.value.size,
            set: val => {
                changeCaptionProperty('size', val)

                // set saved to false & update history
                clearTimeout(timeOutCpt)
                timeOutCpt = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('captions', { item_type: 'fontSize', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        /* FONT FAMILY */

        const modelFont = computed({
            get: () => fonts.value.filter(item => item.name === properties.value.font)[0],
            set: val => {
                changeCaptionProperty('font', val.name)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('captions', { item_type: 'fontFamily', action: 'modify' })
            }
        })

        /* FONT COLOR  */

        const modelFontColor = computed({
            get: () => properties.value.color,
            set: val => {
                changeCaptionProperty('color', `#${val}`)

                // set saved to false & update history
                clearTimeout(timeOutCpt)
                timeOutCpt = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('captions', { item_type: 'color', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        /* BACKGROUND COLOR  */

        const modelBGColor = computed({
            get: () => properties.value.background,
            set: val => {
                changeCaptionProperty('background', `#${val}`)
                changeCaptionProperty('opaque', modelBGOpaque.value, `#${val}`)

                // set saved to false & update history
                clearTimeout(timeOutCpt)
                timeOutCpt = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('captions', { item_type: 'background', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        /* BACKGROUND VISIBILITY */

        const modelBGOpaque = computed({
            get: () => properties.value.opaque,
            set: val => {
                changeCaptionProperty('opaque', val, modelBGColor.value)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('captions', { item_type: 'background', action: 'modify' })
            }
        })

        /* POSITION */

        const modelPosition = computed({
            get: () => positions.value.filter(item => item.id === properties.value.position)[0],
            set: val => {
                changeCaptionProperty('position', val.id)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('captions', { item_type: 'position', action: 'modify' })
            }
        })

        const changeCaptionProperty = (prop, val, bgcolor = null) => {
            properties.value[prop] = val
            //console.log(properties.value[prop])

            // change in storage
            updateCaptionStorage(props.caption, properties.value)

            // change in HTML
            updateCaption(props.caption, prop, val, bgcolor)
        }

        return {
            properties,
            fonts, positions,
            modelText, modelSize, modelFont, modelFontColor, modelBGColor, modelBGOpaque, modelPosition
        }

    }
    
}
</script>

<style>
    .ta-caption { resize: none; }
    .block-repr .p-colorpicker-preview { width:1.3rem; height: 1.3rem; }
    .sw-caption.p-inputswitch .p-inputswitch-slider:before { margin-top: -.5rem; }
</style>