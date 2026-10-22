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

            <!-- fades (modules/captions/captionFades.js), in seconds; together at most the description's length -->
            <div class="col-6 mt-1"><label class="label-repr">Fade in (s) <i class="fa-regular fa-circle-question" v-tooltip.bottom="tFadeIn"></i></label></div>
            <div class="col-6 mt-1"><label class="label-repr">Fade out (s) <i class="fa-regular fa-circle-question" v-tooltip.bottom="tFadeOut"></i></label></div>
            <div class="col-6">
                <InputNumber v-model="modelFadeIn" showButtons :step="0.1" :min="0" :max="fadeInMax" :minFractionDigits="1" :maxFractionDigits="1" inputClass="p-inputtext-sm" class="cpt-fade" />
            </div>
            <div class="col-6">
                <InputNumber v-model="modelFadeOut" showButtons :step="0.1" :min="0" :max="fadeOutMax" :minFractionDigits="1" :maxFractionDigits="1" inputClass="p-inputtext-sm" class="cpt-fade" />
            </div>
        </div>
    </div>
</template>

<script>
import { ref, computed, onUpdated, onMounted, onUnmounted, watch } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import useCaptions from '@/modules/captions/useCaptions'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import { timelineRevision } from '@/modules/timeline/cursorClip'
export default {
    props: ["caption"],
    setup(props) {

        const {
            getCaptionProperties,
            updateCaptionStorage,
            getRowKeyframesC
        } = structureStorage()
        const {
            updateCaption
        } = useCaptions()
        const { setSaved, timeline } = structureSettings()
        const { pushToHistory } = structureHistory()

        // while the panel edits a description, the stage shows it whole (main.css .caption-editing): at its first or
        // last keyframe its fades would hide it. Never in a video (useExport.js works the fades out from the data).
        const markEditing = (caption, on) => {
            if(caption) document.getElementById(caption)?.classList.toggle('caption-editing', on)
        }
        watch(() => props.caption, (now, before) => {
            markEditing(before, false)
            markEditing(now, true)
        }, { immediate: true })
        onUnmounted(() => markEditing(props.caption, false))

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

        /* FADES (modules/captions/captionFades.js: ms in the props, seconds here) */

        const tFadeIn = 'How long the description takes to appear, from its first keyframe (0: at once)'
        const tFadeOut = 'How long it takes to disappear, until its last keyframe (0: at once)'
        // the description's length (s); the stored times are not reactive, so this follows the timeline's redraws
        const captionLength = computed(() => {
            void timelineRevision.value
            const kfs = getRowKeyframesC(props.caption)
            return kfs?.[1] ? (kfs[1].val - kfs[0].val) / 1000 : 0
        })
        const fadeSeconds = (prop) => Math.round((properties.value[prop] || 0) / 100) / 10
        const fadeInMax = computed(() => Math.max(0, Math.floor((captionLength.value - fadeSeconds('fadeOut')) * 10) / 10))
        const fadeOutMax = computed(() => Math.max(0, Math.floor((captionLength.value - fadeSeconds('fadeIn')) * 10) / 10))
        const fadeModel = (prop) => computed({
            get: () => fadeSeconds(prop),
            set: val => {
                changeCaptionProperty(prop, Math.max(0, Math.round((Number(val) || 0) * 1000)))
                // the ramps of the description's bar (timelineLook.js)
                timeline.object?.redraw()

                // set saved to false & update history
                clearTimeout(timeOutCpt)
                timeOutCpt = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('captions', { item_type: prop, action: 'modify' })
                }, globals.timeOutHistory)
            }
        })
        const modelFadeIn = fadeModel('fadeIn')
        const modelFadeOut = fadeModel('fadeOut')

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
            modelText, modelSize, modelFont, modelFontColor, modelBGColor, modelBGOpaque, modelPosition,
            modelFadeIn, modelFadeOut, fadeInMax, fadeOutMax, tFadeIn, tFadeOut
        }

    }
    
}
</script>

<style>
    .ta-caption { resize: none; }
    .block-repr .p-colorpicker-preview { width:1.3rem; height: 1.3rem; }
    .sw-caption.p-inputswitch .p-inputswitch-slider:before { margin-top: -.5rem; }
    .block-repr .p-inputnumber.cpt-fade { width: 100%; }
    .block-repr .cpt-fade .p-inputnumber-input { width: 100%; min-width: 0; padding-left: .5rem; padding-right: .3rem; }
    .block-repr .cpt-fade .p-inputnumber-button-group .p-button.p-button-icon-only { width: 1.6rem; }
</style>