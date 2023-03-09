<template>
  <div id="rotations" v-if="rotationsEnabled">
    <div class="grid">
        <div class="col-4 label-rot">
            <label>X axis</label>
        </div>
        <div class="col-4 label-rot">
            <label>Y axis</label>
        </div>
        <div class="col-4 label-rot">
            <label>Z axis</label>
        </div>
    </div>
    <div class="grid">
        <div class="col-4">
            <InputNumber v-model="xaxis" inputId="x-rotation" class="axis-rotation" showButtons buttonLayout="horizontal" :step="1" :min="-180" :max="180"
       incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" @input="changeSize('x', $event)" />
        </div>
        <div class="col-4">
            <InputNumber v-model="yaxis" inputId="x-rotation" class="axis-rotation" showButtons buttonLayout="horizontal" :step="1" :min="-180" :max="180"
       incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" @input="changeSize('y', $event)" />
        </div>
        <div class="col-4">
            <InputNumber v-model="zaxis" inputId="x-rotation" class="axis-rotation" showButtons buttonLayout="horizontal" :step="1" :min="-180" :max="180"
       incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" @input="changeSize('z', $event)" />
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
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { flags } = useFlags()
        const { getProperty } = structureSettings()
        const { getStage } = useStage()
        const { saveOrientation } = mouseObserver()

        const stage = getStage()

        const xaxis = ref(0)
        const yaxis = ref(0)
        const zaxis = ref(0)

        const rotationsEnabled = computed(() => flags.rotationsEnabled && getProperty('selectedKeyframe'))
        const currKF = computed(() => getProperty('selectedKeyframe'))   

        ipcRenderer.on("full-screen", async (state) => {
            if(rotationsEnabled.value) {
                if(state) document.querySelector("#rotations").style.display = 'none';
                else document.querySelector("#rotations").style.display = 'block';
            }
        });

        const changeSize = (id, e) => {
        
            let axis
            switch(id){
                case 'x': axis = [1,0,0];
                          break;
                case 'y': axis = [0,1,0];
                          break;
                case 'z': axis = [0,0,1];
                          break;
            }

            stage.viewerControls.spin(axis, (Math.PI / 180))
            saveOrientation(stage.viewerControls.getOrientation())

        }

        watch(flags, (f, prevF) => {
            if(f.rotationsEnabled) {
                console.log('I\'m being loaded again!!')
                xaxis.value = 0
                yaxis.value = 0
                zaxis.value = 0
            }
        })

        watch(currKF, (c, prevC) => {
            //if(currKF.value && c && prevC) console.log(c.id, prevC.id)
            if(rotationsEnabled.value) {
                if((currKF.value && c && prevC && prevC.id !== c.id) || prevC === null || c === null) {
                    console.log('I\'m being loaded again!!')
                    xaxis.value = 0
                    yaxis.value = 0
                    zaxis.value = 0
                }
            }
        })


        return { 
            rotationsEnabled,
            xaxis, yaxis, zaxis,
            changeSize
        }      
        
    }
}
</script>

<style>
    #rotations {
        position: absolute;
        z-index: 2;
        border-radius: 4px;
        left: 1%;
        bottom: 1.5%;
        background-color: rgba(170,182,177,0.95);
        text-align: right;
        color: #fff;
        padding: 10px 15px;
    }
    .label-rot { text-align: left; padding-bottom: 0!important;}

    .axis-rotation input { pointer-events: none; width: 45px; }
</style>