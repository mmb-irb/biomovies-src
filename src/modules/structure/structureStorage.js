import globals from '@/globals'
import { reactive } from 'vue'

// structure with all the representations of the project
const storedRepresentations = reactive([])
// keyframes mapped in { timer: kf_id } pairs
const mappedKeyframes = reactive({})
// frames (not kf's) mapped in { timer: kf_id } pairs
const mappedFrames = reactive({})

// stores data to project value
export default function structureStorage() {

    // add keyframes
    const addMapKeyframes = (kfs) => {
        Object.assign(mappedKeyframes, ...kfs)
    }

    // edit keyframes
    const editMapKeyframes = (kfs) => {
        // TO EDIT KFs 
    }

    // add single frames
    const mapFrames = (kfs, r) => {

        // search if fs with this r (name) and remove them
        for (const [key, value] of Object.entries(mappedFrames)) {
            if(value.indexOf(r) !== -1) delete mappedFrames[key]
        }
        
        // calculate frames between the 2 kfs
        var init = parseInt(Object.entries(kfs[0])[0][0])
        var end = parseInt(Object.entries(kfs[1])[0][0])
        for (var i = init + globals.timeline.step; i < end; i += globals.timeline.step) {
            // add new frames to mappedFrames
            mappedFrames[i] = `${r}_${i}`
        }

    }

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
        addMapKeyframes([ { [globals.representations.kf_min]: `kf_${name}_1` }, { [globals.representations.kf_gap]: `kf_${name}_2` }])
        mapFrames([ { [globals.representations.kf_min]: `kf_${name}_1` }, { [globals.representations.kf_gap]: `kf_${name}_2` }], name)
    }

    const getStoredRepresentationsList = () => {
        return storedRepresentations
    }

    const getRowKeyframes = (repr_id) => {
        return storedRepresentations.filter(item => item.id === repr_id)[0].keyframes
    }

    return { 
        storedRepresentations,
        mappedKeyframes, 
        mappedFrames,
        storeNewRepresentation,
        getStoredRepresentationsList,
        getRowKeyframes,
    }

}