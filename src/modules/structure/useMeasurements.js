import { reactive, computed } from 'vue'
//import structureStorage from '@/modules/structure/structureStorage'
//import useAPI from '@/modules/api/useAPI'

const measurements = reactive({
    distances: [],
    angles: []
})

// projectSettings
export default function useMeasurements() {

    //const { projectData } = structureStorage()
    //const { updateProjectData } = useAPI()

    /*const dataProject = computed(() => projectData.value)
    let prjID = projectData.value._id
    const shortTimeOut = 2000*/

    const setMeasurements = (m) => {
        measurements.distances = m.distances
        measurements.angles = m.angles
    }

    const getMeasurements = (k) => {
        return measurements[k]
    }

    const addMeasurement = (k, v) => {
        measurements[k].push(v)
        console.log(measurements)
    }

    const updateMeasurements = (k, v) => {
        measurements[k] = v
        console.log(measurements)
    }

    /*let myTimeOut = null
    const updateMeasurementsTimeout = async (k, v, update = true) => {
        if(update) {
            return await new Promise((resolve) => {
                clearTimeout(myTimeOut)
                myTimeOut = setTimeout(() => {
                    if(prjID === undefined) prjID = dataProject.value._id
                    measurements[k] = v
                    const response = updateProjectData(prjID, { measurements: measurements })
                    resolve(response)
                }, shortTimeOut)
            })
        }
    }*/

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
        addMeasurement,
        updateMeasurements,
        /*updateMeasurementsTimeout,*/
        createDistance,
        createAngle
    }

}