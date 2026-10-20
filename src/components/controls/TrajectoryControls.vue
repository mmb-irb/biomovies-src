<template>
    <div class="base-trj-controls">
        <div class="grid mt-0 pt-2 trajectory-controls main-trj-controls">
            <div class="col-2" style="text-align:left">
                <InputSwitch v-model="modelPlayer" style="margin-top: -0.2rem;" />
            </div>
            <div class="col-8">
                <label class="label-repr">Play trajectory for this clip</label>
            </div>
            <div class="col-2 pt-0 trj-menu" style="text-align:right;">
                <Button :icon="show ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" class="*p-button-rounded *p-button-outlined collapse-button" @click="show = !show" :disabled="!modelPlayer" v-tooltip.bottom="show ? tshow[0] : tshow[1]" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pt-2 trajectory-controls" v-if="show && fitFrames">
            <div class="col-12">
                <p>As the trajectory frames are adjusted with the timeline, after setting the parameters, the user can adjust the size of the clip with the 
                    trajectory length enabling <strong>Fit clip in timeline</strong> below.</p>
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && fitFrames">
            <div class="col-6">
                <label class="label-repr">Range&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="trange"></i></label>
            </div>
            <!--<div class="col-6 slider-value">{{ rangeFramesFit[0] }} - {{ rangeFramesFit[1] }}</div>-->
            <div class="col-6 slider-traj-value">
                <InputNumber inputId="rng0" v-model="rangeFramesFit[0]" :format="false" :step="1" :min="minRangeFit" :max="maxRangeFit" inputClass="slider-traj-input" inputStyle="text-align:right; margin-right:.15rem!important;" @input="modifyRange($event, 0)" /> 
                <span id="st-hyphen">-</span>
                <InputNumber inputId="rng1" v-model="rangeFramesFit[1]" :format="false" :step="1" :min="minRangeFit" :max="maxRangeFit" inputClass="slider-traj-input" inputStyle="text-align:left; margin-left:.15rem!important;" @input="modifyRange($event, 1)" />
            </div>
            <div class="col-12">
                <Slider v-model="rangeFramesFit" range class="opacity-slider" :min="minRangeFit" :max="maxRangeFit" :step="1" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pt-2 trajectory-controls" v-if="show && fitFrames">
            <div class="col-6 pb-1">
                <label class="label-repr">Step&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tstep"></i></label>
            </div>
            <div class="col-6 pb-1">
                <label class="label-repr">Timeout&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="ttimeout"></i></label>
            </div>
            <div class="col-6 container-step-frame">
                <InputNumber inputId="step-frame" v-model="stepFrameFit" showButtons :step="1" :min="1" :max="500" inputStyle="width:100%;" />
            </div>
            <div class="col-6 container-step-frame">
                <InputNumber inputId="step-frame" v-model="timeoutFit" showButtons :step="1" :min="1" :max="500" inputStyle="width:100%;" />
            </div>
        </div>
        <div class="grid block-trj mt-0 pb-2 trajectory-controls" v-if="show && fitFrames">
            <div class="col-12">
                <label class="label-repr">Play in reverse&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="modelBounceFramesFit ? tbounce[1]: tbounce[0]"></i></label>
            </div>
            <div class="col-12" style="text-align:left">
                <InputSwitch v-model="modelBounceFramesFit" />
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls" v-if="show && fitFrames">
            <div class="col-12 pb-0">
                <label class="label-repr">Fit clip in timeline&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="modelFitClip ? tfit[1] : tfit[0]"></i></label>
            </div>
        </div>
        <div class="grid block-trj mt-0 trajectory-controls bottom-trj-controls" v-if="show && fitFrames">
            <div class="col-2" style="text-align:left;">
                <InputSwitch v-model="modelFitClip" />
            </div>
            <div class="col-10" style="text-align:left; font-size:12px;user-select:none;">
                * <strong>Note:</strong> as the trajectory has <strong>{{ totalTrjFrames }} frames</strong>, and according to the rest of parameters, the clip will take <strong>{{ totalTrjMS }}ms</strong>
            </div>
        </div>
    </div>
