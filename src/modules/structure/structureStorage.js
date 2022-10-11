import globals from "@/globals"
import { reactive } from 'vue'

//const projectData = reactive({})
const storedRepresentations = reactive([])

// stores data to project value
export default function structureStorage() {

    // TODO: GET MAX KF TO ASSIGN value to 1st KF

    const storeNewRepresentation = (name, repr, orientation) => {
        const new_repr = {
            id: name,
            keyframes: [
                {
                    val: globals.representations.kf_min,
                    selected: true,
                    group: name,
                    id: `kf_${name}_1`,
                    orientation: orientation
                },
                {
                    val: globals.representations.kf_gap,
                    group: name,
                    id: `kf_${name}_2`,
                    orientation: orientation
                }
            ],
            representation: repr
        }

        storedRepresentations.push(new_repr)
    }

    const getStoredRepresentationsList = () => {
        return storedRepresentations
    }

    const getRowKeyframes = (repr_id) => {
        return storedRepresentations.filter(item => item.id === repr_id)[0].keyframes
    }

    return { 
        storedRepresentations,
        storeNewRepresentation,
        getStoredRepresentationsList,
        getRowKeyframes
    }

}