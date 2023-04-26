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
                <Slider v-model="rangeFrames" range class="opacity-slider" :min="minRange" :max="maxRange" :step="1" />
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
                <InputNumber inputId="step-frame" v-model="stepFrame" showButtons :step="1" :min="1" :max="10" inputStyle="width:100%;" />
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
import useStage from '@/modules/ngl/useStage'
import structureStorage from '@/modules/structure/structureStorage'
import useTrajectories from '@/modules/ngl/useTrajectories'
import commonUtils from '@/modules/utils/common'
import globals from '@/globals'
export default {
    props: ["parentName"],
    setup(props) {

        const { getStage } = useStage()
        const {
            getClipGroupStyle,
            getTrajectoryClip,
            setTrajectoryStatus,
            setTrajectorySettings
        } = structureStorage()
        const { hex2rgba } = commonUtils()
        const { playTrajectory, pauseTrajectory, updatePlayerSetting, setCurrentFrame } = useTrajectories()

        const stage = getStage()

        const trajSettings = computed(() => getTrajectoryClip(props.parentName))
        console.log(trajSettings.value)

        //const currTraj = computed(() => stage.compList.filter(item => item.parameters.name === currStr.value)[0].trajList[0])

        console.log(stage.compList)

        const minRange = ref(0)
        const maxRange = computed(() => trajSettings.value.settings.frameCount)
        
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

        // NOT SURE WHAT TO DO WITH THAT
        const modelResetFirst = ref(false)
        /*const modelResetFirst = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)

                if(val) playTrajectory()
                else pauseTrajectory()

            }
        })*/

        // range

        // change loop from switch
        // const rangeFrames = ref([0, 50])
        const changeRange = (value) => {

            /*if(currFr.value < value[0]) setCurrentFrame(currTraj.value, value[0])
            if(currFr.value > value[1]) setCurrentFrame(currTraj.value, value[1])*/

            //setCurrentFrame(5000)

            updatePlayerSetting('init', value[0])
            updatePlayerSetting('end', value[1])
            setTrajectorySettings(props.parentName, 'range', value)
        }
        const rangeFrames = computed({
            get: () => trajSettings.value.settings.range,
            set: val => changeRange(val)
        })

        // step

        // change step from input number
        const changeStep = (value) => {
            updatePlayerSetting('step', value)
            setTrajectorySettings(props.parentName, 'step', value)
        }
        const stepFrame = computed({
            get: () => trajSettings.value.settings.step,
            set: val => changeStep(val)
        })

        // interpolation

        // change interpolation from dropdown
        const changeInterpolation = (value) => {
            updatePlayerSetting('interpolateType', value)
            setTrajectorySettings(props.parentName, 'interpolation', value)
        }
        const interpolationFrame = computed({
            get: () => globals.representations.interpolation.filter(item => item.id === trajSettings.value.settings.interpolation)[0],
            set: val => changeInterpolation(val.id)
        })

        const listInterpolations = globals.representations.interpolation

        //const timeoutFrames = ref(10)
        // timeout

        const logarithmicTimeout = (value, flag) => {
            // position will be between 0 and 100
            var minp = 0
            var maxp = 100
            // The result should be between 50 an 10000
            var minv = Math.log(50)
            var maxv = Math.log(10000)
            // calculate adjustment factor
            var scale = (maxv - minv) / (maxp  -minp)
            // return exponential or logarithm depending on the flag
            return ( flag ? Math.exp(minv + scale*(value-minp)) : ((Math.log(value)-minv) / scale + minp) )
        }

        // change loop from switch
        const changeTimeout = (value) => {
            updatePlayerSetting('timeout', value)
            setTrajectorySettings(props.parentName, 'timeout', value)

        }
        const timeoutFrames = computed({
            get: () => Math.round(logarithmicTimeout(trajSettings.value.settings.timeout, false)),
            set: val => changeTimeout(logarithmicTimeout(val, true))
        })

        // loop

        // change loop from switch
        const changeLoop = (value) => {
            const l = value ? "loop": "once"
            updatePlayerSetting('mode', l)
            setTrajectorySettings(props.parentName, 'loop', value)
        }
        const modelLoopFrames = computed({
            get: () => trajSettings.value.settings.loop,
            set: val => changeLoop(val)
        })

        // direction

        // change direction from switch
        const changeDirection = (value) => {
            const l = value ? "bounce": "forward"
            updatePlayerSetting('direction', l)
            setTrajectorySettings(props.parentName, 'bounce', value)
        }
        const modelBounceFrames = computed({
            get: () => trajSettings.value.settings.bounce,
            set: val => changeDirection(val)
        })

        return {
            ...toRefs(tooltips),
            minRange, maxRange,
            show,
            modelPlayer,
            modelFitFrames,
            modelResetFirst,
            rangeFrames,
            stepFrame,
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