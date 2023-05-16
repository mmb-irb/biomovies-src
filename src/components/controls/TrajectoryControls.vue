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
        <!--<div class="grid block-trj mt-0 pt-3 trajectory-controls" v-if="show && !fitFrames">
            <div class="col-12">
                <Slider v-model="playerFrames" class="opacity-slider" :min="rangeFrames[0]" :max="rangeFrames[1]" :step="1" />
            </div>
            <div class="col-6" style="text-align:left">
                <Button :icon="playing ? 'fa-solid fa-pause' : 'fa-solid fa-play'" class="p-button-outlined btn-player" @click="togglePlayer"  />
            </div>
            <div class="col-6 player-value">{{ playerFrames }}</div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && !fitFrames">
            <div class="col-12">
                <p>As the trajectory frames are not adjusted with the timeline, it's up to the user to set all the below parameters.</p>
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && !fitFrames">
            <div class="col-6">
                <label class="label-repr">Range</label>
            </div>
            <div class="col-6 slider-value">{{ rangeFrames[0] }} - {{ rangeFrames[1] }}</div>
            <div class="col-12">
                <Slider v-model="rangeFrames" range class="opacity-slider" :min="minRange" :max="maxRange" :step="1" />
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && !fitFrames">
            <div class="col-6 pb-0">
                <label class="label-repr">Step</label>
            </div>
            <div class="col-6 pb-0">
                <label class="label-repr">Interpolation</label>
            </div>
            <div class="col-6 container-step-frame">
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
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && !fitFrames">
            <div class="col-6">
                <label class="label-repr">Timeout</label>
            </div>
            <div class="col-6 slider-value">{{ timeoutFrames }}</div>
            <div class="col-12">
                <Slider v-model="timeoutFrames" class="opacity-slider" :min="0" :max="100" :step="1" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pb-2 trajectory-controls" v-if="show && !fitFrames">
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
        </div>-->
        <div class="grid block-trj mt-0 pt-2 trajectory-controls" v-if="show && fitFrames">
            <div class="col-12">
                <p>As the trajectory frames are adjusted with the timeline, after setting the parameters, the user can adjust the size of the clip with the trajectory length clicking the <strong>Fit clip</strong> button below.</p>
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && fitFrames">
            <div class="col-6">
                <label class="label-repr">Range</label>
            </div>
            <div class="col-6 slider-value">{{ rangeFramesFit[0] }} - {{ rangeFramesFit[1] }}</div>
            <div class="col-12">
                <Slider v-model="rangeFramesFit" range class="opacity-slider" :min="minRangeFit" :max="maxRangeFit" :step="1" />
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && fitFrames">
            <div class="col-6 pb-0">
                <label class="label-repr">Step</label>
            </div>
            <div class="col-6 pb-0">
                <label class="label-repr">Timeout</label>
            </div>
            <div class="col-6 container-step-frame">
                <InputNumber inputId="step-frame" v-model="stepFrameFit" showButtons :step="1" :min="1" :max="10" inputStyle="width:100%;" />
            </div>
            <div class="col-6 container-step-frame">
                <InputNumber inputId="step-frame" v-model="timeoutFit" showButtons :step="1" :min="1" :max="10" inputStyle="width:100%;" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pb-2 trajectory-controls" v-if="show && fitFrames">

            <div class="col-12">
                <label class="label-repr">Play in reverse</label>
            </div>
            <div class="col-12" style="text-align:left">
                <InputSwitch v-model="modelBounceFramesFit" />
            </div>

            <!--<div class="col-4">
                <label class="label-repr">Loop</label>
            </div>
            <div class="col-4">
                <label class="label-repr">Bounce / Rock</label>
            </div>
            <div class="col-4" style="text-align:left" v-if="modelLoopFramesFit">
                <label class="label-repr">Iterations</label>
            </div>
            <div class="col-4" v-else></div>
            <div class="col-4" style="text-align:left; height:50px;">
                <InputSwitch v-model="modelLoopFramesFit" />
            </div>
            <div class="col-4" style="text-align:left">
                <InputSwitch v-model="modelBounceFramesFit" />
            </div>
            <div class="col-4 container-step-frame" v-if="modelLoopFramesFit">
                <InputNumber inputId="step-frame" v-model="iterationsFit" showButtons :step="1" :min="1" :max="10" inputStyle="width:100%;" />
            </div>
            <div class="col-4" v-else></div>-->
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && fitFrames">
            <div class="col-4" style="text-align:left;">
                <Button icon="fa-solid fa-arrows-left-right-to-line" class="p-button-sm btn-fit-tml" label="Fit clip" @click="fitFramesTimeline"  />
            </div>
            <div class="col-8" style="text-align:left; font-size:12px;user-select:none;">
                * <strong>Note:</strong> as the trajectory has <strong>{{ totalTrjFrames }} frames</strong>, and according to the rest of parameters, the clip will take <strong>{{ totalTrjMS }}ms</strong>
            </div>
        </div>
    </div>