</template>

<script>
import { ref, reactive, onUpdated, onMounted, onUnmounted, watch, computed, toRefs } from 'vue'
import { useToast } from 'primevue/usetoast'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useTimeline from '@/modules/timeline/useTimeline'
import structureHistory from '@/modules/structure/structureHistory'
import commonUtils from '@/modules/utils/common'
import globals from '@/globals'
export default {
    props: ["parentName"],
    setup(props) {

        const ipcRenderer = window.ipcRenderer

        const {
            checkTimer,
            getClipGroupStyle,
            getTrajectoryClip,
            setTrajectoryStatus,
            //setTrajectorySettingsProp,
            setTrajectorySettingsPropFit
        } = structureStorage()
        const { timeline, getProperty, setSaved, setControlFrames } = structureSettings()
        const { hex2rgba } = commonUtils()
        const { fitToTimeline, frameFit, setFrameActions } = useTimeline()
        const toast = useToast()
        const { pushToHistory } = structureHistory()

        const trajSettings = computed(() => getTrajectoryClip(props.parentName))
        //console.log(trajSettings.value)

        /*const currFr = computed(() => getCurrentFrame())
        const currTraj = computed(() => stage.compList[0].trajList[0])*/
        const fitFrames = computed(() => getProperty('fitFrames'))
    
        const minPlayer = ref(1)
        const maxPlayer = ref(trajSettings.value.settings.frameCount)
        const minRange = ref(1)
        const maxRange = computed(() => trajSettings.value.settings.frameCount)
        const minRangeFit = ref(1)
        const maxRangeFit = computed(() => trajSettings.value.settingsFit.frameCount)

        const pName = computed(() => props.parentName )

        let timeOutTC

        //const totalTrjFrames = computed(() => getFrameCount())
        const totalTrjFrames = computed(() => rangeFramesFit.value[1] - rangeFramesFit.value[0] + 1)
        const totalTrjMS = computed(() => {
            //const val = (((rangeFramesFit.value[1] - rangeFramesFit.value[0]) * globals.timeline.step * timeoutFit.value) / stepFrameFit.value) * iterationsFit.value
            const val = (((rangeFramesFit.value[1] - rangeFramesFit.value[0]) * globals.timeline.step * timeoutFit.value) / stepFrameFit.value)
            // round to multiple of globals.timeline.step
            return globals.timeline.step * (Math.round(val / globals.timeline.step))
        })
        
        // shortcuts for changing range via keyboard
        const shortcuts_range = ref(false)
        const onTrajRange = (type, inc) => {
            if(shortcuts_range.value && show.value && modelPlayer.value) {
                const t = type === 'i' ? 0 : 1
                const r = JSON.parse(JSON.stringify(rangeFramesFit.value))
                r[t] += inc
                if(r[0] <= r[1]) changeRangeFit(r)
            }
        }
        ipcRenderer.on("traj-range", onTrajRange)

        let ctrl_cmd = ref('')
        let alt_cmd = ref('')
        onMounted(async() => {
            //console.log(props.parentName)
            const clipStyle = getClipGroupStyle(props.parentName)
            //document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.borderTopColor = hex2rgba(clipStyle.color, 1))
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.borderLeftColor = hex2rgba(clipStyle.color, 1))
            //document.querySelectorAll(".container-step-frame .p-inputnumber-buttons-stacked .p-inputnumber-button-group .p-button.p-inputnumber-button").forEach(item => item.style.background = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
            //console.log(`mounted ${props.parentName}`)
            shortcuts_range.value = true
            var platform = await ipcRenderer.invoke('platform')
            var isMac = platform.isMac
            ctrl_cmd.value = isMac ? '⌘' : 'Ctrl'
            alt_cmd.value = isMac ? '⌥' : 'Alt'

            // check if player enabled and expand by default
            show.value = modelPlayer.value ? true : false
        })

        onUnmounted(() => {
            //console.log(`unmounted ${props.parentName}`)
            shortcuts_range.value = false
            // the preload bridge only exposes removeAllListeners, not
            // removeListener (and its own `on` wraps every callback in a fresh
            // closure anyway, so a real removeListener couldn't have matched it)
            // -- safe here since this component is the only "traj-range" listener
            ipcRenderer.removeAllListeners("traj-range")
        })

        // the clip's colour is worked out when drawn (timeline/clipColors.js), a little different on the light theme
        watch(() => getProperty('theme'), () => {
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.borderTopColor = hex2rgba(clipStyle.color, 1))
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.borderLeftColor = hex2rgba(clipStyle.color, 1))
        })

        onUpdated(async () => {
            const clipStyle = getClipGroupStyle(props.parentName)
            //document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.borderTopColor = hex2rgba(clipStyle.color, 1))
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.borderLeftColor = hex2rgba(clipStyle.color, 1))
            //document.querySelectorAll(".container-step-frame .p-inputnumber-buttons-stacked .p-inputnumber-button-group .p-button.p-inputnumber-button").forEach(item => item.style.background = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
            //console.log(props.parentName)
            //console.log(trajSettings.value.settingsFit)
            //console.log(`mounted ${props.parentName}`)
            shortcuts_range.value = true
            var platform = await ipcRenderer.invoke('platform')
            var isMac = platform.isMac
            ctrl_cmd.value = isMac ? '⌘' : 'Ctrl'
            alt_cmd.value = isMac ? '⌥' : 'Alt'
        })

        const tooltips = reactive({
            tshow: ['Collapse', 'Expand'],
            trange: computed(() => `The range of frames with which the trajectory will be played. Range values are editable, click on them. Shortcuts:\n ${ctrl_cmd.value}+${alt_cmd.value}+1 decreases initial frame,\n ${ctrl_cmd.value}+${alt_cmd.value}+2 increases initial frame,\n ${ctrl_cmd.value}+${alt_cmd.value}+3 decreases final frame,\n ${ctrl_cmd.value}+${alt_cmd.value}+4 increases final frame`),
            tstep: 'Number of frames\nbetween playing steps',
            ttimeout: 'Timeout between playing\nframes (40ms per unit)',
            tbounce: ['Enable for playing the\ntrajectory in reverse direction', 'Disable for playing the trajectory in forward direction'],
            tfit: ['Enable to adjust the timeline clip size with the trajectory length', 'Disable to stop reactivity between parameters and clip size in the timeline'],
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
                // clips playing their trajectory are striped on the timeline (timeline/timelineLook.js)
                timeline.object?.redraw()

                /*if(!fitFrames.value) {

                    if(val) {
                        //if(!playing.value) playing.value = true
                        playTrajectory()
                        show.value = true
                    } else {
                        //if(playing.value) playing.value = false
                        pauseTrajectory()
                        show.value = false
                    }

                } else {*/

                show.value  = val

                //frameFit(timeline.object.getTime(), checkTimer(timeline.object.getTime()))
                setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())

                // set saved to false & update history
                setSaved(false)
                pushToHistory('trajectories', { item_type: 'status', action: 'modify' })

                //}

            }
        })

        // TRAJECTORY AND TIMELINE FITTED

        // range

        // change range from slider
        const changeRangeFit = (value) => {

            //console.log(value)

            // avoid decimals
            const r = [ Math.round(value[0]), Math.round(value[1]) ]

            setTrajectorySettingsPropFit(props.parentName, 'range', r)
            setControlFrames(r, 'currentTrajectoryRange')

            if(modelFitClip.value) fitFramesTimeline()

            //frameFit(timeline.object.getTime(), checkTimer(timeline.object.getTime()))
            setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())

            // set saved to false & update history
            clearTimeout(timeOutTC)
            timeOutTC = setTimeout(() => {
                setSaved(false)
                pushToHistory('trajectories', { item_type: 'range', action: 'modify' })
            }, globals.timeOutHistory)

        }
        const rangeFramesFit = computed({
            get: () => {
                const r = trajSettings.value.settingsFit.range
                if(r[0] === 0) r[0] = 1
                if(r[1] > maxRangeFit.value) r[1] = maxRangeFit.value
                return r
            },
            set: val => changeRangeFit(val)
        })

        // change range from input number
        const modifyRange = (e, t) => {

            let r = []

            if(t === 0) {
                r = [ e.value, rangeFramesFit.value[1] ]
            } else {
                r = [ rangeFramesFit.value[0], e.value ]
            }

            changeRangeFit(r)

        }

        // step

        // change step from input number
        const changeStepFit = (value) => {
            setTrajectorySettingsPropFit(props.parentName, 'step', value)

            if(modelFitClip.value) fitFramesTimeline()

            //frameFit(timeline.object.getTime(), checkTimer(timeline.object.getTime()))
            setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())

            // set saved to false & update history
            setSaved(false)
            pushToHistory('trajectories', { item_type: 'step', action: 'modify' })
        }
        const stepFrameFit = computed({
            get: () => trajSettings.value.settingsFit.step,
            set: val => changeStepFit(val)
        })
        
        // timeout

        // change step from input number
        const changeTimeoutFit = (value) => {
            setTrajectorySettingsPropFit(props.parentName, 'timeout', value)

            if(modelFitClip.value) fitFramesTimeline()

            //frameFit(timeline.object.getTime(), checkTimer(timeline.object.getTime()))
            setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())
            
            // set saved to false & update history
            setSaved(false)
            pushToHistory('trajectories', { item_type: 'timeout', action: 'modify' })
        }
        const timeoutFit = computed({
            get: () => trajSettings.value.settingsFit.timeout,
            set: val => changeTimeoutFit(val)
        })

        // direction

        // change direction from switch
        const changeDirectionFit = (value) => {
            setTrajectorySettingsPropFit(props.parentName, 'bounce', value)

            // set saved to false & update history
            setSaved(false)
            pushToHistory('trajectories', { item_type: 'bounce', action: 'modify' })

            //frameFit(timeline.object.getTime(), checkTimer(timeline.object.getTime()))
            setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())
        }
        const modelBounceFramesFit = computed({
            get: () => trajSettings.value.settingsFit.bounce,
            set: val => changeDirectionFit(val)
        })

        // fit

        const modelFitClip = computed({
            get: () => trajSettings.value.settingsFit.fit,
            set: val => {
                // switching it on when the clip cannot fit leaves it off, and changes nothing (fitFramesTimeline says why)
                if(val && !fitFramesTimeline()) return

                setTrajectorySettingsPropFit(props.parentName, 'fit', val)
                
                if(val) {
                    //frameFit(timeline.object.getTime(), checkTimer(timeline.object.getTime()))
                    setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())
                }

                // set saved to false & update history
                setSaved(false)
                pushToHistory('trajectories', { item_type: 'fit', action: 'modify' })
            }
        })

        // The clip takes the length the settings need (useTimeline.js fitToTimeline). When the next item is too close the
        // clip is left as it was, "Fit clip in timeline" goes off at once, and a notice says what is needed -- also when
        // a later change of range, step or timeout no longer fits. Resolves to whether it fitted.
        const seconds = (ms) => `${Math.round(ms / 10) / 100} s`
        const fitFramesTimeline = () => {
            const result = fitToTimeline(props.parentName, totalTrjMS.value)
            if(result.fitted) return true
            setTrajectorySettingsPropFit(props.parentName, 'fit', false)
            toast.add({
                severity: 'warn',
                summary: 'The clip cannot fit the trajectory',
                detail: `With these settings the trajectory needs <strong>${seconds(result.needed)}</strong>, but there is room for <strong>${seconds(Math.max(0, result.room))}</strong> from the start of the clip to the next item. Make room after the clip, shorten the range, raise the step or lower the timeout. <strong>Fit clip in timeline</strong> has been switched off.`,
                group: 'timeline',
                life: 15000
            })
            return false
        }

        // when changing pName (new properties, show / hide depending on modelPlayer value)
        watch(pName, (curr, prev) => {
            show.value = modelPlayer.value ? true : false
        })

        return {
            ...toRefs(tooltips),
            minPlayer, maxPlayer, minRange, maxRange, minRangeFit, maxRangeFit, totalTrjFrames, totalTrjMS,
            show,
            fitFrames,
            modelPlayer,
            //playing, playerFrames, togglePlayer,
            //rangeFrames,
            //stepFrame,
            //interpolationFrame, listInterpolations,
            //timeoutFrames,
            //modelLoopFrames,
            //modelBounceFrames,
            rangeFramesFit,
            modifyRange,
            stepFrameFit,
            timeoutFit,
            //modelLoopFramesFit,
            //iterationsFit,
            modelBounceFramesFit,
            modelFitClip
        }

    }
}
</script>

