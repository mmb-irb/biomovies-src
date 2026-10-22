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

            <!-- position, size and opacity (modules/captions/captionAnimation.js): the description's, or, when it is
                 animated, at the keyframe the timeline's cursor is on -->
            <div class="col-6 mt-1"><label class="label-repr">Animate&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tAnimate"></i></label></div>
            <div class="col-6 mt-1 cpt-right"><InputSwitch v-model="modelAnimate" class="sw-caption" /></div>
            <div class="col-12" v-if="animated">
                <div class="cpt-ends">
                    <button type="button" :class="{ active: edited === 'start' }" @click="goToKeyframe('start')"><i class="fa-solid fa-diamond"></i> First keyframe</button>
                    <button type="button" :class="{ active: edited === 'end' }" @click="goToKeyframe('end')">Last keyframe <i class="fa-solid fa-diamond"></i></button>
                </div>
                <div class="cpt-hint" v-if="!edited">The cursor is between its keyframes: go to one of them to set the description there.</div>
            </div>

            <div class="col-12 mt-1"> <label class="label-repr">Position&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tPosition"></i></label></div>
            <div class="col-12">
                <div class="cpt-position">
                    <Dropdown
                    v-model="modelPosition"
                    :options="positions"
                    optionLabel="name"
                    :disabled="!editable"
                    inputClass="p-inputtext-sm">
                        <template #value="slotProps">
                            <span v-html="slotProps.value.icon"></span>&nbsp; {{slotProps.value.name}}<span v-if="moved" class="cpt-moved"> · moved</span>
                        </template>
                        <template #option="slotProps">
                            <span v-html="slotProps.option.icon"></span>&nbsp; {{slotProps.option.name}}
                        </template>
                    </Dropdown>
                    <Button v-if="moved" icon="fa-solid fa-arrows-to-dot" class="p-button-text cpt-reset" :disabled="!editable" @click="resetOffset" v-tooltip.left="resetTooltip" />
                </div>
            </div>

            <div class="col-6"><label class="label-repr">Font size</label></div>
            <div class="col-6 slider-value">{{ modelSize }}</div>
            <div class="col-12">
                <Slider v-model="modelSize" class="opacity-slider" :min="20" :max="80" :step="1" :disabled="!editable" />
            </div>

            <div class="col-6"><label class="label-repr">Opacity</label></div>
            <div class="col-6 slider-value">{{ modelOpacity }} %</div>
            <div class="col-12">
                <Slider v-model="modelOpacity" class="opacity-slider" :min="0" :max="100" :step="1" :disabled="!editable" />
            </div>

            <template v-if="animated">
                <div class="col-12 mt-1"><label class="label-repr">Easing&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tEasing"></i></label></div>
                <div class="col-12">
                    <Dropdown v-model="modelEasing" :options="easings" optionLabel="name" optionValue="id" inputClass="p-inputtext-sm" />
                </div>
            </template>

            <!-- how it appears and disappears (modules/captions/captionEffects.js): an effect and its duration in seconds;
                 the two durations together at most the description's length -->
            <div class="col-12 mt-1"><label class="label-repr">Appear&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tAppear"></i></label></div>
            <div class="col-12">
                <div class="cpt-effect">
                    <Dropdown v-model="modelAppear" :options="appearOptions" optionLabel="name" optionValue="id" optionDisabled="disabled" inputClass="p-inputtext-sm" />
                    <InputNumber v-model="modelFadeIn" showButtons :step="0.1" :min="0" :max="fadeInMax" :minFractionDigits="1" :maxFractionDigits="1" suffix=" s" inputClass="p-inputtext-sm" class="cpt-fade" />
                </div>
            </div>
            <div class="col-12 mt-1"><label class="label-repr">Disappear&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tDisappear"></i></label></div>
            <div class="col-12">
                <div class="cpt-effect">
                    <Dropdown v-model="modelDisappear" :options="disappearOptions" optionLabel="name" optionValue="id" inputClass="p-inputtext-sm" />
                    <InputNumber v-model="modelFadeOut" showButtons :step="0.1" :min="0" :max="fadeOutMax" :minFractionDigits="1" :maxFractionDigits="1" suffix=" s" inputClass="p-inputtext-sm" class="cpt-fade" />
                </div>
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
import { EASINGS, DEFAULT_EASING, keyframeValues, setKeyframeValues, setAnimated, isMoved } from '@/modules/captions/captionAnimation'
import { APPEAR_EFFECTS, DISAPPEAR_EFFECTS } from '@/modules/captions/captionEffects'

