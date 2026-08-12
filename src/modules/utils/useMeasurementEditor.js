import { computed, watch } from 'vue'
import globals from '@/globals'
import useMeasurements from '@/modules/structure/useMeasurements'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
// Phase 7e-i: backend-resolution seam for measurement editing, the same dev-only
// flag pattern representations/useRepresentations.js and commonRepresentations.js
// already established (7c-iii). Lazily loaded, not statically imported, for the
// same reason commonRepresentations.js's own getMolstarModules() is lazy -- this
// composable is imported unconditionally by DistancesList.vue/AnglesList.vue, and
// every molstar/* module transitively pulls in the real `molstar` package.
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useMeasurements'),
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useStage')
        ]).then(([measurementsMod, entityRefsMod, stageMod]) => ({
            ...measurementsMod.default(),
            translateMeasurementProps: measurementsMod.translateMeasurementProps,
            getMolstarRef: entityRefsMod.default().getRef,
            removeMolstarRef: entityRefsMod.default().removeRef,
            getMolstarStage: stageMod.default().getStage
        }))
    }
    return molstarModulesPromise
}

// molstar/useMeasurements.js's translateMeasurementProps needs to know whether
// it's translating a distance or an angle -- the LINE/shape color param it maps
// `color` onto differs by kind (`linesColor` vs `color`, see its own comment).
// `config.key` is 'distances'/'angles' (matches structureStorage.js's
// getMeasurements own key convention); this mirrors that module's own
// `k === 'distances' ? 'dist' : 'angle'` derivation.
const MEASUREMENT_KIND_BY_KEY = { distances: 'dist', angles: 'angle' }

