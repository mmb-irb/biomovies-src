import { reactive } from 'vue'
import useEntityRefs from '@/modules/ngl/useEntityRefs'

const measurements = reactive({
    distances: [],
    angles: []
})

export default function useMeasurements() {

    const { registerRef } = useEntityRefs()

    const setMeasurements = (m) => {
        measurements.distances = m.distances
        measurements.angles = m.angles
    }

    const getMeasurements = (k, type = null) => {
        if(type !== null)
            return measurements[k].filter(item => item.type === type)
        else 
            return measurements[k]
    }

    const cloneMeasurement = (k, clip, old_id, new_id, type) => {
        var oldm = measurements[k].filter(item => item.id === old_id)[0]
        const newM = {
            id: new_id,
            repr: clip,
            sele: oldm.sele,
            //dist: oldm.dist,
            color: oldm.color,
            type: type,
            size: oldm.size
        }
        if(k === 'distances') newM.dist = oldm.dist
        else newM.angle = oldm.angle

        measurements[k].push(newM)
    }

    const addMeasurement = (k, v) => {
        measurements[k].push(v)
    }

    const updateMeasurements = (k, v) => {
        measurements[k] = v
    }

    const createDistance = (ap, component, repr) => {
        //console.log(ap, component, structure)
        //const size = (ap.dist <= 4) ? 4 : (ap.dist / 5)
        const name = `${repr}.dist.${ap.id}`
        const props = {
            name: name,
            atomPair: [ [ ap.sele[0], ap.sele[1] ] ],
            labelSize: ap.size,
            labelColor: 0xffffff, 
            color: ap.color,
            labelBorder: true,
            labelBorderColor: ap.color,
            labelBorderWidth: .3,
            labelBackground: true,
            labelBackgroundColor: ap.color,
            labelBackgroundMargin: 2,
            labelBackgroundOpacity: .5,
            labelUnit: 'angstrom',
            labelAttachment: 'middle-right',
            linewidth: 10
        }
        const new_repr = component.addRepresentation("distance", props)
        registerRef(name, new_repr)

        //console.log(component)

        return { name, props }
    }

    const createAngle = (ap, component, repr) => {
        const name = `${repr}.angle.${ap.id}`
        const props = {
            name: name,
            atomTriple: [ [ ap.sele[0], ap.sele[1], ap.sele[2] ] ],
            labelSize: ap.size,
            labelColor: 0xffffff, 
            color: ap.color,
            labelBorder: true,
            labelBorderColor: ap.color,
            labelBorderWidth: .3,
            labelBackground: true,
            labelBackgroundColor: ap.color,
            labelBackgroundMargin: 2,
            labelBackgroundOpacity: .5,
            labelAttachment: 'middle-right',
            arcVisible: true,
            linewidth: 10
        }
        const new_repr = component.addRepresentation("angle", props)
        registerRef(name, new_repr)

        return { name, props }
    }

    const deleteMeasurement = (stage, repr) => {
        for(const item of stage.getRepresentationsByName(repr).list) {
            item.parent.removeRepresentation(item)
        }
    }

    const updatePropsMeasurement = (stage, repr, props) => {
        for(const item of stage.getRepresentationsByName(repr).list) {
            item.setParameters( props )
        }
    }

    const resetMeasurements = () => {
        measurements.distances = []
        measurements.angles = []

    }

    // removes this clip's measurements from the central store (NGL-side removal of the
    // representations themselves is already handled by removeClipRepresentations, which
    // sweeps by clip name and catches distance/angle representations too)
    const deleteClipMeasurements = (clip) => {
        measurements.distances = measurements.distances.filter(item => item.repr !== clip)
        measurements.angles = measurements.angles.filter(item => item.repr !== clip)
    }

    return {
        setMeasurements,
        getMeasurements,
        cloneMeasurement,
        addMeasurement,
        updateMeasurements,
        createDistance,
        createAngle,
        deleteMeasurement,
        deleteClipMeasurements,
        updatePropsMeasurement,
        resetMeasurements
    }

}