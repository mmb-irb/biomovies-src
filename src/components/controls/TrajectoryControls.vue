<template>
    <div class="base-trj-controls">
        <div class="grid mt-0 pt-2 trajectory-controls main-trj-controls">
            <div class="col-2" style="text-align:left">
                <InputSwitch v-model="modelPlayer" style="margin-top: -0.4rem;" />
            </div>
            <div class="col-6">
                <label class="label-repr">Play trajectory for this clip</label>
            </div>
            <div class="col-4 pt-0 trj-menu" style="text-align:right;">
                <Button :icon="show ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" class="p-button-rounded p-button-outlined collapse-button" @click="show = !show" :disabled="!modelPlayer" v-tooltip.bottom="tshow ? tshow[0] : show[1]" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pt-2 trajectory-controls" v-if="show">
            <div class="col-6">
                <label class="label-repr">Fit frames with timeline</label>
            </div>
            <div class="col-6">
                <label class="label-repr">Reset to first frame</label>
            </div>
            <div class="col-6" style="text-align:left">
                <InputSwitch v-model="modelFitFrames" style="margin-top: -0.4rem;" />
            </div>
            <div class="col-6" style="text-align:left">
                <InputSwitch v-model="modelResetFirst" style="margin-top: -0.4rem;" />
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show">
            <div class="col-6">
                <label class="label-repr">Range</label>
            </div>
            <div class="col-6 slider-value">{{ rangeFrames[0] + 1 }} - {{ rangeFrames[1] + 1 }}</div>
            <div class="col-12">
                <Slider v-model="rangeFrames" range class="opacity-slider" :min="0" :max="50" :step="1" />
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show">
            <div class="col-6 pb-0">
                <label class="label-repr">Step</label>
            </div>
            <div class="col-6 pb-0">
                <label class="label-repr">Interpolation</label>
            </div>
            <div class="col-6" id="container-step-frame">
                <InputNumber inputId="step-frame" v-model="stepFrame" @input="changeStepFrame($event)" showButtons :step="1" :min="1" :max="10" inputStyle="width:100%;" />
            </div>
            <div class="col-6">
                <Dropdown 
                v-model="interpolationFrame" 
                :options="listInterpolations" 
                optionLabel="name"
                inputClass="p-inputtext-sm"
                />
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show">
            <div class="col-6">
                <label class="label-repr">Timeout</label>
            </div>
            <div class="col-6 slider-value">{{ timeoutFrames }}</div>
            <div class="col-12">
                <Slider v-model="timeoutFrames" class="opacity-slider" :min="0" :max="100" :step="1" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pb-2 trajectory-controls" v-if="show">
            <div class="col-6">
                <label class="label-repr">Loop</label>
            </div>
            <div class="col-6">
                <label class="label-repr">Bounce / Rock</label>
            </div>
            <div class="col-6" style="text-align:left">
                <InputSwitch v-model="modelLoopFrames" style="margin-top: -0.4rem;" />
            </div>
            <div class="col-6" style="text-align:left">
                <InputSwitch v-model="modelBounceFrames" style="margin-top: -0.4rem;" />
            </div>
        </div>
    </div>
</template>

<script>
import { ref, reactive, onUpdated, onMounted, computed, toRefs } from 'vue'
import structureStorage from '@/modules/structure/structureStorage'
import useTrajectories from '@/modules/ngl/useTrajectories'
import commonUtils from '@/modules/utils/common'
import globals from '@/globals'
export default {
    props: ["parentName"],
    setup(props) {

        const {
            getClipGroupStyle,
            getTrajectoryClip,
            setTrajectoryStatus
        } = structureStorage()
        const { hex2rgba } = commonUtils()
        const { playTrajectory, pauseTrajectory } = useTrajectories()

        const trajSettings = computed(() => getTrajectoryClip(props.parentName))
        console.log(trajSettings.value)
        
        onMounted(() => {
            console.log(props.parentName)
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            document.querySelectorAll("#container-step-frame .p-inputnumber-buttons-stacked .p-inputnumber-button-group .p-button.p-inputnumber-button").forEach(item => item.style.background = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
        })

        onUpdated(() => {
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            document.querySelectorAll("#container-step-frame .p-inputnumber-buttons-stacked .p-inputnumber-button-group .p-button.p-inputnumber-button").forEach(item => item.style.background = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
        })

        const tooltips = reactive({
            tshow: ['Collapse', 'Expand']
        })

        // controls if representation is collapsed or not
        const show = ref(false)
        /*const show = computed({
            get: () => settings.value.show,
            set: val => updateRepresentationList(props.parentName, settings.value.id, 'show', val)
        })*/

        //const modelPlayer = ref(false)
        // save player status to clip properties!!
        const modelPlayer = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)

                if(val) {
                    playTrajectory()
                    show.value = true
                } else {
                    pauseTrajectory()
                    show.value = false
                }

            }
        })

        const modelFitFrames = ref(false)
        // if disabled, all trajSettings properties available
        /*const modelFitFrames = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)

                if(val) playTrajectory()
                else pauseTrajectory()

            }
        })*/

        const modelResetFirst = ref(false)
        /*const modelResetFirst = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)

                if(val) playTrajectory()
                else pauseTrajectory()

            }
        })*/

        const rangeFrames = ref([0, 50])

        const stepFrame = ref(10)

        const changeStepFrame = (e) => {
            console.log(e.value)
        }

        const interpolationFrame = ref({ name: 'Linear', id: 'linear' })

        const listInterpolations = globals.representations.interpolation

        const timeoutFrames = ref(10)

        const modelLoopFrames = ref(false)

        const modelBounceFrames = ref(false)

        return {
            ...toRefs(tooltips),
            show,
            modelPlayer,
            modelFitFrames,
            modelResetFirst,
            rangeFrames,
            stepFrame, changeStepFrame,
            interpolationFrame, listInterpolations,
            timeoutFrames,
            modelLoopFrames,
            modelBounceFrames
        }

    }
}
</script>

<style>
    .trajectory-controls {
        background: #cae5d9;
    }
    .main-trj-controls { 
        border-bottom: 1px solid #1e1e1e;
    }
    .base-trj-controls {
        /*height: 50px;*/
        background: #1e1e1e;
        position: sticky;
        bottom:0;
        border-radius: 3px;
        border-top: 5px solid #b8b8b8;
        margin: 10px 3px 0 3px;
    }
    .block-trj .col-4, .block-trj .col-6, .block-trj .col-12 { padding-top:0; }
    #container-step-frame .p-inputnumber.p-component { height:33px; }
    .trj-menu { padding-bottom: 0!important; display: flex; justify-content:flex-end; padding-right: .5rem; }
    .trj-menu .repr-button {
        color: #fff!important;
        height: 2rem!important;
        width: 2rem!important;
        font-size: 12px;
        margin: 0.1rem 0 0 0;
        background: transparent;
        border-color: #fff!important;
    }
    .trj-menu .trj-button:hover { background: #4b584e!important;}
    .trj-menu .collapse-button {
        color: #e5e5e5!important;
        height: 2rem!important;
        width: 2rem!important;
        font-size: 12px;
        margin: 0.1rem 0 0 0.6rem;
        background: transparent;
        border-color: #e5e5e5!important;
    }
</style>