// shared editor logic for DistancesList.vue / AnglesList.vue: both lists edit a
// measurement's label size/color/background and propagate the change to any
// transition clone, differing only in storage key, path segment, and atom count.
export default function useMeasurementEditor(config) {
    // config: { key: 'distances'|'angles', pathSegment: 'dist'|'angle', atomProp: 'atomPair'|'atomTriple',
    //           atomCount: 2|3, sizeMin: number, sizeMax: number, historyItemType: string }

    const measurementKind = MEASUREMENT_KIND_BY_KEY[config.key]
    const { getStage } = useStage()
    const { deleteMeasurement, updatePropsMeasurement } = useMeasurements()
    const { currentRepresentationName } = useRepresentations()
    const { getMeasurements, removeMeasurementFromClip, checkTransAndDelDist, checkTransAndModifyDist, updateDistance } = structureStorage()
    const { setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { useMolstarBackend } = useDevBackendFlag()

    const stage = getStage()
    const currReprName = computed(() => currentRepresentationName.value)
    const list = computed(() => getMeasurements(config.key, 'clip').filter(item => item.repr === currReprName.value))
    let timeOut

    // Phase 7e-i: applies an already-Molstar-shaped props object (built via
    // translateMeasurementProps) to the live Molstar representation registered
    // under `id`. Warns and no-ops rather than throwing when nothing is registered
    // yet.
    const applyMolstarMeasurementProps = (id, nglProps) => {
        getMolstarModules().then(async (m) => {
            const ref = m.getMolstarRef(id)
            if(!ref) {
                console.warn(`No Molstar representation registered for measurement "${id}" yet -- skipping live update`)
                return
            }
            await m.updateMeasurement(m.getMolstarStage(), ref, m.translateMeasurementProps(nglProps, measurementKind))
        })
    }

    // Phase 7g-iii follow-up: found by the user's own manual testing -- every
    // Molstar-branch call site below used to call applyMolstarMeasurementProps(id, ...)
    // alone, never mirroring the edit onto trans.in/trans.out the way the NGL
    // branch's own propagateToClone(trans, ...) already does (the "deliberately
    // does NOT mirror into a transition clone" reasoning above no longer applies --
    // that was true before 7g-i/7g-ii gave Molstar a real clip/transition system).
    // checkTransAndModifyDist (called before this, same as the NGL branch) already
    // wrote the SAME property change into each clone's own storage entry, so this
    // just needs to re-apply the same nglProps to each clone id too.
    const applyMolstarMeasurementPropsWithClones = (id, trans, nglProps) => {
        for(const target of [id, trans.in, trans.out].filter(Boolean)) applyMolstarMeasurementProps(target, nglProps)
    }

    const atomProps = (ap) => ({ [config.atomProp]: [ap.slice(0, config.atomCount)] })

    // mirrors a change onto a transition clone: for each of trans.in/trans.out
    // present, applies the matching NGL props built by `buildProps`.
    const propagateToClone = (trans, buildProps) => {
        for(const transKey of [trans.in, trans.out].filter(Boolean)) {
            updatePropsMeasurement(stage, transKey, buildProps())
        }
    }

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

        updateDistance(currReprName.value, id, 'labelSize', val)
        // check if associated transition -- writes the same change into each
        // clone's own storage entry too, consumed below for both backends
        const trans = checkTransAndModifyDist(currReprName.value, id, 'labelSize', val)

        if(useMolstarBackend.value) {
            applyMolstarMeasurementPropsWithClones(id, trans, { labelSize: val })
            scheduleHistoryPush()
            return
        }

        // get atom selection (NGL trick)
        const ap = getMeasurements(config.key).filter(item => item.id === id)[0].sele
        // update size
        updatePropsMeasurement(stage, id, { ...atomProps(ap), labelSize: val })
        propagateToClone(trans, () => ({ ...atomProps(ap), labelSize: val }))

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

        updateDistance(currReprName.value, id, 'labelBackgroundColor', nc)
        updateDistance(currReprName.value, id, 'labelBorderColor', nc)
        updateDistance(currReprName.value, id, 'color', nc)
        // check if associated transition -- writes the same change into each
        // clone's own storage entry too, consumed below for both backends
        checkTransAndModifyDist(currReprName.value, id, 'labelBackgroundColor', nc)
        checkTransAndModifyDist(currReprName.value, id, 'labelBorderColor', nc)
        const trans = checkTransAndModifyDist(currReprName.value, id, 'color', nc)

        if(useMolstarBackend.value) {
            applyMolstarMeasurementPropsWithClones(id, trans, { labelBackgroundColor: nc, labelBorderColor: nc, color: nc })
            scheduleHistoryPush()
            return
        }

        // get atom selection (NGL trick)
        const ap = getMeasurements(config.key).filter(item => item.id === id)[0].sele
        // update color
        updatePropsMeasurement(stage, id, { ...atomProps(ap), labelBackgroundColor: nc, labelBorderColor: nc, color: nc })
        propagateToClone(trans, () => ({ ...atomProps(ap), labelBackgroundColor: nc, labelBorderColor: nc, color: nc }))

        scheduleHistoryPush()
    }

    const clickPicker = (id) => {
        currentIndex = id
    }

    /* REMOVE */

    const removeMeasurement = (id) => {
        currentIndex = null
        removeMeasurementFromClip(currReprName.value, id)
        const trans = checkTransAndDelDist(currReprName.value, id)

        if(useMolstarBackend.value) {
            // Phase 7g-iii follow-up: mirrors the NGL branch's own trans.in/
            // trans.out removal below -- used to only ever remove `id` itself,
            // leaking each clone's own live Molstar node.
            getMolstarModules().then(async (m) => {
                for(const target of [id, trans.in, trans.out].filter(Boolean)) {
                    const ref = m.getMolstarRef(target)
                    if(!ref) {
                        console.warn(`No Molstar representation registered for measurement "${target}" yet -- skipping live removal`)
                        continue
                    }
                    await m.removeMeasurement(m.getMolstarStage(), ref)
                    m.removeMolstarRef(target)
                }
            })
        } else {
            deleteMeasurement(stage, id)
            if(trans.in) deleteMeasurement(stage, trans.in)
            if(trans.out) deleteMeasurement(stage, trans.out)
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
