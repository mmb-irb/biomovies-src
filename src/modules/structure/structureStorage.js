import globals from '@/globals'
import { reactive, computed } from 'vue'
import matrixUtils from '@/modules/utils/matrix'
import structureSettings from '@/modules/structure/structureSettings'

const { settings } = structureSettings()
const timelineStep = computed(() => settings.timelineStep)

// structure with all the representations of the project
const storedRepresentations = reactive([])
// structure with all the representation names /id's of the project
const representationNames = reactive({})
// keyframes mapped in { timer: kf_id } pairs
const mappedKeyframes = reactive({})
// frames (not kf's) mapped in { timer: kf_id } pairs
const mappedFrames = reactive({})

// stores data to project value
export default function structureStorage() {

    const { decomposeMatrix4, getVector3Position, getQuaternionPosition, composeMatrix4 } = matrixUtils()

    // add keyframes
    const addMapKeyframes = (kfs) => {
        Object.assign(mappedKeyframes, ...kfs)
    }

    // edit keyframes
    const editMapKeyframes = (kf, t) => {
        var k = Object.keys(mappedKeyframes).find(key => mappedKeyframes[key] === kf)
        delete mappedKeyframes[k];
        mappedKeyframes[t] = kf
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
        // *******************
        for (var i = init + timelineStep.value; i < end; i += timelineStep.value) {
        // *******************
        //for (var i = init + globals.timeline.step; i < end; i += globals.timeline.step) {
            // add new frames to mappedFrames
            mappedFrames[i] = `${r}_${i}`
        }

        //console.log(timelineStep.value, mappedFrames)

    }

    // TODO: GET MAX KF TO ASSIGN value to 1st KF

    const storeNewRepresentation = (name, repr, orientation, time) => {
        const new_repr = {
            id: name,
            keyframes: [
                {
                    val: time[0],
                    // THAT SELECTS BY DEFAULT FIRST KF!!! IS IT A GOOD IDEA?
                    selected: true,
                    group: name,
                    // ************
                    /*max: time[1],
                    min: time[0],*/
                    // ************
                    id: `kf_${name}_1`,
                    orientation: orientation
                },
                {
                    val: time[1],
                    group: name,
                    // ************
                    /*max: time[1],
                    min: time[0],*/
                    // ************
                    id: `kf_${name}_2`,
                    orientation: orientation
                }
            ],
            representation: repr
        }

        storedRepresentations.push(new_repr)
        const repr_id = name.match(/repr_(\d)/)[1]
        representationNames[repr_id] = [`${name}.1`]
        addMapKeyframes([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFrames([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)

        //console.log(storedRepresentations)
    }

    const getStoredRepresentationsList = () => {
        return storedRepresentations
    }

    const getRowKeyframes = (repr_id) => {
        return storedRepresentations.filter(item => item.id === repr_id)[0].keyframes
    }

    const getKeyframeOrientation = (kf) => {
        const repr_id = kf.match(globals.timeline.kf_regex)[1]
        const orientation = storedRepresentations.filter(item => item.id === repr_id)[0]
                                .keyframes.filter(item => item.id === kf)[0].orientation

        return orientation
    }

    const setKeyframeOrientation = (kf, orientation) => {
        const repr_id = kf.match(globals.timeline.kf_regex)[1]
        storedRepresentations.filter(item => item.id === repr_id)[0]
            .keyframes.filter(item => item.id === kf)[0].orientation = orientation
    }

    const setKeyframeValue = (kf, time) => {
        console.log(kf, time)
        const repr_id = kf.match(globals.timeline.kf_regex)[1]
        // modify kf in storedRepresentations
        var kfs_pair = storedRepresentations.filter(item => item.id === repr_id)[0]
        .keyframes
        kfs_pair.filter(item => item.id === kf)[0].val = time
        // modify kf in mappedKeyframes
        editMapKeyframes(kf, time)
        // modify kf in mappedFrames
        mapFrames([ { [kfs_pair[0].val]: kfs_pair[0].id }, { [kfs_pair[1].val]: kfs_pair[1].id }], repr_id)

    }

    // calculate percentage of the interpolation according to current timer
    const calculateAlphaInterpolation = (timer, kfs) => {
        // get total representation time (t1 - t0)
        const total = Math.abs(kfs[0].val - kfs[1].val)
        // calculate number of frames 
        // *******************
        const num_frames = (total / timelineStep.value)
        // *******************
        //console.log(timelineStep.value)
        //const num_frames = (total / globals.timeline.step)
        // calculate frame interval on a 0-1 scale
        const fr_int = 1 / num_frames
        // calculate current frame in the transition (NOT SURE)
        const curr_fr = Math.ceil(((timer - kfs[0].val) / total) * num_frames)
        // calculate alpha for lerp / slerp
        const alpha = curr_fr*fr_int

        return alpha
    }

    const getFrameOrientation = (timer, repr_id) => {

        // get keyframes
        const kfs = storedRepresentations.filter(item => item.id === repr_id)[0].keyframes
        // get alhpa for lerp / slerp
        const alpha = calculateAlphaInterpolation(timer, kfs)

        // KF0
        const kf0 = decomposeMatrix4(kfs[0].orientation)

        // KF1
        const kf1 = decomposeMatrix4(kfs[1].orientation)

        // calculate interpolatio for each parameter
        const fr_translation = getVector3Position(kf0.translation, kf1.translation, alpha)
        const fr_rotation = getQuaternionPosition(kf0.rotation, kf1.rotation, alpha)
        const fr_scale = getVector3Position(kf0.scale, kf1.scale, alpha)

        const frame_orientation = composeMatrix4(fr_translation, fr_rotation, fr_scale)

        return frame_orientation
        
    }

    return { 
        storedRepresentations,
        representationNames,
        mappedKeyframes, 
        mappedFrames,
        mapFrames,
        storeNewRepresentation,
        getStoredRepresentationsList,
        getRowKeyframes,
        getKeyframeOrientation,
        getFrameOrientation,
        setKeyframeOrientation,
        setKeyframeValue
    }

}