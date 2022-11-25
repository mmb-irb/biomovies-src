<template>
    <p v-if="anglesList.length > 0" class="margin-bottom-30">The list below shows all the angles found in the current clip. You can remove them and modify size and color.
        If <strong>only the lines</strong> are needed (<strong>without label</strong>), please set <strong>0 as Label size</strong>.
        To create a new one, <strong>
        you must press ctrl key and click on three atoms with the mouse right button</strong>.
    </p>
    <p v-else class="margin-bottom-30">There are no angles in the current clip. To create a new one, <strong>
        you must press ctrl key and click on three atoms with the mouse right button</strong>.
    </p>

    <div v-if="anglesList.length > 0" class="measurements-list">
        <div class="grid margin-bottom-10 bold">
            <div class="col-6"> Atom triple </div>
            <div class="col-2"> Angle </div>
            <div class="col-2"> Label size </div>
            <div class="col-1"> Color </div>
            <div class="col-1">  </div>
        </div>
        <div v-for="(item, index) in anglesList" :key="item.id" :class="'grid ' + ((index % 2 === 0) ? 'even-line' : 'odd-line')">
            <div class="col-6" style="padding-top:1rem">
                {{ item.sele[0] }} <i class="fas fa-long-arrow-alt-left" ></i> {{ item.sele[1] }} <i class="fas fa-long-arrow-alt-right" ></i> {{ item.sele[2] }}
            </div>
            <div class="col-2" style="padding-top:1rem">
                {{ item.angle }}°
            </div>
            <div class="col-2">
                <InputNumber v-model="item.size" @input="changeSize(item.id, $event)" showButtons :step="1" :min="0" :max="10" inputStyle="width:100%" />
            </div>
            <div class="col-1" style="padding-top:.8rem">
                <ColorPicker v-model="item.color" class="custom-panel" @click="clickPicker(item.id)" />
            </div>
            <div class="col-1" style="padding-top:1rem">
                <Button 
                    icon="far fa-trash-alt" 
                    class="button-rounded button-outlined repr-button" 
                    @click="removeMeasurement(item.id)"/>
            </div>
        </div>
    </div>
</template>

<script>
import { computed, watch } from 'vue'
import useMeasurements from '@/modules/structure/useMeasurements'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'

export default {
    setup() {

        const { getStage } = useStage()
        const { getMeasurements, updateMeasurements } = useMeasurements()
        const { currentRepresentationName } = useRepresentations()
        
        const stage = getStage()
        const currReprName = computed(() => currentRepresentationName.value)
        const angles = getMeasurements('angles')
        const anglesList = computed(() => getMeasurements('angles').filter(item => item.repr === currReprName.value))

        console.log(anglesList.value)

        /* LABEL SIZE */

        const changeSize = (id, e) => {
            // update angles
            anglesList.value.filter(item => item.id === id)[0].size = e.value
            angles.filter(item => item.repr === currReprName.value)[0].atomPairs = anglesList.value
            // get atom pair (NGL trick)
            const ap = anglesList.value.filter(item => item.id === id)[0].sele
            // update size
            for(const item of stage.getRepresentationsByName(`${currReprName.value}.angle.${id}`).list) {
                item.setParameters( { atomPair: [ [ap[0], ap[1]] ], labelSize: e.value } )
            }
            updateMeasurements('angles', angles)
        }

        /* COLOR */

        let currentIndex = null

        const colors = computed({
            get: () => {
                const c = []
                for(const d of anglesList.value) {
                    c.push({ id: d.id, color: d.color})
                }
                return c
            },
            set: val => console.log(val)
        })

        const changeBackground = (color) => {
            //console.log(currentIndex, `#${color}`)
            const id = currentIndex
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            // update angles
            anglesList.value.filter(item => item.id === id)[0].color = nc
            angles.filter(item => item.repr === currReprName.value)[0].atomPairs = anglesList.value
            // get atom pair (NGL trick)
            const ap = anglesList.value.filter(item => item.id === id)[0].sele
            // update size
            for(const item of stage.getRepresentationsByName(`${currReprName.value}.angle.${id}`).list) {
                item.setParameters( { atomTriple: [ [ap[0], ap[1], ap[2]] ], labelBackgroundColor: nc, labelBorderColor: nc, color: nc } )
            }
            updateMeasurements('angles', angles)
        }

        const clickPicker = (id) => {
            currentIndex = id
        }

        /* REMOVE */

        const removeMeasurement = (id) => {
            const dl = anglesList.value.filter(item => item.id !== id)
            angles.filter(item => item.repr === currReprName.value)[0].atomTriples = dl
            for(const item of stage.getRepresentationsByName(`${currReprName.value}.angle.${id}`).list) {
                item.parent.removeRepresentation(item)
            }
            const newangl = angles.filter(item => item.id !== id)
            currentIndex = null
            updateMeasurements('angles', newangl)

        }

        /* WATCHERS */

        watch(colors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeBackground(newValues.filter(item => item.id === currentIndex)[0].color)
        })


        return { 
            anglesList, 
            changeSize,
            colors, clickPicker,
            removeMeasurement 
        }
    }

}
</script>

<style>

</style>