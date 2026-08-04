import { computed, watch } from 'vue'
import globals from '@/globals'
import useMeasurements from '@/modules/structure/useMeasurements'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'

// shared editor logic for DistancesList.vue / AnglesList.vue: both lists edit a
// measurement's label size/color/background and propagate the change to any
// transition clone, differing only in storage key, path segment, and atom count.
export default function useMeasurementEditor(config) {
    // config: { key: 'distances'|'angles', pathSegment: 'dist'|'angle', atomProp: 'atomPair'|'atomTriple',
    //           atomCount: 2|3, sizeMin: number, sizeMax: number, historyItemType: string }

    const { getStage } = useStage()
    const { getMeasurements, updateMeasurements, deleteMeasurement, updatePropsMeasurement } = useMeasurements()
    const { currentRepresentationName } = useRepresentations()
    const { removeMeasurementFromClip, checkTransAndDelDist, checkTransAndModifyDist, updateDistance } = structureStorage()
    const { setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const stage = getStage()
    const currReprName = computed(() => currentRepresentationName.value)
    let items = getMeasurements(config.key, 'clip')
    const list = computed(() => getMeasurements(config.key, 'clip').filter(item => item.repr === currReprName.value))
    let timeOut

    const propKey = (id) => `${currReprName.value}.${config.pathSegment}.${id}`

    const atomProps = (ap) => ({ [config.atomProp]: [ap.slice(0, config.atomCount)] })

    const scheduleHistoryPush = () => {
        clearTimeout(timeOut)
        timeOut = setTimeout(() => {
            setSaved(false)
            pushToHistory('stage', { item_type: config.historyItemType, action: 'modify' })
        }, globals.timeOutHistory)
    }

    /* LABEL SIZE */

    const changeSize = (id, e) => {
        let val = e.value
        if(val < config.sizeMin) val = config.sizeMin
        if(val > config.sizeMax) val = config.sizeMax
        // update items
        const its = getMeasurements(config.key)
        its.filter(item => item.id === id)[0].size = val
        // get atom selection (NGL trick)
        const ap = its.filter(item => item.id === id)[0].sele
        // update size
        updatePropsMeasurement(stage, propKey(id), { ...atomProps(ap), labelSize: val })
        updateMeasurements(config.key, its)
        updateDistance(currReprName.value, propKey(id), 'labelSize', val)
        // check if associated transition
        const trans = checkTransAndModifyDist(currReprName.value, propKey(id), 'labelSize', val)
        if(trans.in) {
            var id_in = trans.in.match(globals.timeline.mt_regex)[3]
            let its_in = getMeasurements(config.key)
            its_in.filter(item => item.id === id_in)[0].size = val
            updateMeasurements(config.key, its_in)
            updatePropsMeasurement(stage, trans.in, { ...atomProps(ap), labelSize: val })
        }
        if(trans.out) {
            var id_out = trans.out.match(globals.timeline.mt_regex)[3]
            let its_out = getMeasurements(config.key)
            its_out.filter(item => item.id === id_out)[0].size = val
            updateMeasurements(config.key, its_out)
            updatePropsMeasurement(stage, trans.out, { ...atomProps(ap), labelSize: val })
        }

        scheduleHistoryPush()
    }

    /* COLOR */

    let currentIndex = null

    const colors = computed({
        get: () => {
            const c = []
            for(const d of list.value) {
                c.push({ id: d.id, color: d.color })
            }
            return c
        },
        set: val => console.log(val)
    })

    const changeBackground = (color) => {
        const id = currentIndex
        const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
        // update items
        const its = getMeasurements(config.key)
        its.filter(item => item.id === id)[0].color = nc
        // get atom selection (NGL trick)
        const ap = its.filter(item => item.id === id)[0].sele
        // update color
        updatePropsMeasurement(stage, propKey(id), { ...atomProps(ap), labelBackgroundColor: nc, labelBorderColor: nc, color: nc })
        updateMeasurements(config.key, its)
        updateDistance(currReprName.value, propKey(id), 'labelBackgroundColor', nc)
        updateDistance(currReprName.value, propKey(id), 'labelBorderColor', nc)
        updateDistance(currReprName.value, propKey(id), 'color', nc)
        // check if associated transition
        checkTransAndModifyDist(currReprName.value, propKey(id), 'labelBackgroundColor', nc)
        checkTransAndModifyDist(currReprName.value, propKey(id), 'labelBorderColor', nc)
        const trans = checkTransAndModifyDist(currReprName.value, propKey(id), 'color', nc)
        if(trans.in) {
            var id_in = trans.in.match(globals.timeline.mt_regex)[3]
            let its_in = getMeasurements(config.key)
            its_in.filter(item => item.id === id_in)[0].color = nc
            updateMeasurements(config.key, its_in)
            updatePropsMeasurement(stage, trans.in, { ...atomProps(ap), labelBackgroundColor: nc, labelBorderColor: nc, color: nc })
        }
        if(trans.out) {
            var id_out = trans.out.match(globals.timeline.mt_regex)[3]
            let its_out = getMeasurements(config.key)
            its_out.filter(item => item.id === id_out)[0].color = nc
            updateMeasurements(config.key, its_out)
            updatePropsMeasurement(stage, trans.out, { ...atomProps(ap), labelBackgroundColor: nc, labelBorderColor: nc, color: nc })
        }

        scheduleHistoryPush()
    }

    const clickPicker = (id) => {
        currentIndex = id
    }

    /* REMOVE */

    const removeMeasurement = (id) => {
        items = items.filter(item => item.id !== id)
        deleteMeasurement(stage, propKey(id))
        currentIndex = null
        removeMeasurementFromClip(currReprName.value, propKey(id))
        updateMeasurements(config.key, items)

        // check if associated transition
        const trans = checkTransAndDelDist(currReprName.value, propKey(id))
        if(trans.in) {
            var id_in = trans.in.match(globals.timeline.mt_regex)[3]
            deleteMeasurement(stage, trans.in)
            items = items.filter(item => item.id !== id_in)
            updateMeasurements(config.key, items)
        }
        if(trans.out) {
            var id_out = trans.out.match(globals.timeline.mt_regex)[3]
            deleteMeasurement(stage, trans.out)
            items = items.filter(item => item.id !== id_out)
            updateMeasurements(config.key, items)
        }

        // set saved to false & update history
        setSaved(false)
        pushToHistory('stage', { item_type: config.historyItemType, action: 'modify' })
    }

    /* WATCHERS */

    watch(colors, (newValues) => {
        if(currentIndex !== null) changeBackground(newValues.filter(item => item.id === currentIndex)[0].color)
    })

    return {
        list,
        changeSize,
        colors,
        clickPicker,
        removeMeasurement
    }
}
