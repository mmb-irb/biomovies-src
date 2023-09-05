<template>
    <p v-if="distancesList.length > 0" class="margin-bottom-30">The list below shows all the distances found in the current clip. You can remove them and modify size and color. 
        If <strong>only</strong> a <strong>distance</strong> is needed (<strong>without label</strong>), please set <strong>0 as Label size</strong>. To create a new one, <strong>
        you must click on two atoms with the mouse left button</strong>.
    </p>
    <p v-else class="margin-bottom-30">There are no distances in the current clip. To create a new one, <strong>
        you must click on two atoms with the mouse left button</strong>.
    </p>

    <div v-if="distancesList.length > 0" class="measurements-list">
        <div class="grid margin-bottom-10 bold">
            <div class="col-6 dialog-table-header"> Atom pair </div>
            <div class="col-2 dialog-table-header"> Distance </div>
            <div class="col-2 dialog-table-header"> Label size </div>
            <div class="col-1 dialog-table-header"> Color </div>
            <div class="col-1 dialog-table-header">  </div>
        </div>
        <div v-for="(item, index) in distancesList" :key="item.id" :class="'grid ' + ((index % 2 === 0) ? 'even-line' : 'odd-line')">
            <div class="col-6" style="font-size:.875rem; padding-top:.6rem; user-select:none; color:#eee; ">
                {{ item.sele[0] }} <i class="fas fa-long-arrow-alt-right"></i> {{ item.sele[1] }}
            </div>
            <div class="col-2" style="font-size:.875rem; padding-top:.6rem; user-select:none; color:#eee; ">
                {{ item.dist }} Å
            </div>
            <div class="col-2">
                <InputNumber inputId="distance-size" v-model="item.size" @input="changeSize(item.id, $event)" showButtons :step="1" :min="0" :max="10" inputStyle="width:100%" />
            </div>
            <div class="col-1" style="padding-top:.5rem">
                <ColorPicker v-model="item.color" class="custom-panel" @click="clickPicker(item.id)" />
            </div>
            <div class="col-1" style="">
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
import globals from '@/globals'
import useMeasurements from '@/modules/structure/useMeasurements'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
export default {
    setup() {

        const { getStage } = useStage()
        const { getMeasurements, updateMeasurements, deleteMeasurement, updatePropsMeasurement } = useMeasurements()
        const { currentRepresentationName } = useRepresentations()
        const { removeMeasurementFromClip, checkTransAndDelDist, checkTransAndModifyDist, updateDistance } = structureStorage()
        const { setSaved } = structureSettings()
        const { pushToHistory } = structureHistory()
        
        const stage = getStage()
        const currReprName = computed(() => currentRepresentationName.value)
        let distances = getMeasurements('distances', 'clip')
        const distancesList = computed(() => getMeasurements('distances', 'clip').filter(item => item.repr === currReprName.value))
        let timeOutDst

        /* LABEL SIZE */

        const changeSize = (id, e) => {
            //check min / max
            let val = e.value
            /*if(val < 0) val = 0
            if(val > 10) val = 10*/
            // update distances
            const dsts = getMeasurements('distances')
            dsts.filter(item => item.id === id)[0].size = val
            // get atom pair (NGL trick)
            const ap = dsts.filter(item => item.id === id)[0].sele
            // update size
            updatePropsMeasurement(stage, `${currReprName.value}.dist.${id}`, { atomPair: [ [ap[0], ap[1]] ], labelSize: val } )
            updateMeasurements('distances', dsts)
            updateDistance(currReprName.value, `${currReprName.value}.dist.${id}`, 'labelSize', val)
            // check if associated transition
            const trans = checkTransAndModifyDist(currReprName.value, `${currReprName.value}.dist.${id}`, 'labelSize', val)
            if(trans.in) {
                var id_in = trans.in.match(globals.timeline.mt_regex)[3]
                let dsts_in = getMeasurements('distances')
                dsts_in.filter(item => item.id === id_in)[0].size = val
                updateMeasurements('distances', dsts_in)
                updatePropsMeasurement(stage, trans.in, { atomPair: [ [ap[0], ap[1]] ], labelSize: val } )
            }
            if(trans.out) {
                var id_out = trans.out.match(globals.timeline.mt_regex)[3]
                let dsts_out = getMeasurements('distances')
                dsts_out.filter(item => item.id === id_out)[0].size = val
                updateMeasurements('distances', dsts_out)
                updatePropsMeasurement(stage, trans.out, { atomPair: [ [ap[0], ap[1]] ], labelSize: val } )
            }

            // set saved to false & update history
            clearTimeout(timeOutDst)
            timeOutDst = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'dist', action: 'modify' })
            }, globals.timeOutHistory)
        }

        /* COLOR */

        let currentIndex = null

        const colors = computed({
            get: () => {
                const c = []
                for(const d of distancesList.value) {
                    c.push({ id: d.id, color: d.color})
                }
                return c
            },
            set: val => console.log(val)
        })

        const changeBackground = (color) => {
            const id = currentIndex
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            // update distances
            const dsts = getMeasurements('distances')
            dsts.filter(item => item.id === id)[0].color = nc
            // get atom pair (NGL trick)
            const ap = dsts.filter(item => item.id === id)[0].sele
            // update size
            updatePropsMeasurement(stage, `${currReprName.value}.dist.${id}`, { atomPair: [ [ap[0], ap[1]] ], labelBackgroundColor: nc, labelBorderColor: nc, color: nc } )
            updateMeasurements('distances', dsts)
            updateDistance(currReprName.value, `${currReprName.value}.dist.${id}`, 'labelBackgroundColor', nc)
            updateDistance(currReprName.value, `${currReprName.value}.dist.${id}`, 'labelBorderColor', nc)
            updateDistance(currReprName.value, `${currReprName.value}.dist.${id}`, 'color', nc)
            // check if associated transition
            checkTransAndModifyDist(currReprName.value, `${currReprName.value}.dist.${id}`, 'labelBackgroundColor', nc)
            checkTransAndModifyDist(currReprName.value, `${currReprName.value}.dist.${id}`, 'labelBorderColor', nc)
            const trans = checkTransAndModifyDist(currReprName.value, `${currReprName.value}.dist.${id}`, 'color', nc)
            //console.log(trans)
            if(trans.in) {
                var id_in = trans.in.match(globals.timeline.mt_regex)[3]
                let dsts_in = getMeasurements('distances')
                dsts_in.filter(item => item.id === id_in)[0].color = nc
                updateMeasurements('distances', dsts_in)
                updatePropsMeasurement(stage, trans.in, { atomPair: [ [ap[0], ap[1]] ], labelBackgroundColor: nc, labelBorderColor: nc, color: nc } )
            }
            if(trans.out) {
                var id_out = trans.out.match(globals.timeline.mt_regex)[3]
                let dsts_out = getMeasurements('distances')
                dsts_out.filter(item => item.id === id_out)[0].color = nc
                updateMeasurements('distances', dsts_out)
                updatePropsMeasurement(stage, trans.out, { atomPair: [ [ap[0], ap[1]] ], labelBackgroundColor: nc, labelBorderColor: nc, color: nc } )
            }

            // set saved to false & update history
            clearTimeout(timeOutDst)
            timeOutDst = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'dist', action: 'modify' })
            }, globals.timeOutHistory)
        }

        const clickPicker = (id) => {
            currentIndex = id
        }

        /* REMOVE */

        const removeMeasurement = (id) => {
            distances = distances.filter(item => item.id !== id)
            deleteMeasurement(stage, `${currReprName.value}.dist.${id}`)
            currentIndex = null
            removeMeasurementFromClip(currReprName.value, `${currReprName.value}.dist.${id}`)
            updateMeasurements('distances', distances)

            // check if associated transition
            const trans = checkTransAndDelDist(currReprName.value, `${currReprName.value}.dist.${id}`)
            if(trans.in) {
                var id_in = trans.in.match(globals.timeline.mt_regex)[3]
                deleteMeasurement(stage, trans.in)
                distances = distances.filter(item => item.id !== id_in)
                updateMeasurements('distances', distances)
            }
            if(trans.out) {
                var id_out = trans.out.match(globals.timeline.mt_regex)[3]
                deleteMeasurement(stage, trans.out)
                distances = distances.filter(item => item.id !== id_out)
                updateMeasurements('distances', distances)
            }

            // set saved to false & update history
            setSaved(false)
            pushToHistory('stage', { item_type: 'dist', action: 'modify' })
        }

        /* WATCHERS */

        watch(colors, (newValues, prevValues) => {           
            if( currentIndex !== null ) changeBackground(newValues.filter(item => item.id === currentIndex)[0].color)
        })

        return { 
            distancesList, 
            changeSize,
            colors, clickPicker,
            removeMeasurement 
        }
    }

}
</script>

<style>
    .custom-panel .p-colorpicker-overlay-panel { 
        transform-origin: right bottom!important; 
        top: auto!important; 
        left:auto!important; 
        bottom: 32px!important; 
        right: 0px!important; 
    }
    #distance-size.p-inputtext.p-component.p-inputnumber-input { pointer-events: none; }
</style>