// px of a description kept on the stage while it is dragged (a slide in can start almost out of the frame, but it has to
// stay reachable)
const DRAG_KEEP_VISIBLE = 24

export default {
    props: ["caption"],
    setup(props) {

        const {
            getCaptionProperties,
            updateCaptionStorage,
            getRowKeyframesC
        } = structureStorage()
        const {
            updateCaption,
            refreshCaption
        } = useCaptions()
        const { setSaved, timeline, setKeyframeC, setCurrentCaption } = structureSettings()
        const { pushToHistory } = structureHistory()

        const fonts = ref(globals.captions.fonts);
        const positions = ref(globals.captions.positions);
        const easings = EASINGS

        let properties = ref(getCaptionProperties(props.caption))
        let timeOutCpt

        onMounted(() => {
            properties.value = getCaptionProperties(props.caption)
        })

        onUpdated(() => {
            properties.value = getCaptionProperties(props.caption)
        })

        // one history entry: at once, or once a slider or a field has stopped changing
        const remember = (item, debounce = true) => {
            clearTimeout(timeOutCpt)
            const push = () => {
                setSaved(false)
                pushToHistory('captions', { item_type: item, action: 'modify' })
            }
            if(debounce) timeOutCpt = setTimeout(push, globals.timeOutHistory)
            else push()
        }

        /* TEXT */

        const modelText = computed({
            get: () => properties.value.text,
            set: val => {
                changeCaptionProperty('text', val)
                remember('text')
            }
        })

        /* FONT FAMILY */

        const modelFont = computed({
            get: () => fonts.value.filter(item => item.name === properties.value.font)[0],
            set: val => {
                changeCaptionProperty('font', val.name)
                remember('fontFamily', false)
            }
        })

        /* FONT COLOR  */

        const modelFontColor = computed({
            get: () => properties.value.color,
            set: val => {
                changeCaptionProperty('color', `#${val}`)
                remember('color')
            }
        })

        /* BACKGROUND COLOR  */

        const modelBGColor = computed({
            get: () => properties.value.background,
            set: val => {
                changeCaptionProperty('background', `#${val}`)
                changeCaptionProperty('opaque', modelBGOpaque.value, `#${val}`)
                remember('background')
            }
        })

        /* BACKGROUND VISIBILITY */

        const modelBGOpaque = computed({
            get: () => properties.value.opaque,
            set: val => {
                changeCaptionProperty('opaque', val, modelBGColor.value)
                remember('background', false)
            }
        })

        /* POSITION, SIZE AND OPACITY (modules/captions/captionAnimation.js) */

        const tAnimate = 'Off: the description stays the same from its first keyframe to its last. On: its position, size and opacity can be set at its first and at its last keyframe, and change from one to the other along the description.'
        const tPosition = 'Where the description sits on the stage. Drag it on the stage to move it from there.'
        // animated, the button undoes the drag of the keyframe the cursor is on only
        const resetTooltip = computed(() => !animated.value
            ? 'Back to the position chosen (undo the drag)'
            : `Back to the position chosen, at the ${edited.value === 'end' ? 'last' : 'first'} keyframe only (undo its drag): the ${edited.value === 'end' ? 'first' : 'last'} keyframe keeps its own position`)
        const tEasing = 'How the change speeds up and slows down between the two keyframes'

        const animated = computed(() => !!properties.value.animate)
        // the description's keyframe times; the stored times are not reactive, so this follows the timeline's redraws
        const keyframeTimes = computed(() => {
            void timelineRevision.value
            const kfs = getRowKeyframesC(props.caption)
            return kfs?.[1] ? [kfs[0].val, kfs[1].val] : null
        })
        // What the panel sets: the description's own values (its first keyframe's) when it is not animated; animated, the
        // keyframe the timeline's cursor is on ('start' / 'end'), which is how the stage shows it, or null between them.
        const edited = computed(() => {
            if(!animated.value) return 'start'
            void timelineRevision.value
            const now = timeline.object?.getTime()
            const times = keyframeTimes.value
            if(!times) return null
            return now === times[0] ? 'start' : now === times[1] ? 'end' : null
        })
        const editable = computed(() => edited.value !== null)
        const values = computed(() => keyframeValues(properties.value, edited.value || 'start'))

        // sets values at the edited keyframe; the stage follows, and the timeline (the bar shows the opacity)
        const setValues = (changes) => {
            if(!edited.value) return
            setKeyframeValues(properties.value, edited.value, changes)
            updateCaptionStorage(props.caption, properties.value)
            refreshCaption(props.caption)
            timeline.object?.redraw()
        }

        const modelPosition = computed({
            get: () => positions.value.find(item => item.id === values.value.position),
            set: val => {
                // a place chosen: the drag from the previous one goes
                setValues({ position: val.id, x: 0, y: 0, fx: undefined, fy: undefined })
                remember('position', false)
            }
        })
        // dragged, or between two places (a part of a description split while it moved)
        const moved = computed(() => isMoved(values.value))
        const resetOffset = () => {
            setValues({ x: 0, y: 0, fx: undefined, fy: undefined })
            remember('position', false)
        }

        const modelSize = computed({
            get: () => values.value.size,
            set: val => {
                setValues({ size: val })
                remember('fontSize')
            }
        })

        const modelOpacity = computed({
            get: () => Math.round(values.value.opacity * 100),
            set: val => {
                setValues({ opacity: val / 100 })
                remember('opacity')
            }
        })

        const modelAnimate = computed({
            get: () => animated.value,
            set: val => {
                setAnimated(properties.value, val)
                updateCaptionStorage(props.caption, properties.value)
                refreshCaption(props.caption)
                timeline.object?.redraw()
                remember('animate', false)
            }
        })

        const modelEasing = computed({
            get: () => properties.value.easing || DEFAULT_EASING,
            set: val => {
                // a part of a split description followed a stretch of its curve: the new one is followed whole
                delete properties.value.easeFrom
                delete properties.value.easeTo
                changeCaptionProperty('easing', val)
                timeline.object?.redraw()
                remember('easing', false)
            }
        })

        // the cursor on one of the description's keyframes, selected, as a click on it in the timeline does
        const goToKeyframe = (which) => {
            const kfs = getRowKeyframesC(props.caption)
            const kf = kfs?.[which === 'end' ? 1 : 0]
            if(!kf || edited.value === which) return
            // moving the cursor clears the selection (useTimeline.js onTimeChanged)
            timeline.object.setTime(kf.val)
            setCurrentCaption(props.caption)
            setKeyframeC(kf.id)
            timeline.object.redraw()
        }

        /* THE DESCRIPTION ON THE STAGE */

        // Dragging it sets its drag offset at the edited keyframe (in stage heights: a video keeps the stage's height), and
        // keeps DRAG_KEEP_VISIBLE px of it on the stage.
        let drag = null
        const onDragMove = (e) => {
            if(!drag) return
            const dx = Math.min(Math.max(e.clientX - drag.x0, drag.stage.left + DRAG_KEEP_VISIBLE - drag.box.right), drag.stage.right - DRAG_KEEP_VISIBLE - drag.box.left)
            const dy = Math.min(Math.max(e.clientY - drag.y0, drag.stage.top + DRAG_KEEP_VISIBLE - drag.box.bottom), drag.stage.bottom - DRAG_KEEP_VISIBLE - drag.box.top)
            setKeyframeValues(properties.value, drag.which, { x: drag.x + dx / drag.unit, y: drag.y + dy / drag.unit })
            updateCaptionStorage(props.caption, properties.value)
            refreshCaption(props.caption)
            drag.moved = drag.moved || dx !== 0 || dy !== 0
        }
        const onDragEnd = () => {
            window.removeEventListener('mousemove', onDragMove)
            window.removeEventListener('mouseup', onDragEnd)
            if(drag?.moved) remember('position', false)
            drag = null
        }
        const onDragStart = (e) => {
            const el = document.getElementById(props.caption)
            const stage = document.querySelector('#stage')
            if(e.button !== 0 || !editable.value || !el || !stage) return
            e.preventDefault()
            e.stopPropagation()
            drag = {
                which: edited.value,
                x0: e.clientX,
                y0: e.clientY,
                x: values.value.x,
                y: values.value.y,
                unit: stage.clientHeight || 1,
                stage: stage.getBoundingClientRect(),
                box: el.getBoundingClientRect(),
                moved: false
            }
            window.addEventListener('mousemove', onDragMove)
            window.addEventListener('mouseup', onDragEnd)
        }

        // While the panel edits it, the description is outlined on the stage, at least partly opaque and with its fades left
        // aside (captionDom.js: at its first or last keyframe it could not be seen otherwise), and it can be dragged where it
        // can be set. Never in a video (useExport.js works the descriptions out from the data).
        const bindElement = (caption, on) => {
            const el = caption ? document.getElementById(caption) : null
            if(!el) return
            el.classList.toggle('caption-editing', on)
            el.classList.toggle('caption-draggable', on && editable.value)
            if(on) el.addEventListener('mousedown', onDragStart)
            else el.removeEventListener('mousedown', onDragStart)
            refreshCaption(caption)
        }
        watch(() => props.caption, (now, before) => {
            bindElement(before, false)
            bindElement(now, true)
        }, { immediate: true })
        watch(editable, (can) => document.getElementById(props.caption)?.classList.toggle('caption-draggable', can))
        onUnmounted(() => {
            onDragEnd()
            bindElement(props.caption, false)
        })

        /* APPEAR / DISAPPEAR (modules/captions/captionEffects.js: effects, and their durations in ms in the props,
           seconds here) */

        const tAppear = 'How the description appears from its first keyframe, and for how long (None: at once)'
        const tDisappear = 'How it disappears until its last keyframe, and for how long (None: at once)'
        // the description's length (s)
        const captionLength = computed(() => keyframeTimes.value ? (keyframeTimes.value[1] - keyframeTimes.value[0]) / 1000 : 0)
        const fadeSeconds = (prop) => Math.round((properties.value[prop] || 0) / 100) / 10
        const fadeInMax = computed(() => Math.max(0, Math.floor((captionLength.value - fadeSeconds('fadeOut')) * 10) / 10))
        const fadeOutMax = computed(() => Math.max(0, Math.floor((captionLength.value - fadeSeconds('fadeIn')) * 10) / 10))
        const setDuration = (prop, seconds) => {
            changeCaptionProperty(prop, Math.max(0, Math.round((Number(seconds) || 0) * 1000)))
            // the ramps of the description's bar (timelineLook.js)
            timeline.object?.redraw()
        }
        const fadeModel = (prop) => computed({
            get: () => fadeSeconds(prop),
            set: val => {
                setDuration(prop, val)
                remember(prop)
            }
        })
        const modelFadeIn = fadeModel('fadeIn')
        const modelFadeOut = fadeModel('fadeOut')

        // The effect menus: None is a duration of 0, and an effect chosen with none gets half a second (or what the other end
        // leaves). Highlight sweeps the background in, so it needs one (without, it fades: captionEffects.js).
        const NONE = { id: 'none', name: 'None' }
        const appearOptions = computed(() => [NONE, ...APPEAR_EFFECTS.map(effect => effect.id !== 'highlight' || properties.value.opaque
            ? effect
            : { ...effect, name: `${effect.name} (needs a background)`, disabled: true })])
        const disappearOptions = [NONE, ...DISAPPEAR_EFFECTS]
        const effectModel = (effectProp, durationProp, max) => computed({
            get: () => (properties.value[durationProp] || 0) > 0 ? (properties.value[effectProp] || 'fade') : 'none',
            set: id => {
                if(id === 'none') {
                    setDuration(durationProp, 0)
                } else {
                    changeCaptionProperty(effectProp, id)
                    if(!(properties.value[durationProp] > 0)) setDuration(durationProp, Math.min(0.5, max.value))
                }
                remember(effectProp, false)
            }
        })
        const modelAppear = effectModel('appear', 'fadeIn', fadeInMax)
        const modelDisappear = effectModel('disappear', 'fadeOut', fadeOutMax)

        const changeCaptionProperty = (prop, val, bgcolor = null) => {
            properties.value[prop] = val

            // change in storage
            updateCaptionStorage(props.caption, properties.value)

            // change in HTML
            updateCaption(props.caption, prop, val, bgcolor)
        }

        return {
            properties,
            fonts, positions, easings,
            modelText, modelFont, modelFontColor, modelBGColor, modelBGOpaque,
            animated, edited, editable, moved, goToKeyframe, resetOffset,
            modelAnimate, modelPosition, modelSize, modelOpacity, modelEasing,
            tAnimate, tPosition, resetTooltip, tEasing,
            modelFadeIn, modelFadeOut, fadeInMax, fadeOutMax, tAppear, tDisappear,
            appearOptions, disappearOptions, modelAppear, modelDisappear
        }

    }

}
</script>