</template>

<script>
import { ref, reactive, onUpdated, onMounted, computed, toRefs } from 'vue'
import useStage from '@/modules/ngl/useStage'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useTrajectories from '@/modules/ngl/useTrajectories'
import useTimeline from '@/modules/timeline/useTimeline'
import structureHistory from '@/modules/structure/structureHistory'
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
            setTrajectorySettingsProp,
            setTrajectorySettingsPropFit
        } = structureStorage()
        const { getProperty, setSaved } = structureSettings()
        const { hex2rgba } = commonUtils()
        const { player, playTrajectory, pauseTrajectory, updatePlayerSetting, setCurrentFrame, getCurrentFrame, getFrameCount } = useTrajectories()
        const { fitToTimeline } = useTimeline()
        const { pushToHistory } = structureHistory()

        const stage = getStage()

        const trajSettings = computed(() => getTrajectoryClip(props.parentName))
        //console.log(trajSettings.value)

        const currFr = computed(() => getCurrentFrame())
        const currTraj = computed(() => stage.compList[0].trajList[0])
        const fitFrames = computed(() => getProperty('fitFrames'))
    
        const minPlayer = ref(1)
        const maxPlayer = ref(trajSettings.value.settings.frameCount)
        const minRange = ref(1)
        const maxRange = computed(() => trajSettings.value.settings.frameCount)
        const minRangeFit = ref(1)
        const maxRangeFit = computed(() => trajSettings.value.settingsFit.frameCount)

        //const totalTrjFrames = computed(() => getFrameCount())
        const totalTrjFrames = computed(() => rangeFramesFit.value[1] - rangeFramesFit.value[0] + 1)
        const totalTrjMS = computed(() => {
            const val = (((rangeFramesFit.value[1] - rangeFramesFit.value[0]) * globals.timeline.step * timeoutFit.value) / stepFrameFit.value) * iterationsFit.value
            // round to multiple of globals.timeline.step
            return globals.timeline.step * (Math.round(val / globals.timeline.step))
        })
        
        onMounted(() => {
            //console.log(props.parentName)
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            document.querySelectorAll(".container-step-frame .p-inputnumber-buttons-stacked .p-inputnumber-button-group .p-button.p-inputnumber-button").forEach(item => item.style.background = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
        })

        onUpdated(() => {
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            document.querySelectorAll(".container-step-frame .p-inputnumber-buttons-stacked .p-inputnumber-button-group .p-button.p-inputnumber-button").forEach(item => item.style.background = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
            //console.log(props.parentName)
            //console.log(trajSettings.value.settingsFit)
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

        // TRAJECTORY AND TIMELINE NOT FITTED

        //const modelPlayer = ref(false)
        // save player status to clip properties!!
        const modelPlayer = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)

                if(!fitFrames.value) {

                    if(val) {
                        //if(!playing.value) playing.value = true
                        playTrajectory()
                        show.value = true
                    } else {
                        //if(playing.value) playing.value = false
                        pauseTrajectory()
                        show.value = false
                    }

                } else {

                    show.value  = val

                }

            }
        })

        // player

        //const playing = ref(true)
        const playing = computed(() => player.playing)

        const changeFrame = (frame) => {
            setCurrentFrame(currTraj.value, frame)
        }
        const playerFrames = computed({
            get: () => parseInt(currFr.value),
            set: val => changeFrame(val)
        })

        const togglePlayer = () => {
            //playing.value = !playing.value

            if(!playing.value) playTrajectory()
            else pauseTrajectory()
        }

        // range

        // change range from slider
        const changeRange = (value) => {

            // ??????
            if(value[0] === 0) value[0] = 1

            if(currFr.value < value[0]) setCurrentFrame(currTraj.value, value[0])
            if(currFr.value > value[1]) setCurrentFrame(currTraj.value, value[1])

            updatePlayerSetting('start', value[0])
            updatePlayerSetting('end', value[1])
            setTrajectorySettingsProp(props.parentName, 'range', value)
        }
        const rangeFrames = computed({
            get: () => {
                const r = trajSettings.value.settings.range
                if(r[0] === 0) r[0] = 1
                return r
            },
            set: val => changeRange(val)
        })

        // step

        // change step from input number
        const changeStep = (value) => {
            updatePlayerSetting('step', value)
            setTrajectorySettingsProp(props.parentName, 'step', value)
        }
        const stepFrame = computed({
            get: () => trajSettings.value.settings.step,
            set: val => changeStep(val)
        })

        // interpolation

        // change interpolation from dropdown
        const changeInterpolation = (value) => {
            updatePlayerSetting('interpolateType', value)
            setTrajectorySettingsProp(props.parentName, 'interpolation', value)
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
            setTrajectorySettingsProp(props.parentName, 'timeout', value)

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
            setTrajectorySettingsProp(props.parentName, 'loop', value)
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
            setTrajectorySettingsProp(props.parentName, 'bounce', value)
        }
        const modelBounceFrames = computed({
            get: () => trajSettings.value.settings.bounce,
            set: val => changeDirection(val)
        })

        // TRAJECTORY AND TIMELINE FITTED

        // range

        // change range from slider
        const changeRangeFit = (value) => {

            //console.log(value)

            // avoid decimals
            const r = [ Math.round(value[0]), Math.round(value[1]) ]

            setTrajectorySettingsPropFit(props.parentName, 'range', r)

            // ??????
            /*if(value[0] === 0) value[0] = 1

            if(currFr.value < value[0]) setCurrentFrame(currTraj.value, value[0])
            if(currFr.value > value[1]) setCurrentFrame(currTraj.value, value[1])

            setTrajectorySettingsProp(props.parentName, 'range', value)*/
        }
        const rangeFramesFit = computed({
            get: () => {
                const r = trajSettings.value.settingsFit.range
                if(r[0] === 0) r[0] = 1
                return r
            },
            set: val => changeRangeFit(val)
        })

        // step

        // change step from input number
        const changeStepFit = (value) => {
            setTrajectorySettingsPropFit(props.parentName, 'step', value)
        }
        const stepFrameFit = computed({
            get: () => trajSettings.value.settingsFit.step,
            set: val => changeStepFit(val)
        })
        
        // timeout

        // change step from input number
        const changeTimeoutFit = (value) => {
            setTrajectorySettingsPropFit(props.parentName, 'timeout', value)
        }
        const timeoutFit = computed({
            get: () => trajSettings.value.settingsFit.timeout,
            set: val => changeTimeoutFit(val)
        })

        // loop

        // change loop from switch
        const changeLoopFit = (value) => {
            /*const l = value ? "loop": "once"
            updatePlayerSetting('mode', l)*/
            if(!value) iterationsFit.value = 1
            setTrajectorySettingsPropFit(props.parentName, 'loop', value)
        }
        const modelLoopFramesFit = computed({
            get: () => trajSettings.value.settingsFit.loop,
            set: val => changeLoopFit(val)
        })

        // iterations

        // change step from input number
        const changeIterationsFit = (value) => {
            setTrajectorySettingsPropFit(props.parentName, 'iterations', value)
        }
        const iterationsFit = computed({
            get: () => trajSettings.value.settingsFit.iterations,
            set: val => changeIterationsFit(val)
        })

        // direction

        // change direction from switch
        const changeDirectionFit = (value) => {
            /*const l = value ? "bounce": "forward"
            updatePlayerSetting('direction', l)*/
            setTrajectorySettingsPropFit(props.parentName, 'bounce', value)
        }
        const modelBounceFramesFit = computed({
            get: () => trajSettings.value.settingsFit.bounce,
            set: val => changeDirectionFit(val)
        })

        // 

        const fitFramesTimeline = () => {
            fitToTimeline(props.parentName, totalTrjMS.value)

            // set saved to false & update history
            // *************************
            // *************************
            // *************************
            // TODO FOR ALL 
            setSaved(false)
            pushToHistory('stage', { item_type: 'dist', action: 'modify' })
            // *************************
            // *************************
            // *************************
            // *************************
        }

        return {
            ...toRefs(tooltips),
            minPlayer, maxPlayer, minRange, maxRange, minRangeFit, maxRangeFit, totalTrjFrames, totalTrjMS,
            show,
            fitFrames,
            modelPlayer,
            playing, playerFrames, togglePlayer,
            rangeFrames,
            stepFrame,
            interpolationFrame, listInterpolations,
            timeoutFrames,
            modelLoopFrames,
            modelBounceFrames,
            rangeFramesFit,
            stepFrameFit,
            timeoutFit,
            modelLoopFramesFit,
            iterationsFit,
            modelBounceFramesFit,
            fitFramesTimeline
        }

    }
}
</script>

<style>
    .trajectory-controls {
        background: #cae5d9;
    }
    .trajectory-controls p {
        text-align: left;
        font-size: 13px;
        margin: .25rem .25rem;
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
    .btn-player {
        margin: .2rem .5rem!important;
        padding: 0 0!important;
        width: 1.8rem!important;
        color: #fff!important;
        border-color: #fff!important;
    }
    .player-value { text-align:right; font-weight: 700; padding: 0.5rem 1.3rem!important; font-size: 15px;;}
    .block-trj .col-4, .block-trj .col-6, .block-trj .col-8, .block-trj .col-12 { padding-top:0; }
    .block-trj p { user-select: none;}
    .container-step-frame .p-inputnumber.p-component { height:33px; }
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
    .btn-fit-tml {
        font-size: .75rem!important;
        color:#6b9080!important;
        border-color: #fff!important;
        background: #fff!important;
    }
</style>