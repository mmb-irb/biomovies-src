<template>
    <div id="axis-representation" v-if="rotationsEnabled" class="grid">
        <div class="col-12">
            <img :src="img_axis[currentAxis]" style="width:75%" />
        </div>
    </div>
    <div id="rotations" v-if="rotationsEnabled">
        <div class="grid">
            <div class="col-4 label-rot">
                <label>X axis rotation</label>
            </div>
            <div class="col-4 label-rot">
                <label>Y axis rotation</label>
            </div>
            <div class="col-4 label-rot">
                <label>Z axis rotation</label>
            </div>
        </div>
        <div class="grid">
            <div class="col-4">
                <InputNumber v-model="xaxis" inputId="x-rotation" class="axis-rotation" showButtons buttonLayout="horizontal" :step="1" :min="-180" :max="180"
        incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" suffix="º" @input="rotate('x', $event)" />
            </div>
            <div class="col-4">
                <InputNumber v-model="yaxis" inputId="x-rotation" class="axis-rotation" showButtons buttonLayout="horizontal" :step="1" :min="-180" :max="180"
        incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" suffix="º" @input="rotate('y', $event)" />
            </div>
            <div class="col-4">
                <InputNumber v-model="zaxis" inputId="x-rotation" class="axis-rotation" showButtons buttonLayout="horizontal" :step="1" :min="-180" :max="180"
        incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" suffix="º" @input="rotate('z', $event)" />
            </div>
        </div>
        <div class="grid">
            <div class="col-4 label-rot">
                <label>X axis translation</label>
            </div>
            <div class="col-4 label-rot">
                <label>Y axis translation</label>
            </div>
            <div class="col-4 label-rot">
                <label>Z axis translation</label>
            </div>
        </div>
        <div class="grid">
            <div class="col-4">
                <InputNumber v-model="xpos" inputId="x-translation" class="axis-rotation" showButtons buttonLayout="horizontal" :step=".1" 
        incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" suffix="Å" @input="translate('x', $event)" />
            </div>
            <div class="col-4">
                <InputNumber v-model="ypos" inputId="x-translation" class="axis-rotation" showButtons buttonLayout="horizontal" :step=".1" 
        incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" suffix="Å" @input="translate('y', $event)" />
            </div>
            <div class="col-4">
                <InputNumber v-model="zpos" inputId="x-translation" class="axis-rotation" showButtons buttonLayout="horizontal" :step=".1" 
        incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" suffix="Å" @input="translate('z', $event)" />
            </div>
        </div>
    </div>
</template>

<script>
import { computed, ref, watch } from 'vue'
import useFlags from '@/modules/common/useFlags'
import useStage from '@/modules/ngl/useStage'
import structureSettings from '@/modules/structure/structureSettings'
import mouseObserver from '@/modules/ngl/mouseObserver'
import structureHistory from '@/modules/structure/structureHistory'
import globals from '@/globals'
import axisImg from '@/assets/axis/axis.png'
import axisXImg from '@/assets/axis/axis_x.png'
import axisYImg from '@/assets/axis/axis_y.png'
import axisZImg from '@/assets/axis/axis_z.png'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            // useCameraActions, not molstar/mouseObserver.js -- see
            // Center.vue's own identical comment (same PrimeVue useToast()
            // crash class, found the same way).
            import('@/modules/molstar/useCameraActions')
        ]).then(([stageMod, cameraActionsMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            spinCamera: cameraActionsMod.default().spinCamera,
            translateCamera: cameraActionsMod.default().translateCamera
        }))
    }
    return molstarModulesPromise
}