<style>
    .trajectory-controls {
        background: var(--dark-background);
        border-left: 7px solid #7c7c7c; 
    }
    .trajectory-controls p {
        text-align: left;
        font-size: 13px;
        margin: .25rem .25rem;
    }
    .trajectory-controls .p-inputtext { font-size:.75rem; padding:.2rem; background: var(--input-background); border-color: var(--common-grey); color: var(--input-color); }
    .main-trj-controls { 
        border-bottom: 1px solid var(--black-background);
        border-top: 3px solid #7c7c7c; 
        border-top-left-radius: 5px;
        border-top-right-radius: 5px;
    }
    .base-trj-controls {
        /*height: 50px;*/
        /*background: #1e1e1e;*/
        position: sticky;
        bottom:0;
        border-radius: 3px;
        /*border-top: 5px solid #b8b8b8;*/
        margin: 10px 3px 0 3px;
        -webkit-box-shadow: 0px -5px 2px 0px var(--trj-controls-shadow);
        -moz-box-shadow: 0px -5px 2px 0px var(--trj-controls-shadow);
        box-shadow: 0px -5px 2px 0px var(--trj-controls-shadow);
    }
    .bottom-trj-controls { 
        border-bottom-left-radius: 5px;
        border-bottom-right-radius: 5px;
    }
    /*.btn-player {
        margin: .2rem .5rem!important;
        padding: 0 0!important;
        width: 1.8rem!important;
        color: #fff!important;
        border-color: #fff!important;
    }*/
    .player-value { text-align:right; font-weight: 700; padding: 0.5rem 1.3rem!important; font-size: 15px;;}
    .block-trj .col-4, .block-trj .col-6, .block-trj .col-8, .block-trj .col-12 { padding-top:0; }
    .block-trj p { user-select: none;}
    .container-step-frame .p-inputnumber.p-component { height:1.5rem; }
    .container-step-frame .p-inputnumber-button-group .p-button.p-button-icon-only { width: 1.6rem; }
    .trj-menu { padding-bottom: 0!important; display: flex; justify-content:flex-end; padding-right: .5rem; }
    /*.col-8.trj-menu .repr-button {
        color: #fff!important;
        height: 2rem!important;
        width: 2rem!important;
        font-size: 12px;
        margin: 0.1rem 0 0 0;
        background: transparent;
        border-color: #fff!important;
    }*/
    .trj-menu .trj-button:hover { background: #4b584e!important;}
    .trj-menu .collapse-button {
        color: var(--light-grey)!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        /*margin: 0.1rem 0 0 0.6rem;*/
        background: transparent;
        border-color: #5050505f;
    }
    .trj-menu .collapse-button:hover { color:var(--light-text)!important; background: transparent!important; }
    /*.btn-fit-tml {
        font-size: .75rem!important;
        color:#6b9080!important;
        border-color: #fff!important;
        background: #fff!important;
    }*/
    .slider-traj-value { display: flex; justify-content: flex-end; padding-bottom: 0!important; margin-top: 0; }
    .slider-traj-input { width:2.8rem; height: 1rem; font-weight:700!important; background: transparent!important; border-color: transparent!important; padding: 0.1rem!important; }
    .p-inputtext.slider-traj-input:enabled:focus { box-shadow: 0 0 0 0.1rem rgba(119, 127, 136, 0.2);}
    #st-hyphen { margin-top: 0;}
</style>