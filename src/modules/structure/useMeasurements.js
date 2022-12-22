import { reactive } from 'vue'

const measurements = reactive({
    distances: [],
    angles: []
})

export default function useMeasurements() {

    const setMeasurements = (m) => {
        measurements.distances = m.distances
        measurements.angles = m.angles
    }

    const getMeasurements = (k) => {
        return measurements[k]
    }

    const cloneMeasurement = (k, clip, old_id, new_id) => {
        var oldm = measurements[k].filter(item => item.id === old_id)[0]
        const newM = {
            id: new_id,
            repr: clip,
            sele: oldm.sele,
            //dist: oldm.dist,
            color: oldm.color,
            size: oldm.size
        }
        if(k === 'distances') newM.dist = oldm.dist
        else newM.angle = oldm.angle
        
        measurements[k].push(newM)
    }

    const addMeasurement = (k, v) => {
        measurements[k].push(v)
        //console.log(measurements)
    }

    const updateMeasurements = (k, v) => {
        measurements[k] = v
        //console.log(measurements)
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
        component.addRepresentation("distance", props)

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
        component.addRepresentation("angle", props)

        return { name, props }
    }

    return {
        setMeasurements,
        getMeasurements,
        cloneMeasurement,
        addMeasurement,
        updateMeasurements,
        createDistance,
        createAngle
    }

}