export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { flags } = useFlags()
        const { getProperty, getKeyframe, setSaved } = structureSettings()
        const { getStage } = useStage()
        const { saveOrientation } = mouseObserver()
        const { pushToHistory } = structureHistory()
        const { useMolstarBackend } = useDevBackendFlag()

        const stage = getStage()

        const xaxis = ref(0)
        const yaxis = ref(0)
        const zaxis = ref(0)
        const xpos = ref(0)
        const ypos = ref(0)
        const zpos = ref(0)

        let old_vals_r = { x: 0, y: 0, z: 0 }
        let old_vals_t = { x: 0, y: 0, z: 0 }

        const rotationsEnabled = computed(() => flags.rotationsEnabled && getProperty('selectedKeyframe') && getKeyframe())
        const selKF = computed(() => getProperty('selectedKeyframe'))   
        const currKF = computed(() => getKeyframe())   

        let timeOutKFA

        const img_axis = {
            n: axisImg,
            x: axisXImg,
            y: axisYImg,
            z: axisZImg
        }
        const currentAxis = ref('n')

        ipcRenderer.on("full-screen", async (state) => {
            if(rotationsEnabled.value) {
                if(state) document.querySelector("#rotations").style.display = 'none';
                else document.querySelector("#rotations").style.display = 'block';
            }
        });

        const rotate = (id, e) => {

            currentAxis.value = id

            var diff = old_vals_r[id] > e.value ? -1 : 1

            let axis
            switch(id){
                case 'x': axis = [1,0,0];
                          break;
                case 'y': axis = [0,1,0];
                          break;
                case 'z': axis = [0,0,1];
                          break;
            }

            const angleRad = diff*(Math.PI / 180)
            if(useMolstarBackend.value) {
                getMolstarModules().then((m) => m.spinCamera(m.getMolstarStage(), axis, angleRad))
            } else {
                stage.viewerControls.spin(axis, angleRad)
                saveOrientation(stage.viewerControls.getOrientation())
            }

            old_vals_r[id] = e.value

            // set saved to false & update history
            clearTimeout(timeOutKFA)
            timeOutKFA = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'rotate', action: 'modify' })
            }, globals.timeOutHistory)

        }

        const translate = (id, e) => {

            currentAxis.value = id

            var diff = old_vals_t[id] > e.value ? -.1 : .1

            let position
            switch(id){
                case 'x': position = [-diff,0,0];
                          break;
                case 'y': position = [0,diff,0];
                          break;
                case 'z': position = [0,0,diff];
                          break;
            }

            if(useMolstarBackend.value) {
                getMolstarModules().then((m) => m.translateCamera(m.getMolstarStage(), position))
            } else {
                stage.viewerControls.translate(position)
                saveOrientation(stage.viewerControls.getOrientation())
            }

            old_vals_t[id] = e.value

            // set saved to false & update history
            clearTimeout(timeOutKFA)
            timeOutKFA = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'translate', action: 'modify' })
            }, globals.timeOutHistory)

        }

        watch(flags, (f, prevF) => {
            if(f.rotationsEnabled) {
                //console.log('I\'m being loaded again!!')
                xaxis.value = 0
                yaxis.value = 0
                zaxis.value = 0
                xpos.value = 0
                ypos.value = 0
                zpos.value = 0
                currentAxis.value = 'n'
                old_vals_r = { x: 0, y: 0, z: 0 }
                old_vals_t = { x: 0, y: 0, z: 0 }
            }
        })

        watch(selKF, (s, prevS) => {
            if(rotationsEnabled.value) {
                if((selKF.value && s && prevS && prevS.id !== s.id) || prevS === null || s === null) {
                    //console.log('I\'m being loaded again!!')
                    xaxis.value = 0
                    yaxis.value = 0
                    zaxis.value = 0
                    xpos.value = 0
                    ypos.value = 0
                    zpos.value = 0
                    currentAxis.value = 'n'
                    old_vals_r = { x: 0, y: 0, z: 0 }
                    old_vals_t = { x: 0, y: 0, z: 0 }
                }
            }
        })

        watch(currKF, (c, prevC) => {
            if(rotationsEnabled.value) {
                if((currKF.value && c && prevC && prevC.id !== c.id) || prevC === null || c === null) {
                    //console.log('I\'m being loaded again!!')
                    xaxis.value = 0
                    yaxis.value = 0
                    zaxis.value = 0
                    xpos.value = 0
                    ypos.value = 0
                    zpos.value = 0
                    currentAxis.value = 'n'
                    old_vals_r = { x: 0, y: 0, z: 0 }
                    old_vals_t = { x: 0, y: 0, z: 0 }
                }
            }
        })

        return { 
            rotationsEnabled,
            xaxis, yaxis, zaxis,
            xpos, ypos, zpos,
            img_axis, currentAxis,
            rotate, translate
        }      
        
    }
}
</script>

<style>
    #axis-representation {
        position: absolute;
        z-index: 2;
        left: 1%;
        bottom: calc(1.5% + 150px);
    }
    #rotations {
        position: absolute;
        z-index: 2;
        border-radius: 4px;
        left: 1%;
        bottom: 1.5%;
        background-color: rgba(181, 181, 181, 0.95);
        text-align: right;
        color: var(--light-text);
        padding: 10px 15px;
    }
    .label-rot { text-align: left; padding-bottom: 0!important;}

    .axis-rotation input { pointer-events: none; width: 45px; font-size: 13px; padding:0 .2rem; }
</style>