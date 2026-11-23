import { computed, watch } from 'vue'
import globals from '@/globals'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
// The changes themselves are molstar/labelsAndMeasurements.js's (shared with the Alt-clicks and the editor's commands),
// loaded lazily, not statically imported: this composable is imported unconditionally by DistancesList.vue/
// AnglesList.vue, and every molstar/* module transitively pulls in the real `molstar` package.
let coresPromise = null
const getCores = () => coresPromise || (coresPromise = import('@/modules/molstar/labelsAndMeasurements'))

// shared editor logic for DistancesList.vue / AnglesList.vue: both lists edit a
// measurement's label size/color/background and propagate the change to any
// transition clone, differing only in storage key, path segment, and atom count.
export default function useMeasurementEditor(config) {
    // config: { key: 'distances'|'angles', pathSegment: 'dist'|'angle', atomProp: 'atomPair'|'atomTriple',
    //           atomCount: 2|3, sizeMin: number, sizeMax: number, historyItemType: string }

    const { currentRepresentationName } = useRepresentations()
    const { getMeasurements } = structureStorage()
    const { setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const currReprName = computed(() => currentRepresentationName.value)
    const list = computed(() => getMeasurements(config.key, 'clip').filter(item => item.repr === currReprName.value))
    let timeOut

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
        const clip = currReprName.value
        // in its copies in the clip's transitions too (labelsAndMeasurements.js changeMeasurement)
        getCores().then(c => c.changeMeasurement(clip, id, { labelSize: val }))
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
        const clip = currReprName.value
        // the line's and the value's background (labelsAndMeasurements.js changeMeasurement), in its copies too
        getCores().then(c => c.changeMeasurement(clip, id, { color: nc }))
        scheduleHistoryPush()
    }

    const clickPicker = (id) => {
        currentIndex = id
    }

    /* TRANSITIONS */

    // whether it fades in the clip's transitions and fades (unchecked: shown only while its clip is;
    // transitions/stillAnnotations.js); one undo step at once
    const changeTransitions = (id, on) => {
        const clip = currReprName.value
        getCores().then(c => c.changeMeasurement(clip, id, { transitions: on ? undefined : false })).then(() => {
            setSaved(false)
            pushToHistory('stage', { item_type: config.historyItemType, action: 'modify' })
        })
    }

    /* REMOVE */

    const removeMeasurement = (id) => {
        currentIndex = null
        const clip = currReprName.value
        getCores().then(c => {
            // the storage changes at once (removeMeasurementEverywhere, before it waits for Mol*): the step has it
            c.removeMeasurementEverywhere(clip, id)
            setSaved(false)
            pushToHistory('stage', { item_type: config.historyItemType, action: 'modify' })
        })
    }

    /* WATCHERS */

    watch(colors, (newValues) => {
        if(currentIndex !== null) changeBackground(newValues.filter(item => item.id === currentIndex)[0].color)
    })

    return {
        list,
        changeSize,
        changeTransitions,
        colors,
        clickPicker,
        removeMeasurement
    }
}