<style>
    .ta-caption { resize: none; }
    .block-repr .p-colorpicker-preview { width:1.3rem; height: 1.3rem; }
    .sw-caption.p-inputswitch .p-inputswitch-slider:before { margin-top: -.5rem; }
    /* an effect and its duration on one row */
    .block-repr .cpt-effect { display: flex; gap: 4px; align-items: center; }
    .block-repr .cpt-effect .p-dropdown { flex: 1 1 0; width: 0; }
    .block-repr .p-inputnumber.cpt-fade { flex: none; width: 5.2rem; height: 1.5rem; }
    .block-repr .cpt-fade .p-inputnumber-button-group { height: 100%; }
    .block-repr .cpt-fade .p-inputnumber-button-group .p-button.p-inputnumber-button { flex: 1 1 0; min-height: 0; padding: 0; }
    .block-repr .cpt-fade .p-inputnumber-button .p-button-icon { font-size: .55rem; }
    .block-repr .cpt-fade .p-inputnumber-input { width: 100%; min-width: 0; padding-left: .5rem; padding-right: .3rem; }
    .block-repr .cpt-fade .p-inputnumber-button-group .p-button.p-button-icon-only { width: 1.6rem; }
    .block-repr .cpt-right { text-align: right; }
    /* the keyframe the cursor is on, of an animated description */
    .block-repr .cpt-ends { display: flex; gap: 4px; }
    /* width 0: the buttons share the width and shorten their text, instead of widening the panel's grid */
    .block-repr .cpt-ends button {
        flex: 1 1 0; width: 0; padding: .3rem .4rem; border-radius: 4px; cursor: pointer;
        font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        background: var(--input-background); color: var(--input-color); border: 1px solid var(--common-grey);
    }
    .block-repr .cpt-ends button.active { border-color: var(--notice-info); color: var(--notice-info); }
    .block-repr .cpt-ends button i { font-size: 8px; position: relative; top: -1px; }
    .block-repr .cpt-hint { margin-top: .35rem; font-size: 12px; opacity: .75; }
    .block-repr .cpt-position { display: flex; gap: 4px; align-items: center; }
    .block-repr .cpt-position .p-dropdown { flex: 1 1 0; width: 0; }
    .block-repr .cpt-moved { opacity: .7; }
    .block-repr .cpt-reset.p-button.p-button-icon-only { flex: none; width: 2rem; padding: .3rem 0; color: inherit; }
    .block-repr .cpt-reset.p-button.p-button-text:enabled:hover { color: inherit; background: rgba(128, 128, 128, .2); }
</style>
