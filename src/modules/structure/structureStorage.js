import globals from '@/globals'
import { reactive, computed, watch } from 'vue'
import matrixUtils from '@/modules/utils/matrix'
import structureSettings from '@/modules/structure/structureSettings'
import commonUtils from '@/modules/utils/common'

const { settings, getProperty, setProperty, timelineModel, setSaved, setCurrentCaption } = structureSettings()
const timelineStep = computed(() => settings.timelineStep)
const { hex2rgba, createRandomLightColor } = commonUtils()

// structure with all the representations of the project
// SI DONA PROBLEMES, RECORDAR QUE ELS ARRAYS NO SÓN DEL TOT REACTIUS EN VUE!!!!! 
// VEURE 'representations' MÉS AVALL
let storedRepresentations = reactive([])
// structure with all the representation names /id's of the project
let representationNames = reactive({})
// keyframes mapped in { timer: kf_id } pairs
let mappedKeyframes = reactive({})
// frames (not kf's) mapped in { timer: kf_id } pairs
let mappedFrames = reactive({})

// structures for captions
let storedCaptions = reactive([])
// structure with all the representation names /id's of the project
let captionNames = reactive({})
// keyframes mapped in { timer: kf_id } pairs
let mappedKeyframesC = reactive({})
// frames (not kf's) mapped in { timer: kf_id } pairs
let mappedFramesC = reactive({})

let timelineGroups = reactive({})
//const labels = computed(() => getLabels())

// Phase 7b-ii-c-1: a single monotonic counter, shared across every entity kind
// (clips, transitions, captions, representations, measurements, labels), replacing
// the per-kind "parse every existing id via regex and take the max" mechanism
// (getMaxRepresentationNames/getMaxtransitionNames/getMaxCaptionNames). Starts at 1
// since the bootstrap clip below already consumes id 1 (globals.representations.
// first_name === 'repr_1') -- resetStructureStorage() re-syncs this same starting
// value when a project is closed/reset for the same reason.
let entityCounter = 1

const nextEntityId = () => {
    entityCounter++
    return entityCounter
}

let representations = reactive({
    value: [
        {
            id: globals.representations.first_name,
            type: 'clip',
            trans_in: null,
            trans_out: null,
            list: [
                { 
                    id: `${globals.representations.first_name}.1`,
                    name: `${globals.representations.first_name}.1`,
                    show: true,
                    visible: true,
                    properties: {
                        selection: globals.representations.initSettings.selection,
                        selectionText: '',
                        style: globals.representations.initSettings.style,
                        radius: globals.representations.initSettings.radius,
                        colorScheme: globals.representations.initSettings.colorScheme,
                        color: globals.representations.initSettings.color,
                        opacity: globals.representations.initSettings.opacity,
                        distBased: globals.representations.initSettings.distBased,
                        distance: globals.representations.initSettings.distance,
                        distSelection: '',
                        wholeRes: globals.representations.initSettings.wholeRes
                    }
                }
            ],
            trajectory: { 
                status: false,
                settings: JSON.parse(JSON.stringify(globals.representations.trajSettings)),
                settingsFit: JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
            },
            others: [],
            labels: [],
            count: 1
        }
    ]
})

let captions = reactive({
    value: []
})

// structure with all the representation names /id's of the project
let transitionNames = reactive({})

// stores data to project value
export default function structureStorage() {

    const { decomposeMatrix4, getVector3Position, getQuaternionPosition, composeMatrix4 } = matrixUtils()

    // Phase 7b-i: derived, non-persisted replacement for kf_regex/kf_type_regex
    // (globals.js) -- keyframe objects already live nested under their owning clip/
    // transition/caption entry (storedRepresentations[]/storedCaptions[]), so parentId
    // and start/end position are recoverable structurally with zero string parsing.
    // Deliberately a plain function, not a computed() -- storedRepresentations/
    // storedCaptions are `let`-reassigned elsewhere in this file (e.g.
    // `storedCaptions = storedCaptions.filter(...)`, `storedCaptions = []` in
    // removeCaptionStorage/resetStructureStorage/setStructureStorage), and reassigning
    // a `let` that held a reactive() proxy to a fresh plain array silently drops Vue's
    // reactivity tracking -- a computed() here would go stale after exactly those
    // calls. Every other lookup in this file already re-reads these variables fresh on
    // every call for the same reason; this matches that existing pattern instead of
    // fighting it. Never persisted via getStorage().
    const getKeyframeInfo = (kf) => {
        for (const entry of storedRepresentations) {
            const idx = entry.keyframes.findIndex((item) => item.id === kf)
            if(idx !== -1) {
                const parentType = representations.value.find((item) => item.id === entry.id)?.type
                return { parentId: entry.id, parentKind: parentType === 'trans' ? 'transition' : 'clip', position: idx === 0 ? 'start' : 'end' }
            }
        }
        for (const entry of storedCaptions) {
            const idx = entry.keyframes.findIndex((item) => item.id === kf)
            if(idx !== -1) return { parentId: entry.id, parentKind: 'caption', position: idx === 0 ? 'start' : 'end' }
        }
        return undefined
    }

    /********** */
    /* TIMELINE */
    /********** */

    // add keyframes
    const addMapKeyframes = (kfs) => {
        Object.assign(mappedKeyframes, ...kfs)
    }

    // add keyframes (captions)
    const addMapKeyframesC = (kfs) => {
        Object.assign(mappedKeyframesC, ...kfs)
    }

    // edit keyframes
    const editMapKeyframes = (kf, t) => {
        //console.log('edit map keyframes!!!', kf, t)
        var k = Object.keys(mappedKeyframes).find(key => mappedKeyframes[key] === kf)
        // delete kf from mappedKeyframes
        delete mappedKeyframes[k];

        // avoid overwrite new key in mappedKeyframes (if I push to right two consecutive kf's, first one steps on second one)
        // move existing mappedKeyframes[t] if it exists
        if(mappedKeyframes[t]) {
            var diff = t - parseInt(k)
            var newk = t + diff
            var kf_to_move = mappedKeyframes[t]
            mappedKeyframes[newk] = kf_to_move
        }

        // update mappedKeyframes with new t / kf values
        mappedKeyframes[t] = kf
    }

    const getMapKeyFrames = () => {
        return mappedKeyframes
    }

    // edit keyframes - CAPTIONS
    const editMapKeyframesC = (kf, t) => {
        var k = Object.keys(mappedKeyframesC).find(key => mappedKeyframesC[key] === kf)
        // delete kf from mappedKeyframesC
        delete mappedKeyframesC[k];

        // avoid overwrite new key in mappedKeyframes (if I push to right two consecutive kf's, first one steps on second one)
        // move existing mappedKeyframes[t] if it exists
        if(mappedKeyframesC[t]) {
            var diff = t - parseInt(k)
            var newk = t + diff
            var kf_to_move = mappedKeyframesC[t]
            mappedKeyframesC[newk] = kf_to_move
        }

        // update mappedKeyframesC with new t / kf values
        mappedKeyframesC[t] = kf
    }

    const getMapKeyFramesC = () => {
        return mappedKeyframesC
    }

    // remove clip from keyframes
    const delClipKeyframes = (clip) => {
        // get values of the keyframes to remove
        const kfs_to_remove = storedRepresentations.filter(item => item.id === clip)[0].keyframes
        const kf1 = kfs_to_remove[0].val
        const kf2 = kfs_to_remove[1].val
        // remove clip keyframes from mappedKeyframes
        delete mappedKeyframes[kf1];
        delete mappedKeyframes[kf2];
    }

    // remove caption from keyframes
    const delCaptionKeyframes = (caption) => {
        // get values of the keyframes to remove
        const kfs_to_remove = storedCaptions.filter(item => item.id === caption)[0].keyframes
        const kf1 = kfs_to_remove[0].val
        const kf2 = kfs_to_remove[1].val
        // remove caption keyframes from mappedKeyframes
        delete mappedKeyframesC[kf1];
        delete mappedKeyframesC[kf2];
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

    // add single frames (captions)
    const mapFramesC = (kfs, r) => {

        // search if fs with this r (name) and remove them
        for (const [key, value] of Object.entries(mappedFramesC)) {
            if(value.indexOf(r) !== -1) delete mappedFramesC[key]
        }
        
        // calculate frames between the 2 kfs
        var init = parseInt(Object.entries(kfs[0])[0][0])
        var end = parseInt(Object.entries(kfs[1])[0][0])
        // *******************
        for (var i = init + timelineStep.value; i < end; i += timelineStep.value) {
        // *******************
        //for (var i = init + globals.timeline.step; i < end; i += globals.timeline.step) {
            // add new frames to mappedFrames
            mappedFramesC[i] = `${r}_${i}`
        }

        //console.log(timelineStep.value, mappedFrames)

    }

    // remove clip from frames
    const delClipFrames = (clip) => {
        for (const [key, value] of Object.entries(mappedFrames)) {
            if(value.indexOf(clip) !== -1) delete mappedFrames[key]
        }
    }

    // remove caption from frames
    const delCaptionFrames = (caption) => {
        for (const [key, value] of Object.entries(mappedFramesC)) {
            if(value.indexOf(caption) !== -1) delete mappedFramesC[key]
        }
    }

    const checkTimer = (t) => {
        if(mappedKeyframes[t]) {
            // CURRENT REPRESENTATION VISIBLE AND ABILITY TO INTERACT WITH THE STAGE
            const info = getKeyframeInfo(mappedKeyframes[t])
            //console.log(`time: ${t} / keyframe / repr: ${info.parentId}`)
            return { type: 'kf', frame: mappedKeyframes[t], representation: info.parentId, parentKind: info.parentKind, position: info.position }
        } else if(mappedFrames[t]) {
            // CURRENT REPRESENTATION VISIBLE, BUT NOT ABLE TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / frame / repr: ${mappedFrames[t].match(globals.timeline.f_regex)[1]}`)
            return { type: 'fr', representation: mappedFrames[t].match(globals.timeline.f_regex)[1] }
        } else { 
            // ALL REPRESENTATIONS .setVisible(false)
            //console.log(`time: ${t} / blank`)
            return { type: 'bk' }
        }
    }

    const checkTimerC = (t) => {
        if(mappedKeyframesC[t]) {
            // CURRENT CAPTION VISIBLE AND ABILITY TO INTERACT WITH THE STAGE
            const info = getKeyframeInfo(mappedKeyframesC[t])
            //console.log(`time: ${t} / keyframe / repr: ${info.parentId}`)
            return { type: 'kf', frame: mappedKeyframesC[t], caption: info.parentId, position: info.position }
        } else if(mappedFramesC[t]) {
            // CURRENT CAPTION VISIBLE, BUT NOT ABLE TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / frame / repr: ${mappedFrames[t].match(globals.timeline.f_regex)[1]}`)
            return { type: 'fr', caption: mappedFramesC[t].match(globals.timeline.f_regex)[1] }
        } else { 
            // ALL CAPTIONS .setVisible(false)
            //console.log(`time: ${t} / blank`)
            return { type: 'bk' }
        }
    }

    const setClipBounds = (clip) => {
        const kfs_to_remove = storedRepresentations.filter(item => item.id === clip)[0].keyframes
        const kf1 = kfs_to_remove[0].val
        const kf2 = kfs_to_remove[1].val

        //console.log(kf1, kf2)
        //console.log(mappedKeyframes)

        // get times of mappedKeyframes as an array
        var arrayTimes = Object.keys(mappedKeyframes)
        // convert to integers
        arrayTimes = arrayTimes.map((item) => parseInt(item))

        var index1 = arrayTimes.indexOf(kf1)
        var index2 = arrayTimes.indexOf(kf2)
        //console.log(index1, index2)
        //console.log(arrayTimes)

        var next_time, next_kf, prev_time, prev_kf

        // if removed clip was the first one: set first kf min to 0
        if(arrayTimes[index1 - 1] === undefined) {
            //console.log('no prev clip')
            next_time = arrayTimes[index2 + 1]
            next_kf = mappedKeyframes[next_time]

            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === next_kf)[0].min = 0
        }

        // if removed clip was the last one: set last kf max to a big number
        if(arrayTimes[index2 + 1] === undefined) {
            //console.log('no next clip')
            prev_time = arrayTimes[index1 - 1]
            prev_kf = mappedKeyframes[prev_time]

            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === prev_kf)[0].max = 10000000
        } 

        // if removed clip was in the middle of 2 
        if(arrayTimes[index1 - 1] !== undefined && arrayTimes[index2 + 1] !== undefined) {

            next_time = arrayTimes[index2 + 1]
            next_kf = mappedKeyframes[next_time]
            prev_time = arrayTimes[index1 - 1]
            prev_kf = mappedKeyframes[prev_time]

            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === next_kf)[0].min = kf1
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === prev_kf)[0].max = kf2

        }

        //console.log(arrayTimes[index1 - 1], arrayTimes[index2 + 1])

    }

    const setCaptionBounds = (caption) => {
        if(storedCaptions.length > 1) {

            const kfs_to_remove = storedCaptions.filter(item => item.id === caption)[0].keyframes
            const kf1 = kfs_to_remove[0].val
            const kf2 = kfs_to_remove[1].val

            //console.log(kf1, kf2)
            //console.log(mappedKeyframesC)

            // get times of mappedKeyframesC as an array
            var arrayTimes = Object.keys(mappedKeyframesC)
            // convert to integers
            arrayTimes = arrayTimes.map((item) => parseInt(item))

            var index1 = arrayTimes.indexOf(kf1)
            var index2 = arrayTimes.indexOf(kf2)
            //console.log(index1, index2)
            //console.log(arrayTimes)

            var next_time, next_kf, prev_time, prev_kf

            // if removed caption was the first one: set first kf min to 0
            if(arrayTimes[index1 - 1] === undefined) {
                //console.log('no prev caption')
                next_time = arrayTimes[index2 + 1]
                next_kf = mappedKeyframesC[next_time]

                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === next_kf)[0].min = 0
            }

            // if removed caption was the last one: set last kf max to a big number
            if(arrayTimes[index2 + 1] === undefined) {
                //console.log('no next caption')
                prev_time = arrayTimes[index1 - 1]
                prev_kf = mappedKeyframesC[prev_time]

                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === prev_kf)[0].max = 10000000
            } 

            // if removed caption was in the middle of 2 
            if(arrayTimes[index1 - 1] !== undefined && arrayTimes[index2 + 1] !== undefined) {

                next_time = arrayTimes[index2 + 1]
                next_kf = mappedKeyframesC[next_time]
                prev_time = arrayTimes[index1 - 1]
                prev_kf = mappedKeyframesC[prev_time]

                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === next_kf)[0].min = kf1
                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                            .keyframes.filter(item => item.id === prev_kf)[0].max = kf2

            }

            //console.log(arrayTimes[index1 - 1], arrayTimes[index2 + 1])

        }

    }

    const createNewTransGroup = () => {
        return {
            color: '#ffffff', 
            group: {
                style: {
                    //marginTop: 0,
                    fillColor: 'rgba(255, 255, 255, .9)',
                }
            }
        }
    }

    const storeNewTransition = (name, kfPair) => {
        
        const time = [
            kfPair.kfs[0].val + timelineStep.value,
            kfPair.kfs[1].val - timelineStep.value
        ]

        timelineGroups[name] = createNewTransGroup()

        //console.log(timelineGroups[kfPair.kfs[0].clip])

        const new_trans = {
            id: name,
            keyframes: [
                {
                    val: time[0],
                    // THAT SELECTS BY DEFAULT FIRST KF!!! IS IT A GOOD IDEA?
                    selected: true,
                    clip: name,
                    group: timelineGroups[name].group,
                    //shape: 'rect',
                    //max: time[1],
                    min: time[0],
                    max:  time[1] - globals.timeline.step * 2,
                    id: `kf_${name}_1`,
                    orientation: kfPair.kfs[0].orientation,
                    /*height: 15,
                    width: 10,*/
                    //fillColor: '#647564',
                    //strokeColor: '#647564',
                    style: {
                        height: 30,
                        width: 10,
                        shape: 'rect',
                        fillColor: timelineGroups[kfPair.kfs[0].clip].color,
                    }
                },
                {
                    val: time[1],
                    clip: name,
                    group: timelineGroups[name].group,
                    //shape: 'circle',
                    selected: false,
                    max: time[1],
                    min:  time[0] + globals.timeline.step * 2,
                    //min: time[0],
                    id: `kf_${name}_2`,
                    orientation: kfPair.kfs[1].orientation,
                    /*height: 10,
                    fillColor: '#647564',*/
                    //strokeColor: '#000000',
                    style: {
                        height: 30,
                        width: 10,
                        shape: 'rect',
                        fillColor: timelineGroups[kfPair.kfs[1].clip].color
                      }
                }
            ],
            //representation: repr
        }

        storedRepresentations.push(new_trans)
        //const repr_id = name.match(/repr_(\d)/)[1]
        const trans_id = name.match(globals.timeline.t_regex)[1]
        transitionNames[trans_id] = [`${name}.1`]
        addMapKeyframes([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFrames([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)

    }

    const storeNewFade = (name, kf, type, min = null, max = null) => {
        
        const time = type === 'in'?
        [
            kf.val - timelineStep.value - globals.representations.t_gap,
            kf.val - timelineStep.value,
            
        ] :
        [
            kf.val + timelineStep.value,
            kf.val + timelineStep.value + globals.representations.t_gap,
            
        ]

        timelineGroups[name] = createNewTransGroup()

        // add step to min for avoiding overlapping
        var minStep = min === 0 ? min : min + globals.timeline.step

        // add step to max for avoiding overlapping
        var maxStep = max === 0 ? null : max - globals.timeline.step

        //console.log(type === 'in' ? minStep : time[0], (type === 'in' ? maxStep : time[1]) - globals.timeline.step * 2)
        //console.log((type === 'out' ? minStep : time[0]) + globals.timeline.step * 2, type === 'out' ? maxStep : time[1])

        const new_trans = {
            id: name,
            keyframes: [
                {
                    val: time[0],
                    // THAT SELECTS BY DEFAULT FIRST KF!!! IS IT A GOOD IDEA?
                    selected: true,
                    clip: name,
                    group: timelineGroups[name].group,
                    //shape: 'rect',
                    //max: time[1],
                    min: type === 'in' ? minStep : time[0],
                    //max: (type === 'in' ? maxStep : time[1]) - globals.timeline.step * 2,
                    max: time[1] - globals.timeline.step * 2,
                    id: `kf_${name}_1`,
                    orientation: kf.orientation,
                    style: {
                        height: type === 'in' ? 8 : 30,
                        width: 10,
                        // TO CHANGE FOR FADES????
                        shape: type === 'in' ? 'circle' : 'rect',
                        fillColor: timelineGroups[kf.clip].color,
                    }
                },
                {
                    val: time[1],
                    clip: name,
                    group: timelineGroups[name].group,
                    //shape: 'circle',
                    selected: false,
                    max: type === 'out' ? maxStep : time[1],
                    //min: (type === 'out' ? minStep : time[0]) + globals.timeline.step * 2,
                    min: time[0] + globals.timeline.step * 2,
                    //min: time[0],
                    id: `kf_${name}_2`,
                    orientation: kf.orientation,
                    style: {
                        height: type === 'out' ? 8 : 30,
                        width: 10,
                        // TO CHANGE FOR FADES????
                        shape: type === 'out' ? 'circle' : 'rect',
                        fillColor: timelineGroups[kf.clip].color
                      }
                }
            ],
            //representation: repr
        }

        storedRepresentations.push(new_trans)
        //const repr_id = name.match(/repr_(\d)/)[1]
        const trans_id = name.match(globals.timeline.t_regex)[1]
        transitionNames[trans_id] = [`${name}.1`]
        addMapKeyframes([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFrames([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)

    }

    const getClipGroupStyle = (clip) => {
        return timelineGroups[clip]
    }

    const createNewClipGroup = () => {
        var col = createRandomLightColor()
        
        return {
            color: col, 
            group: {
                style: {
                    //marginTop: 0,
                    fillColor: hex2rgba(col, .35),
                }
            }
        }
    }

    const storeNewRepresentation = (name, /*repr,*/ orientation, time) => {

        timelineGroups[name] = createNewClipGroup()

        const new_repr = {
            id: name,
            keyframes: [
                {
                    val: time[0],
                    // THAT SELECTS BY DEFAULT FIRST KF!!! IS IT A GOOD IDEA?
                    selected: true,
                    clip: name,
                    group: timelineGroups[name].group,
                    max:  time[1] - globals.timeline.step * 2,
                    // ************
                    /*max: time[1],
                    min: time[0],*/
                    // ************
                    id: `kf_${name}_1`,
                    orientation: orientation,
                    style: {
                        fillColor: timelineGroups[name].color,
                        //strokeColor: '#000000'
                    }
                },
                {
                    val: time[1],
                    clip: name,
                    group: timelineGroups[name].group,
                    selected: false,
                    min:  time[0] + globals.timeline.step * 2,
                    // ************
                    /*max: time[1],
                    min: time[0],*/
                    // ************
                    id: `kf_${name}_2`,
                    orientation: orientation,
                    style: {
                        fillColor: timelineGroups[name].color,
                        //strokeColor: '#000000'
                    }
                }
            ],
            //representation: repr
        }

        storedRepresentations.push(new_repr)
        //const repr_id = name.match(/repr_(\d)/)[1]
        const repr_id = name.match(globals.timeline.r_regex)[1]
        representationNames[repr_id] = [`${name}.1`]
        addMapKeyframes([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFrames([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)

        //console.log(representationNames)
        //console.log(storedRepresentations)
    }

    const storeNewCaption = (name, time) => { 

        const grp = {
            style: {
                //marginTop: 0,
                fillColor: "#bbbbbb",
            }
        }

        timelineGroups[name] = {
            "color": "#a6c9ba",
            "group": grp
        }

        const new_capt = {
            id: name,
            keyframes: [{
                val: time[0],
                max:  time[1] - globals.timeline.step * 2,
                selected: true,
                caption: name,
                group: grp,
                id: `kf_${name}_1`,
                style: {
                    fillColor: "#a6c9ba"
                }
            },
            {
                val: time[1],
                min:  time[0] + globals.timeline.step * 2,
                caption: name,
                group: grp,
                selected: false,
                id: `kf_${name}_2`,
                style: {
                    fillColor: "#a6c9ba"
                }
            }]
        }

        storedCaptions.push(new_capt)

        const capt_id = name.match(globals.timeline.capt_regex)[1]
        captionNames[capt_id] = [`${name}`]
        addMapKeyframesC([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFramesC([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)


        //console.log(storedCaptions, captionNames)

        return new_capt

    }

    /*const loadProjectRepresentations = () => {
        console.log(timelineModel)
        // save storedRepresentations, representationNames, mappedKeyframes & mappedFrames into JSON!!!
    }*/

    const getStoredRepresentationsList = () => {
        return storedRepresentations
    }

    const getAllRepresentations = () => {
        return representations.value
    }

    const getAllCaptions = () => {
        return captions.value
    }

    const getRowKeyframes = (repr_id) => {
        return storedRepresentations.filter(item => item.id === repr_id)[0].keyframes
    }

    const getRowKeyframesC = (repr_id) => {
        const row = storedCaptions.filter(item => item.id === repr_id)[0]
        return row ? row.keyframes : undefined
    }

    const getLastKeyframe = () => {
        // get times of mappedKeyframes as an array
        var arrayTimes = Object.keys(mappedKeyframes)
        // convert to integers
        arrayTimes = arrayTimes.map((item) => parseInt(item))

        // get times of mappedKeyframesC as an array
        var arrayTimesC = Object.keys(mappedKeyframesC)
        // convert to integers
        arrayTimesC = arrayTimesC.map((item) => parseInt(item))

        // return max value depending on wich one (clips or captions) is bigger
        return Math.max(...arrayTimes) > Math.max(...arrayTimesC) ? Math.max(...arrayTimes) : Math.max(...arrayTimesC)
    }

    const getKeyframeOrientation = (kf) => {
        const repr_id = getKeyframeInfo(kf).parentId
        const orientation = storedRepresentations.filter(item => item.id === repr_id)[0]
                                .keyframes.filter(item => item.id === kf)[0].orientation

        return orientation
    }

    // calculates next blank gap from the provided keyframes (kfs)
    const getNextTimelineGap = (kfs) => {

        let new_keyframes = []
        let limits = {}

        // get max mappeKeyframes value
        var arrayTimes = Object.keys(mappedKeyframes)
        arrayTimes = arrayTimes.map((item) => parseInt(item))
        var max_kf = Math.max(...arrayTimes)

        var old_length = kfs[1].val - kfs[0].val

        // if original kf2 > mappedKeyframes maximum, then put new clip next to the last KF
        if(kfs[1].val >= max_kf) {
            new_keyframes = [kfs[1].val + timelineStep.value, kfs[1].val + timelineStep.value + old_length]
        } else {
            // else, check if there enough room between keyframes, if not, put new clip next to the last KF
            // find original kf2 in arrayTimes
            // NOT SURE IF THIS WORKS ALWAYS
            var idx = arrayTimes.findIndex(element => element === kfs[1].val)

            // get difference between original kf2 and next keyframe
            var diff = arrayTimes[idx + 1] - arrayTimes[idx]

            // if diff > globals.representations.t_gap, put new clip in the gap, if not, put new clip next to the last KF
            if(diff > globals.representations.t_gap) {
                var gap = diff <= old_length + timelineStep.value ? diff - timelineStep.value : old_length + timelineStep.value
                new_keyframes = [arrayTimes[idx] + timelineStep.value, arrayTimes[idx] + gap]
                limits.limit_new = arrayTimes[idx + 1] - timelineStep.value
                limits.limit_next = arrayTimes[idx] + gap + timelineStep.value
                limits.next_clip = mappedKeyframes[arrayTimes[idx + 1]]
            } else {
                new_keyframes = [max_kf + timelineStep.value, max_kf + timelineStep.value + old_length]
            }

        }

        return { new_keyframes, limits }
    }

    // calculates next blank gap from the provided keyframes (kfs)
    const getNextTimelineGapC = (kfs) => {

        let new_keyframes = []
        let limits = {}

        // get max mappeKeyframes value
        var arrayTimes = Object.keys(mappedKeyframesC)
        arrayTimes = arrayTimes.map((item) => parseInt(item))
        var max_kf = Math.max(...arrayTimes)

        // if original kf2 > mappedKeyframesC maximum, then put new clip next to the last KF
        if(kfs[1].val >= max_kf) {
            new_keyframes = [kfs[1].val + timelineStep.value, kfs[1].val + timelineStep.value + globals.representations.kf_gap]
        } else {
            // else, check if there enough room between keyframes, if not, put new clip next to the last KF
            // find original kf2 in arrayTimes
            // NOT SURE IF THIS WORKS ALWAYS
            var idx = arrayTimes.findIndex(element => element === kfs[1].val)

            // get difference between original kf2 and next keyframe
            var diff = arrayTimes[idx + 1] - arrayTimes[idx]

            // if diff > globals.representations.t_gap, put new clip in the gap, if not, put new clip next to the last KF
            if(diff > globals.representations.t_gap) {
                var gap = diff <= globals.representations.kf_gap + timelineStep.value ? diff - timelineStep.value : globals.representations.kf_gap + timelineStep.value
                new_keyframes = [arrayTimes[idx] + timelineStep.value, arrayTimes[idx] + gap]
                limits.limit_new = arrayTimes[idx + 1] - timelineStep.value
                limits.limit_next = arrayTimes[idx] + gap + timelineStep.value
                limits.next_clip = mappedKeyframesC[arrayTimes[idx + 1]]
            } else {
                new_keyframes = [max_kf + timelineStep.value, max_kf + timelineStep.value + globals.representations.kf_gap]
            }

        }

        return { new_keyframes, limits }
    }

    // calculates if prev blank gap from the provided keyframe (kf)
    const getPrevTimelineGapSingle = (kf) => {

        let hasGap = true
        let prev_kf = null
        let prev_val = 0

        // get min mappedKeyframes value
        var arrayTimes = Object.keys(mappedKeyframes)
        arrayTimes = arrayTimes.map((item) => parseInt(item))
        var min_kf = Math.min(...arrayTimes)

        // this is the 1st kf
        if(kf.val === min_kf) {

            // check if enough gap between 0 and current KF
            if(kf.val - globals.representations.t_gap - globals.timeline.step < 0) hasGap = false

        } else {

            var idx = arrayTimes.findIndex(element => element === kf.val)

            // get difference between original kf and prev keyframe
            var diff = arrayTimes[idx] - arrayTimes[idx - 1]

            if(diff <= globals.representations.t_gap + globals.timeline.step) hasGap = false
            else {
                prev_kf = mappedKeyframes[arrayTimes[idx - 1]]
                prev_val = arrayTimes[idx - 1]
            }

        }

        return { hasGap, prev_kf, prev_val }
    }

    // calculates if next blank gap from the provided keyframe (kf)
    const getNextTimelineGapSingle = (kf, t_gap) => {

        let hasGap = true
        let next_kf = null
        let next_val = 0

        // get max mappedKeyframes value
        var arrayTimes = Object.keys(mappedKeyframes)
        arrayTimes = arrayTimes.map((item) => parseInt(item))
        var max_kf = Math.max(...arrayTimes)

        // this is the last kf
        if(kf.val === max_kf) {

            // do nothing, infinite gap

        } else {

            var idx = arrayTimes.findIndex(element => element === kf.val)

            // get difference between original kf and prev keyframe
            var diff = arrayTimes[idx + 1] - arrayTimes[idx]

            //if(diff <= globals.representations.t_gap + globals.timeline.step) hasGap = false
            if(diff <= t_gap + globals.timeline.step) hasGap = false
            else {
                next_kf = mappedKeyframes[arrayTimes[idx + 1]]
                next_val = arrayTimes[idx + 1]
            }

        }

        return { hasGap, next_kf, next_val }

    }

    const setKeyframeOrientation = (kf, orientation) => {
        const { parentId: repr_id, position } = getKeyframeInfo(kf)
        storedRepresentations.filter(item => item.id === repr_id)[0]
            .keyframes.filter(item => item.id === kf)[0].orientation = orientation

        // check if this KF is linked to a transition
        var trans
        trans = (position === 'start') ? representations.value.filter(item => item.id === repr_id)[0].trans_in : representations.value.filter(item => item.id === repr_id)[0].trans_out
        // if repr_id has an associated transition, modify orientation of the previous or next keyframe of this transition
        if(trans) {
            var trans_frame = (position === 'start') ? 2 : 1
            //console.log(`modify frame ${trans_frame} from ${trans}`)
            storedRepresentations.filter(item => item.id === trans)[0]
                .keyframes.filter(item => item.id === `kf_${trans}_${trans_frame}`)[0].orientation = orientation
        }

        // TODO: UPDATE timelineModel.rows!!!!!!
        
    }

    const setKeyframeValue = (kf, time) => {
        //console.log(kf, time)
        const repr_id = getKeyframeInfo(kf).parentId
        // modify kf in storedRepresentations
        // ***********  
        // NEED TO STRINGIFY?????
        // var kfs_pair = JSON.parse(JSON.stringify(storedRepresentations.filter(item => item.id === repr_id)[0].keyframes))  
        // storedRepresentations.filter(item => item.id === repr_id)[0].keyframes.filter(item => item.id === kf)[0].val = time
        // ***********  
        var kfs_pair = storedRepresentations.filter(item => item.id === repr_id)[0].keyframes
        kfs_pair.filter(item => item.id === kf)[0].val = time
        // modify kf in mappedKeyframes
        editMapKeyframes(kf, time)
        // modify kf in mappedFrames
        mapFrames([ { [kfs_pair[0].val]: kfs_pair[0].id }, { [kfs_pair[1].val]: kfs_pair[1].id }], repr_id)
    }

    const setKeyframeValueC = (kf, time) => {
        //console.log(kf, time)
        const repr_id = getKeyframeInfo(kf).parentId
        // modify kf in storedCaptions
        var kfs_pair = storedCaptions.filter(item => item.id === repr_id)[0]
        .keyframes
        kfs_pair.filter(item => item.id === kf)[0].val = time
        // modify kf in mappedKeyframesC
        editMapKeyframesC(kf, time)
        // modify kf in mappedFrames
        mapFramesC([ { [kfs_pair[0].val]: kfs_pair[0].id }, { [kfs_pair[1].val]: kfs_pair[1].id }], repr_id)
    }

    const recalculateMaxMinKF = (kf, time) => {
        //console.log(kf, time)

        // get max mappeKeyframes value
        var arrayTimes = Object.keys(mappedKeyframes)
        arrayTimes = arrayTimes.map((item) => parseInt(item))

        // get keyframe position (start = init KF, end = end KF)
        var position = getKeyframeInfo(kf)?.position

        var curr_idx, prev_time, next_time
        curr_idx = arrayTimes.findIndex(element => element === time)
        prev_time = arrayTimes[curr_idx - 1]
        next_time = arrayTimes[curr_idx + 1]

        //console.log(kf, position, time, prev_time, next_time)
        //console.log(kf, mappedKeyframes)

        // if position === 'start', it's an init KF, if 'end', it's an end KF
        if(position === 'start') {
            // check if there is previous frame or it's the first one
            var min_kf = Math.min(...arrayTimes)
            //console.log('min:', min_kf)
            // set max for current keyframe
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                    .keyframes.filter(item => item.id === kf)[0].max = next_time - globals.timeline.step * 2

            if(time <= min_kf) { 
                //it's first KF of the timeline, do nothing
                //console.log("first KF")
            } else {
                //console.log("modify previous max value!!!")
                // set new max value for previous keyframe
                timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                    .keyframes.filter(item => item.id === mappedKeyframes[prev_time])[0].max = time - timelineStep.value
            }

        } else if (position === 'end') {
            // check if there is next frame or it's the last one
            var max_kf = Math.max(...arrayTimes)
            //console.log('max:', max_kf)
            // set min for current keyframe
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                    .keyframes.filter(item => item.id === kf)[0].min = prev_time + globals.timeline.step * 2

            if(time >= max_kf) {
                //it's last KF of the timeline, do nothing
                //console.log("last KF")
            } else {
                //console.log("modify next min value!!!")
                // set new min value for next keyframe
                timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                    .keyframes.filter(item => item.id === mappedKeyframes[next_time])[0].min = time + timelineStep.value
            }

        } else {
            console.error('Unknown KF type!')
        }

    }

    const recalculateMaxMinKFC = (kf, time) => {
        //console.log(kf, time)

        // get max mappeKeyframes value
        var arrayTimes = Object.keys(mappedKeyframesC)
        arrayTimes = arrayTimes.map((item) => parseInt(item))

        // get keyframe position (start = init KF, end = end KF)
        var position = getKeyframeInfo(kf)?.position

        var curr_idx, prev_time, next_time
        curr_idx = arrayTimes.findIndex(element => element === time)
        prev_time = arrayTimes[curr_idx - 1]
        next_time = arrayTimes[curr_idx + 1]
        // if position === 'start', it's an init KF, if 'end', it's an end KF
        if(position === 'start') {
            // check if there is previous frame or it's the first one
            var min_kf = Math.min(...arrayTimes)
            //console.log('min:', min_kf)
            // set max for current keyframe
            timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                    .keyframes.filter(item => item.id === kf)[0].max = next_time - globals.timeline.step * 2

            if(time <= min_kf) { 
                //it's first KF of the timeline, do nothing
                //console.log("first KF")
            } else {
                //console.log("modify previous max value!!!")
                // set new max value for previous keyframe
                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                    .keyframes.filter(item => item.id === mappedKeyframesC[prev_time])[0].max = time - timelineStep.value
            }

        } else if (position === 'end') {
            // check if there is next frame or it's the last one
            var max_kf = Math.max(...arrayTimes)
            //console.log('max:', max_kf)
            // set min for current keyframe
            timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                    .keyframes.filter(item => item.id === kf)[0].min = prev_time + globals.timeline.step * 2

            if(time >= max_kf) { 
                //it's last KF of the timeline, do nothing
                //console.log("last KF")
            } else {
                //console.log("modify next min value!!!")
                // set new max value for previous keyframe
                timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
                    .keyframes.filter(item => item.id === mappedKeyframesC[next_time])[0].min = time + timelineStep.value
            }

        } else {
            console.error('Unknown KF type!')
        }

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
        // get alpha for lerp / slerp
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

    const getFrameOpacity = (timer, repr_id) => {

        // get keyframes
        const kfs = storedRepresentations.filter(item => item.id === repr_id)[0].keyframes

        // get % in total frames of the transition
        const position = calculateAlphaInterpolation(timer, kfs)

        // % of opacity for initial and end representations of the transition
        return { init: 1 - position, end: position }
        
    }

    // checks if at the init part or at the end part of the transition
    const checkTransitionSector = (timer, repr_id) => {

        // get keyframes
        const kfs = storedRepresentations.filter(item => item.id === repr_id)[0].keyframes

        // get % in total frames of the transition
        const position = calculateAlphaInterpolation(timer, kfs)

        return position <= .5 ? 'init' : 'end'
        
    }

    /***************** */
    /* REPRESENTATIONS */
    /***************** */

    const removeRepresentationFromList = (parent, child) => {
        var list = representations.value.filter(item => item.id === parent)[0].list.filter(item => item.id !== child)
        representations.value.filter(item => item.id === parent)[0].list = list
    }

    const removeMeasurementFromClip = (parent, child) => {
        var others = representations.value.filter(item => item.id === parent)[0].others.filter(item => item.id !== child)
        representations.value.filter(item => item.id === parent)[0].others = others
    }

    const addFirstRepresentation = (name) => {
        representations.value.push({
            id: name,
            type: 'clip',
            trans_in: null,
            trans_out: null,
            list: [
                { 
                    id: `${name}.1`,
                    name: `${name}.1`,
                    show: true,
                    visible: true,
                    properties: {
                        selection: globals.representations.initSettings.selection,
                        selectionText: '',
                        style: globals.representations.initSettings.style,
                        radius: globals.representations.initSettings.radius,
                        colorScheme: globals.representations.initSettings.colorScheme,
                        color: globals.representations.initSettings.color,
                        opacity: globals.representations.initSettings.opacity,
                        distBased: globals.representations.initSettings.distBased,
                        distance: globals.representations.initSettings.distance,
                        distSelection: '',
                        wholeRes: globals.representations.initSettings.wholeRes
                      }
                }
            ],
            trajectory: { 
                status: false,
                settings: JSON.parse(JSON.stringify(globals.representations.trajSettings)),
                settingsFit: JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
            },
            others: [],
            labels: [],
            count: 1
        })
    }

    const addCaption = (name, props) => {
        captions.value.push({
            id: name,
            props: props
        })
        //console.log(captions.value)
    }

    const addNewDistance = (repr, newr, properties, type, measure) => {
        //var c = representations.filter(item => item.id === repr)[0].count
        //c ++
        var name = newr
        var props = properties
        console.log(`create new distance ${name}`)

        representations.value.filter(item => item.id === repr)[0].others
            .push({
                id: name,
                name: name,
                kind: type,
                show: true,
                visible: true,
                properties: props,
                [type]: measure
            })
        //updateRepresentationProp(repr, 'count', c)

        console.log(representations)

        //return { name, props }
    }

    const updateDistance = (clip, repr, prop, val) => {
        representations.value.filter(item => item.id === clip)[0].others
            .filter(item => item.id === repr)[0]
            .properties[prop] = val
    }

    const addStorageLabel = (label) => {
        var props = label.props
        props.selection = label.selection
        console.log(`create new label ${label.name}`)
        representations.value.filter(item => item.id === label.repr)[0].labels
            .push({ 
                id: label.name,
                name: label.name,
                properties: props
            })

        console.log(representations.value)
    }

    const updateStorageLabel = (clip, repr, prop, val) => {

        console.log(clip, repr, prop, val)
        console.log(representations.value)

        representations.value.filter(item => item.id === clip)[0].labels
            .filter(item => item.id === repr)[0]
            .properties[prop] = val

        console.log(representations.value)
    }

    const removeStorageLabel = (clip, repr) => {
        var labels = representations.value.filter(item => item.id === clip)[0].labels.filter(item => item.id !== repr)
        representations.value.filter(item => item.id === clip)[0].labels = labels

        console.log(representations.value)
    }

    // Phase 7b-iii-a: read-only accessors deriving the live-store-shaped label/
    // measurement view directly from representations.value[] -- the sole persisted/
    // undo-redo-authoritative store (confirmed via getStorage()/setStructureStorage()
    // only ever touching representations.value, never useLabels.js's annotations.labels
    // or useMeasurements.js's measurements.distances/angles). Purely additive: nothing
    // reads these yet. Migrating consumers to them is 7b-iii-b; removing the old
    // caches and their hand-written dual-writes is 7b-iii-c.

    const getLabels = () => {
        // reactive() -- some consumers (LabelsList.vue's ColorPicker v-model) mutate
        // a returned item in place and rely on a watch() over a derived computed to
        // detect that mutation and drive the real update; a plain object/array would
        // make that mutation invisible to Vue's reactivity and silently break them
        return reactive(representations.value.flatMap(entry =>
            entry.labels.map(label => ({
                name: label.id,
                repr: entry.id,
                selection: label.properties.selection,
                props: {
                    text: label.properties.text,
                    background: label.properties.background,
                    size: label.properties.size,
                    opaque: label.properties.opaque,
                    color: label.properties.color
                },
                type: entry.type === 'trans' ? 'trans' : undefined,
                initial: label.initial,
                copy_of: label.copy_of
            }))
        ))
    }

    const getLabelsByClip = (clip) => {
        return getLabels().filter(item => item.repr === clip)
    }

    const getLabelById = (label_id) => {
        return getLabels().filter(item => item.name === label_id)[0]
    }

    const getMeasurements = (k, type = null) => {
        // reactive() -- same reason as getLabels(): DistancesList.vue/AnglesList.vue's
        // ColorPicker v-model mutates a returned item in place, detected by a watch()
        // over a derived computed; a plain array would make that mutation invisible
        // to Vue's reactivity and silently break color/background edits
        const suffix = k === 'distances' ? 'dist' : 'angle'
        const all = representations.value.flatMap(entry => {
            const regex = entry.type === 'trans' ? globals.timeline.mt_regex : globals.timeline.m_regex
            return entry.others
                .filter(item => item.id.indexOf(suffix) !== -1)
                .map(item => ({
                    id: item.id.match(regex)[3],
                    repr: entry.id,
                    sele: suffix === 'dist'
                        ? [item.properties.atomPair[0][0], item.properties.atomPair[0][1]]
                        : [item.properties.atomTriple[0][0], item.properties.atomTriple[0][1], item.properties.atomTriple[0][2]],
                    [suffix === 'dist' ? 'dist' : 'angle']: item[suffix === 'dist' ? 'dist' : 'angle'],
                    color: item.properties.color,
                    type: entry.type === 'trans' ? 'trans' : 'clip',
                    size: item.properties.labelSize
                }))
        })
        return reactive(type !== null ? all.filter(item => item.type === type) : all)
    }

    const addNewRepresentation = (repr) => {
        var c = representations.value.filter(item => item.id === repr)[0].count
        c ++
        var name = `${repr}.${c}`
        var props = {
            selection: globals.representations.initSettings.selection,
            selectionText: '',
            style: globals.representations.initSettings.style,
            radius: globals.representations.initSettings.radius,
            colorScheme: globals.representations.initSettings.colorScheme,
            color: globals.representations.initSettings.color,
            opacity: globals.representations.initSettings.opacity,
            distBased: globals.representations.initSettings.distBased,
            distance: globals.representations.initSettings.distance,
            distSelection: '',
            wholeRes: globals.representations.initSettings.wholeRes
        }
        console.log(`create new representation ${name}`)
        representations.value.filter(item => item.id === repr)[0].list
            .push({ 
                id: name,
                name: name,
                show: true,
                visible: true,
                properties: props
            })
        updateRepresentationProp(repr, 'count', c)

        return { name, props }
    }

    // check if given representation has associated transition(s),
    // then, update representations structure
    const checkTransAndInsertToRepr = (clip, name, props) => {
        var c = representations.value.filter(item => item.id === clip)[0].count
        c ++
        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out
        var t_in = null
        if(trans_in) {
            var name_in = `${trans_in}.${representations.value.filter(item => item.id === trans_in)[0].list.length + 1}`
            representations.value.filter(item => item.id === trans_in)[0].list
            .push({ 
                id: name_in,
                copy_of: name,
                name: name_in,
                show: true,
                visible: true,
                properties: props,
                initial: false
            })
            updateRepresentationProp(trans_in, 'count', c)
            t_in = {
                transition: trans_in,
                representation: name_in
            }
        }
        var t_out = null
        if(trans_out) {
            var name_out = `${trans_out}.${representations.value.filter(item => item.id === trans_out)[0].list.length + 1}`
            representations.value.filter(item => item.id === trans_out)[0].list
            .push({ 
                id: name_out,
                copy_of: name,
                name: name_out,
                show: true,
                visible: true,
                properties: props,
                initial: true
            })
            updateRepresentationProp(trans_out, 'count', c)
            t_out = {
                transition: trans_out,
                representation: name_out
            }
        }

        // TODO: LABELS

        //console.log(representations.value)

        return { 
            in: t_in, 
            out: t_out
        }
    }

    // check if given measurement has associated transition(s),
    // then, update representations structure
    const checkTransAndInsertDist = (clip, props, type) => {
        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        console.log(trans_in, trans_out)

        const old_name = props.name

        // get original measurement
        const original_msr = representations.value.filter(item => item.id === clip)[0]
                                            .others.filter(item => item.id === old_name)[0][type]

        var t_in = null
        if(trans_in) {
            var name_in = `${trans_in}.${type}.${Math.random().toString(36).slice(-6)}`
            // create a non-mutable copy of the props object
            var props_in = JSON.parse(JSON.stringify(props))
            props_in.name = name_in
            representations.value.filter(item => item.id === trans_in)[0].others
            .push({
                id: name_in,
                copy_of: old_name,
                copy_of_parent: clip,
                kind: type,
                name: name_in,
                show: true,
                visible: true,
                properties: props_in,
                initial: false,
                [type]: original_msr
            })
            t_in = name_in
        }
        var t_out = null
        if(trans_out) {
            var name_out = `${trans_out}.${type}.${Math.random().toString(36).slice(-6)}`
            // create a non-mutable copy of the props object
            var props_out = JSON.parse(JSON.stringify(props))
            props_out.name = name_out
            representations.value.filter(item => item.id === trans_out)[0].others
            .push({
                id: name_out,
                copy_of: old_name,
                copy_of_parent: clip,
                kind: type,
                name: name_out,
                show: true,
                visible: true,
                properties: props_out,
                initial: true,
                [type]: original_msr
            })
            t_out = name_out
        }

        console.log(representations.value)

        return { 
            in: t_in, 
            out: t_out
        }
    }

    // check if given measurement has associated transition(s),
    // then, update representations structure
    const checkTransAndInsertLbl = (clip, label) => {
        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        const old_name = label.name

        var t_in = null
        if(trans_in) {
            var name_in = `${trans_in}.label.${Math.random().toString(36).slice(-6)}`
            representations.value.filter(item => item.id === trans_in)[0].labels
            .push({
                id: name_in,
                copy_of: old_name,
                copy_of_parent: clip,
                name: name_in,
                properties: label.props,
                initial: false
            })
            t_in = name_in
        }
        var t_out = null
        if(trans_out) {
            var name_out = `${trans_out}.label.${Math.random().toString(36).slice(-6)}`
            representations.value.filter(item => item.id === trans_out)[0].labels
            .push({
                id: name_out,
                copy_of: old_name,
                copy_of_parent: clip,
                name: name_out,
                properties: label.props,
                initial: true
            })
            t_out = name_out
        }

        console.log(representations.value)

        return { 
            in: t_in, 
            out: t_out
        }
    }

    const checkTransAndDelFromRepr = (clip, repr) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].list.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                t_in = copy_in.id
                var list_in = representations.value.filter(item => item.id === trans_in)[0].list.filter(item => item.copy_of !== repr)
                representations.value.filter(item => item.id === trans_in)[0].list = list_in
                representations.value.filter(item => item.id === trans_in)[0].c = list_in.length
            } else {
                console.error(`checkTransAndDelFromRepr: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].list.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                t_out = copy_out.id
                var list_out = representations.value.filter(item => item.id === trans_out)[0].list.filter(item => item.copy_of !== repr)
                representations.value.filter(item => item.id === trans_out)[0].list = list_out
                representations.value.filter(item => item.id === trans_out)[0].c = list_out.length
            } else {
                console.error(`checkTransAndDelFromRepr: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        // TODO: LABELS

        console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }

    }

    const checkTransAndDelDist = (clip, repr) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].others.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                t_in = copy_in.id
                var others_in = representations.value.filter(item => item.id === trans_in)[0].others.filter(item => item.copy_of !== repr)
                representations.value.filter(item => item.id === trans_in)[0].others = others_in
            } else {
                console.error(`checkTransAndDelDist: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].others.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                t_out = copy_out.id
                var others_out = representations.value.filter(item => item.id === trans_out)[0].others.filter(item => item.copy_of !== repr)
                representations.value.filter(item => item.id === trans_out)[0].others = others_out
            } else {
                console.error(`checkTransAndDelDist: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        // TODO: LABELS

        console.log(representations.value)

        return { 
            in: t_in, 
            out: t_out
        }

    }

    const checkTransAndDelLbl = (clip, repr) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        //console.log(trans_in, trans_out)

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].labels.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                t_in = copy_in.id
                var labels_in = representations.value.filter(item => item.id === trans_in)[0].labels.filter(item => item.copy_of !== repr)
                representations.value.filter(item => item.id === trans_in)[0].labels = labels_in
            } else {
                console.error(`checkTransAndDelLbl: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].labels.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                t_out = copy_out.id
                var labels_out = representations.value.filter(item => item.id === trans_out)[0].labels.filter(item => item.copy_of !== repr)
                representations.value.filter(item => item.id === trans_out)[0].labels = labels_out
            } else {
                console.error(`checkTransAndDelLbl: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }

    }

    // check if transition and modify representation property of first level
    const checkTransAndModifyRepr = (clip, repr, property, value) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].list.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                copy_in[property] = value
                t_in = copy_in.id
            } else {
                console.error(`checkTransAndModifyRepr: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].list.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                copy_out[property] = value
                t_out = copy_out.id
            } else {
                console.error(`checkTransAndModifyRepr: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }

    }

    // check if transition and modify representation property of second level (inside properties) level
    const checkTransAndModifyReprProp = (clip, repr, property, value) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].list.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                copy_in.properties[property] = value

                // if style, set radius
                if(property === 'style') {
                    const newR_in = globals.style.filter(item => item.id === value.id)[0].radius ? globals.style.filter(item => item.id === value.id)[0].radius.def : null
                    copy_in.properties.radius = newR_in
                }

                t_in = copy_in.id
            } else {
                console.error(`checkTransAndModifyReprProp: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].list.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                copy_out.properties[property] = value

                // if style, set radius
                if(property === 'style') {
                    const newR_out = globals.style.filter(item => item.id === value.id)[0].radius ? globals.style.filter(item => item.id === value.id)[0].radius.def : null
                    copy_out.properties.radius = newR_out
                }

                t_out = copy_out.id
            } else {
                console.error(`checkTransAndModifyReprProp: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        //console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }

    }

    const checkTransAndModifyDist = (clip, repr, property, value) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].others.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                copy_in.properties[property] = value
                t_in = copy_in.id
            } else {
                console.error(`checkTransAndModifyDist: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].others.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                copy_out.properties[property] = value
                t_out = copy_out.id
            } else {
                console.error(`checkTransAndModifyDist: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }

    }

    const checkTransAndModifyLbl = (clip, repr, property, value) => {

        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        var t_in = null
        if(trans_in) {
            const copy_in = representations.value.filter(item => item.id === trans_in)[0].labels.filter(item => item.copy_of === repr)[0]
            if(copy_in) {
                copy_in.properties[property] = value
                t_in = copy_in.id
            } else {
                console.error(`checkTransAndModifyLbl: no transition clone of ${repr} found in trans_in ${trans_in}, skipping`)
            }
        }
        var t_out = null
        if(trans_out) {
            const copy_out = representations.value.filter(item => item.id === trans_out)[0].labels.filter(item => item.copy_of === repr)[0]
            if(copy_out) {
                copy_out.properties[property] = value
                t_out = copy_out.id
            } else {
                console.error(`checkTransAndModifyLbl: no transition clone of ${repr} found in trans_out ${trans_out}, skipping`)
            }
        }

        console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }

    }

    // update main representation property 
    const updateRepresentationProp = (parent, prop, value) => {
        representations.value.filter(item => item.id === parent)[0][prop] = value
    }

    // update 1st level property from representation
    const updateRepresentationList = (parent, child, prop, value) => {
        representations.value.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0][prop] = value

        //console.log(representations)
    }

    /*const getAllRepresentationsFromClip = (clip) => {
        var rs = representations.value.filter(item => item.id === clip)[0].list
                    .map(item => item.id)

        return rs
    }*/

    const insertTransitionToRepresentations = (new_trans_name, kfPair) => {

        //console.log(new_trans_name, kfPair)

        // get clips from kf1 and kf2 (see cloneRepresentationFromClip)
        var clp1 = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === kfPair.kfs[0].clip)[0]));
        var clp2 = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === kfPair.kfs[1].clip)[0]));

        var new_list = [...clp1.list, ...clp2.list]
        var new_others = [...clp1.others, ...clp2.others]
        var new_labels = [...clp1.labels, ...clp2.labels]

        var trajectory1 = clp1.trajectory
        var trajectory2 = clp2.trajectory

        let c = 1
        new_list.forEach(item => {
            item.initial = item.id.includes(kfPair.kfs[0].clip)
            item.copy_of = item.id
            item.copy_of_parent = item.initial ? kfPair.kfs[0].clip : kfPair.kfs[1].clip
            item.id = `${new_trans_name}.${c}`
            item.name = `${new_trans_name}.${c}`
            c ++
        })
        new_others.forEach(item => {
            item.initial = item.id.includes(kfPair.kfs[0].clip)
            var id = item.id.match(globals.timeline.m_regex)[3]
            const uuid = Math.random().toString(36).slice(-6)
            item.copy_of = item.id
            item.copy_of_parent = item.initial ? kfPair.kfs[0].clip : kfPair.kfs[1].clip

            var suffix = (item.id.indexOf('dist') !== -1) ? 'dist' : 'angle'
            item.id = `${new_trans_name}.${suffix}.${uuid}`
            item.name = `${new_trans_name}.${suffix}.${uuid}`
            item.properties.name = `${new_trans_name}.${suffix}.${uuid}`

            var type = (item.id.indexOf('dist') !== -1) ? 'distances' : 'angles'
        })
        new_labels.forEach(item => {
            item.initial = item.id.includes(kfPair.kfs[0].clip)
            const uuid = Math.random().toString(36).slice(-6)
            item.copy_of = item.id
            item.copy_of_parent = item.initial ? kfPair.kfs[0].clip : kfPair.kfs[1].clip

            item.id = `${new_trans_name}.label.${uuid}`
            item.name = `${new_trans_name}.label.${uuid}`
        })

        // get list and others from both clips, merge and update count
        const trans = {
            id: new_trans_name,
            type: 'trans',
            init: kfPair.kfs[0].clip,
            end: kfPair.kfs[1].clip,
            list: new_list,
            // TODO TRAJECTORIES!!!!!
            init_traj: trajectory1,
            end_traj: trajectory2,
            others: new_others,
            labels: new_labels,
            count: new_list.length
        }

        /*console.log(new_trans_name)
        console.log(labels.value)
        console.log(labels.value.filter(item => item.repr === new_trans_name))

        labels.value.forEach(item => console.log(item.repr))*/

        // add new transition to representations object
        representations.value.push(trans)

        // update prev and next clip
        representations.value.filter(item => item.id === kfPair.kfs[0].clip)[0].trans_out = new_trans_name
        representations.value.filter(item => item.id === kfPair.kfs[1].clip)[0].trans_in = new_trans_name

        console.log(representations.value)

        return trans
        
    }

    const insertFadeToRepresentations = (new_trans_name, clip, type) => {

        //console.log(new_trans_name, kfPair)

        const initial = type === 'out'

        // get clip from kf (see cloneRepresentationFromClip)
        var clp = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === clip)[0]));
        //var clp2 = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === kfPair.kfs[1].clip)[0]));

        var new_list = [...clp.list]
        var new_others = [...clp.others]
        var new_labels = [...clp.labels]

        var trajectory = clp.trajectory

        let c = 1
        new_list.forEach(item => {
            item.initial = initial
            item.copy_of = item.id
            item.copy_of_parent = clip
            item.id = `${new_trans_name}.${c}`
            item.name = `${new_trans_name}.${c}`
            c ++
        })
        new_others.forEach(item => {
            item.initial = initial
            var id = item.id.match(globals.timeline.m_regex)[3]
            const uuid = Math.random().toString(36).slice(-6)
            item.copy_of = item.id
            item.copy_of_parent = clip

            var suffix = (item.id.indexOf('dist') !== -1) ? 'dist' : 'angle'
            item.id = `${new_trans_name}.${suffix}.${uuid}`
            item.name = `${new_trans_name}.${suffix}.${uuid}`
            item.properties.name = `${new_trans_name}.${suffix}.${uuid}`

            var type = (item.id.indexOf('dist') !== -1) ? 'distances' : 'angles'
        })
        new_labels.forEach(item => {
            item.initial = initial
            const uuid = Math.random().toString(36).slice(-6)
            item.copy_of = item.id
            item.copy_of_parent = clip

            item.id = `${new_trans_name}.label.${uuid}`
            item.name = `${new_trans_name}.label.${uuid}`
        })

        // get list and others from both clips, merge and update count
        const trans = {
            id: new_trans_name,
            type: 'trans',
            init: type === 'out' ? clip : null,
            end: type === 'in' ? clip : null,
            list: new_list,
            // TODO TRAJECTORIES
            trajectory: trajectory,
            others: new_others,
            labels: new_labels,
            count: new_list.length
        }

        //trans[type === 'in' ? 'init_traj' : 'end_traj'] = trajectory

        //console.log(trans)

        // add new transition to representations object
        representations.value.push(trans)

        // update prev and next clip
        representations.value.filter(item => item.id === clip)[0][`trans_${type}`] = new_trans_name
        //representations.value.filter(item => item.id === kfPair.kfs[1].clip)[0].trans_in = new_trans_name

        console.log(representations.value)

        return trans
        
    }

    const cloneRepresentationFromClip = (old_clip, new_clip) => {

        // create a non-mutable copy of the old_clip representations
        var clp = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === old_clip)[0]));

        // modifiy with new_clip data
        clp.id = new_clip
        clp.trans_in = null
        clp.trans_out = null
        clp.list.forEach(item => {
            item.id = item.id.replace(old_clip, new_clip)
            item.name = item.name.replace(old_clip, new_clip)
        })
        clp.others.forEach(item => {
            var id = item.id.match(globals.timeline.m_regex)[3]
            const uuid = Math.random().toString(36).slice(-6)

            item.id = item.id.replace(old_clip, new_clip).replace(id, uuid)
            item.name = item.name.replace(old_clip, new_clip).replace(id, uuid)
            item.properties.name = item.properties.name.replace(old_clip, new_clip).replace(id, uuid)

            var type = (item.id.indexOf('dist') !== -1) ? 'distances' : 'angles'
        })
        var lbls = []
        clp.labels.forEach(item => {
            var id = item.id.match(globals.timeline.m_regex)[3]
            const uuid = Math.random().toString(36).slice(-6)

            item.id = item.id.replace(old_clip, new_clip).replace(id, uuid)
            item.name = item.name.replace(old_clip, new_clip).replace(id, uuid)

            lbls.push({
                old: id,
                new: uuid
            })

        })

        // add to representations object
        representations.value.push(clp)

        //console.log(representations.value)

        // returns new clip
        return { clip: clp, labels: lbls }

    }

    const cloneRepresentationFromList = (clip, child) => {
        var r = representations.value.filter(item => item.id === clip)[0].list.filter(item => item.id === child)[0]
        //representations.filter(item => item.id === parent)[0].list = list

        var c = representations.value.filter(item => item.id === clip)[0].count
        c ++
        var name = `${clip}.${c}`
        var props = {
            selection: r.properties.selection,
            selectionText: r.properties.selectionText,
            style: r.properties.style,
            radius: r.properties.radius,
            colorScheme: r.properties.colorScheme,
            color: r.properties.color,
            opacity: r.properties.opacity,
            distBased: r.properties.distBased,
            distance: r.properties.distance,
            distSelection: r.properties.distSelection,
            wholeRes: r.properties.wholeRes
        }
        console.log(`cloning new representation ${name} from ${r.id}`)
        representations.value.filter(item => item.id === clip)[0].list
            .push({ 
                id: name,
                name: name,
                show: true,
                visible: true,
                properties: props
            })
        updateRepresentationProp(clip, 'count', c)

        //console.log(representations.value)

        return { name, props }
    }

    // update representation property
    const updateRepresentationListProp = (parent, child, prop, value) => {
        //console.log(child)
        representations.value.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0].properties[prop] = value

        //console.log(representations)
    }

    const removeClipStorage = (clip) => {

        const clip_id = clip.match(globals.timeline.r_regex)[1]
        
        // CHECK IF TRANS before removing
        const clp = representations.value.filter(item => item.id === clip)[0]
        const trans = {
            in: clp.trans_in,
            out: clp.trans_out
        }

        // representations list from the clip to remove (NOT NECESSARY???)
        //var reprs_list = representations.value.filter(item => item.id === clip)[0].list
        // remove clip from "representations"
        representations.value = representations.value.filter(item => item.id !== clip)

        // remove clip from representationNames
        const { [clip_id]: foo, ...rest } = representationNames
        representationNames = rest

        // remove clip keyframes from mappedKeyframes
        delClipKeyframes(clip)

        // remove clip frames from mappedFrames
        delClipFrames(clip)

        // remove clip from storedRepresentations
        storedRepresentations = storedRepresentations.filter(item => item.id !== clip)

        if(storedRepresentations.length === 1) setProperty('removeClipEnabled', false)

        delete timelineGroups[clip]

        return trans

        //return reprs_list
    }

    const removeCaptionStorage = (caption) => {

        const caption_id = caption.match(globals.timeline.capt_regex)[1]
        
        // remove caption from "captions"
        captions.value = captions.value.filter(item => item.id !== caption)

        // remove caption from captionNames
        const { [caption_id]: foo, ...rest } = captionNames
        captionNames = rest

        // remove caption keyframes from mappedKeyframes
        delCaptionKeyframes(caption)

        // remove caption frames from mappedFrames
        delCaptionFrames(caption)

        // remove caption from storedCaptions
        storedCaptions = storedCaptions.filter(item => item.id !== caption)

        if(storedCaptions.length === 0) {
            setProperty('removeClipEnabled', false)
            setProperty('firstCaption', false)
            setCurrentCaption('caption_1')
        }

        delete timelineGroups[caption]

    }

    const removeTransitionStorage = (trans) => {

        const trans_id = trans.match(globals.timeline.t_regex)[1]
        
        const trans_params = representations.value.filter(item => item.id === trans)[0]
        //console.log(trans_params.init, trans_params.end)
        if(trans_params.init) {
            const init_clip = representations.value.filter(item => item.id === trans_params.init)[0]
            if(init_clip) init_clip.trans_out = null
            else console.error(`removeTransitionStorage: init clip ${trans_params.init} not found, skipping`)
        }
        if(trans_params.end) {
            const end_clip = representations.value.filter(item => item.id === trans_params.end)[0]
            if(end_clip) end_clip.trans_in = null
            else console.error(`removeTransitionStorage: end clip ${trans_params.end} not found, skipping`)
        }

        // representations list from the trans to remove (NOT NECESSARY???)
        //var reprs_list = representations.value.filter(item => item.id === trans)[0].list
        // remove trans from "representations"
        representations.value = representations.value.filter(item => item.id !== trans)

        console.log(representations.value)

        // remove trans from transitionNames
        const { [trans_id]: foo, ...rest } = transitionNames
        transitionNames = rest

        // remove trans keyframes from mappedKeyframes
        delClipKeyframes(trans)

        // remove trans frames from mappedFrames
        delClipFrames(trans)

        // remove clip from storedRepresentations
        storedRepresentations = storedRepresentations.filter(item => item.id !== trans)

        if(storedRepresentations.length === 1) setProperty('removeClipEnabled', false)

        delete timelineGroups[trans]

        //return reprs_list
    }

    // removes traces of removed clip if transitions affected
    const cleanClipStorage = (clip, trans) => {

        // remove clip from init / end
        const t = representations.value.filter(item => item.id === trans)[0]

        if(t.init === clip) t.init = null
        if(t.end === clip) t.end = null

        // get transitions names to be removed
        const tr = representations.value.filter(item => item.id === trans)[0]
                    .list.filter(item => item.copy_of.includes(clip))
                    .map(item => item.id)

        // clean trans representations
        representations.value.filter(item => item.id === trans)[0].list = representations.value.filter(item => item.id === trans)[0]
                                                                                    .list.filter(item => !item.copy_of.includes(clip))

        // get measurements names to be removed
        const mr = representations.value.filter(item => item.id === trans)[0]
                    .others.filter(item => item.copy_of.includes(clip))
                    .map(item => item.id)

        // clean trans measurements
        representations.value.filter(item => item.id === trans)[0].others = representations.value.filter(item => item.id === trans)[0]
                                                                                    .others.filter(item => !item.copy_of.includes(clip))

        // get measurements names to be removed
        const lr = representations.value.filter(item => item.id === trans)[0]
                    .labels.filter(item => item.copy_of.includes(clip))
                    .map(item => item.id)

        // clean trans labels
        representations.value.filter(item => item.id === trans)[0].labels = representations.value.filter(item => item.id === trans)[0]
                                                                                    .labels.filter(item => !item.copy_of.includes(clip))

        //console.log(representations.value)

        return {
            transitions: tr,
            measurements: mr,
            labels: lr
        }

    }

    const getMaxRepresentationNames = () => {
        var keys = Object.keys(representationNames);
        // getting max clip id (repr_X)
        var max_repr = parseInt(Math.max(...keys))

        //console.log(keys, Math.max(...keys), max_repr)

        return max_repr
    }

    const getMaxCaptionNames = () => {

        if(Object.keys(captionNames).length === 0) return 0;

        var keys = Object.keys(captionNames);
        // getting max clip id (repr_X)
        var max_repr = parseInt(Math.max(...keys))

        //console.log(keys, Math.max(...keys), max_repr)

        return max_repr
    }

    const getLastRepresentationNames = () => {
        var max_repr = getMaxRepresentationNames()
        var last_repr = representationNames[max_repr][0].match(globals.timeline.c_regex)[1]

        return last_repr
    }

    // this function has been created because the reactivity of "representations" doesn't work always 
    const getClipRepresentations = (clip) => {
        //console.log(representations)

        let list
        try {
            list = representations.value.filter(item => item.id === clip)[0].list
        } catch (e) {
            list = representations.value[0].list
        }

        return list

        //return representations.value.filter(item => item.id === clip)[0].list
    }

    /* CAPTIONS */

    const getCaptionProperties = (caption) => {
        return captions.value.filter(item => item.id === caption)[0].props
    }

    const updateCaptionStorage = (caption, props) => {
        captions.value.filter(item => item.id === caption)[0].props = props
    }

    /* TRANSITIONS */

    const checkIfSuitableForTransition = (kf1, kf2) => {

        var arrayTimes = Object.keys(mappedKeyframes)
        arrayTimes = arrayTimes.map((item) => parseInt(item))

        var index1 = arrayTimes.indexOf(kf1.val)
        var index2 = arrayTimes.indexOf(kf2.val)

        if((index2 === index1 + 1) || (index2 === index1 - 1)) {
            var diff = arrayTimes[index2] - arrayTimes[index1]

            // reorder kf's depending on indexes
            // related to issue clip id lower than previous one: https://trello.com/c/uu9LxlL8
            var kfs = index2 === index1 + 1 ? [kf1, kf2] : [kf2, kf1]

            if(Math.abs(diff) > globals.representations.t_gap) return { consecutive: true, gap: true, kfs: kfs }
            else return { consecutive: true, gap: false, kfs: kfs }
        } else {
            return { consecutive: false, gap: false }
        }

    }

    const getMaxtransitionNames = () => {
        var max_trans
        if(Object.keys(transitionNames).length > 0) {
            var keys = Object.keys(transitionNames);
            // getting max clip id (repr_X)
            max_trans = parseInt(Math.max(...keys))

            //console.log(keys, Math.max(...keys), max_trans)
        } else {
            max_trans = 0
        }

        console.log(transitionNames)

        return max_trans
    }

    const getLastTransitionNames = () => {
        var max_trans = getMaxtransitionNames()
        var last_trans = transitionNames[max_trans][0].match(globals.timeline.ct_regex)[1]

        return last_trans
    }

    const transitionExists = (kfPair) => {
        var t = representations.value.filter(item => item.type === 'trans')
                             .filter(item => (item.init === kfPair.kfs[0].clip && item.end === kfPair.kfs[1].clip))

        return !(t.length === 0)
    }

    const transitionExistsSingle = (clip, type) => {
        var t = representations.value.filter(item => item.type === 'trans')
                             .filter(item => (item[type] === clip))

        return !(t.length === 0)
    }

    const getTransitionTypes = (trans) => {

        //console.log(representations)

        const repr_types = representations.value.filter(item => item.id === trans)[0].list
                                .map((item) => ({ 
                                    id: item.id,
                                    initial: item.initial,
                                    visible: item.visible,
                                    opacity: item.properties.opacity
                                }))

        const measures_types = representations.value.filter(item => item.id === trans)[0].others
                                .map((item) => ({ 
                                    id: item.id,
                                    initial: item.initial,
                                    visible: item.visible,
                                    opacity: .5
                                }))
        
        //console.log(measures_types)

        return [...repr_types, ...measures_types]

    }

    const getTransitionProperties = (trans) => {
        return representations.value.filter(item => item.id === trans)[0]
    }

    const getStorage = () => {
        //console.log(representations.value)
        return {
            representations: representations.value,
            storedRepresentations: storedRepresentations, 
            representationNames: representationNames,
            transitionNames: transitionNames,
            mappedKeyframes: mappedKeyframes,
            mappedFrames: mappedFrames,
            captions: captions.value,
            storedCaptions: storedCaptions, 
            captionNames: captionNames,
            mappedKeyframesC: mappedKeyframesC,
            mappedFramesC: mappedFramesC,
            timelineGroups: timelineGroups,
            entityCounter: entityCounter
        }
    }

    // computes a safe starting counter value for a project file saved before
    // entityCounter existed -- takes the highest existing per-kind numeric id
    // (repr_N/trans_N/caption_N) so newly-generated ids can never collide with ones
    // already in the file, until the real id-format migration (Phase 7b-iv) runs
    const computeInitialEntityCounter = (_representationNames, _transitionNames, _captionNames) => {
        const nums = [
            ...Object.keys(_representationNames || {}),
            ...Object.keys(_transitionNames || {}),
            ...Object.keys(_captionNames || {})
        ].map(Number).filter(n => !isNaN(n))
        return nums.length ? Math.max(...nums) : 1
    }

    const setStructureStorage = (
        _representations,
        _storedRepresentations,
        _representationNames,
        _transitionNames,
        _mappedKeyframes,
        _mappedFrames,
        _captions,
        _storedCaptions,
        _captionNames,
        _mappedKeyframesC,
        _mappedFramesC,
        _timelineGroups,
        _entityCounter) => {

        entityCounter = (typeof _entityCounter === 'number')
            ? _entityCounter
            : computeInitialEntityCounter(_representationNames, _transitionNames, _captionNames)

        representations.value = null
        representations.value = _representations

        storedRepresentations = []
        _storedRepresentations.forEach(item => storedRepresentations.push(item));

        representationNames = {}
        for (const [key, value] of Object.entries(_representationNames)) representationNames[key] = value

        transitionNames = {}
        for (const [key, value] of Object.entries(_transitionNames)) transitionNames[key] = value

        mappedKeyframes = {}
        //Object.assign(mappedKeyframes, {})
        for (const [key, value] of Object.entries(_mappedKeyframes)) mappedKeyframes[key] = value

        mappedFrames = {}
        //Object.assign(mappedFrames, {})
        for (const [key, value] of Object.entries(_mappedFrames)) mappedFrames[key] = value

        captions.value = null
        captions.value = _captions

        storedCaptions = []
        _storedCaptions.forEach(item => storedCaptions.push(item));

        captionNames = {}
        for (const [key, value] of Object.entries(_captionNames)) captionNames[key] = value

        mappedKeyframesC = {}
        //Object.assign(mappedKeyframesC, {})
        for (const [key, value] of Object.entries(_mappedKeyframesC)) mappedKeyframesC[key] = value

        mappedFramesC = {}
        //Object.assign(mappedFramesC, {})
        for (const [key, value] of Object.entries(_mappedFramesC)) mappedFramesC[key] = value

        timelineGroups = {}
        for (const [key, value] of Object.entries(_timelineGroups)) timelineGroups[key] = value

        /*console.log(representations.value)
        console.log(storedRepresentations)
        console.log(representationNames)
        console.log(mappedKeyframes)
        console.log(mappedFrames)
        console.log(timelineGroups)*/

    }

    const resetStructureStorage = () => {

        entityCounter = 1

        representations.value = [{
            id: globals.representations.first_name,
            type: 'clip',
            trans_in: null,
            trans_out: null,
            list: [
                { 
                    id: `${globals.representations.first_name}.1`,
                    name: `${globals.representations.first_name}.1`,
                    show: true,
                    visible: true,
                    properties: {
                        selection: globals.representations.initSettings.selection,
                        selectionText: '',
                        style: globals.representations.initSettings.style,
                        radius: globals.representations.initSettings.radius,
                        colorScheme: globals.representations.initSettings.colorScheme,
                        color: globals.representations.initSettings.color,
                        opacity: globals.representations.initSettings.opacity,
                        distBased: globals.representations.initSettings.distBased,
                        distance: globals.representations.initSettings.distance,
                        distSelection: '',
                        wholeRes: globals.representations.initSettings.wholeRes
                    }
                }
            ],
            trajectory: { 
                status: false,
                settings: JSON.parse(JSON.stringify(globals.representations.trajSettings)),
                settingsFit: JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
            },
            others: [],
            labels: [],
            count: 1
        }]

        storedRepresentations = []

        representationNames = {}

        transitionNames = {}

        mappedKeyframes = {}

        mappedFrames = {}

        captions.value = []

        storedCaptions = []

        captionNames = {}

        mappedKeyframesC = {}

        mappedFramesC = {}

        timelineGroups = {}

    }

    const checkRepresentationVisibility = (clip, repr) => {

        let visibility
        try {
            visibility = representations.value.filter(item => item.id === clip)[0].list
                                                .filter(item => item.id === repr)[0].visible
        } catch(e) {
            visibility = undefined
        }

        return visibility
    }

    const getNumberOfClips = () => {
        return representations.value.length
    }

    const getNumberOfOnlyClips = () => {
        const nc = representations.value.filter(item => item.type !== 'trans')
        return nc.length
    }

    const getFirstClip = () => {
        return representations.value[0].id
    }
        
    const getFirstRepresentation = () => {
        return representations.value[0].list[0].id
    }

    const getTransitionInitEnd = (trans) => {
        const t = representations.value.filter(item => item.id === trans)[0]

        return {
            id: t.id,
            init: t.init,
            end: t.end
        }
    }

    const getClipSettings = (clip) => {
        return representations.value.filter(item => item.id === clip)[0]
    }

    const checkIfTimerInClip = (kf, time) => {
        var clip = getKeyframeInfo(kf).parentId
        var t1 = Object.keys(mappedKeyframes).find(key => mappedKeyframes[key] === `kf_${clip}_1`)
        var t2 = Object.keys(mappedKeyframes).find(key => mappedKeyframes[key] === `kf_${clip}_2`)
        return (time >= t1 && time <= t2)
    }

    // update keyframe time value with direction (moveFrames function)
    const setKFTime = (kf_id, dir, type) => {
        const row = type === 'kfs' ? getProperty('currentFile') : globals.timeline.captions
        var time_val = timelineModel.rows.filter(item => item.id === row)[0]
                                        .keyframes.filter(item => item.id === kf_id)[0].val + timelineStep.value * dir
        timelineModel.rows.filter(item => item.id === row)[0]
                    .keyframes.filter(item => item.id === kf_id)[0].val = time_val

        return time_val
    }

    // update keyframe time value (fitToTimeline function)
    const setKFTimeTrj = (kf_id, time_val) => {
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                    .keyframes.filter(item => item.id === kf_id)[0].val = time_val
    }

    const getKFMin = (kf_id, type) => {
        const row = type === 'kfs' ? getProperty('currentFile') : globals.timeline.captions
        return timelineModel.rows.filter(item => item.id === row)[0]
                    .keyframes.filter(item => item.id === kf_id)[0].min
    }

    const getKFMax = (kf_id, type) => {
        const row = type === 'kfs' ? getProperty('currentFile') : globals.timeline.captions
        return timelineModel.rows.filter(item => item.id === row)[0]
                    .keyframes.filter(item => item.id === kf_id)[0].max
    }

    const getTrajectoryClip = (clip) => {
        return representations.value.filter(item => item.id === clip)[0].trajectory
    }

    const setTrajectoryStatus = (clip, status) => {
        representations.value.filter(item => item.id === clip)[0].trajectory.status = status
    }
    
    const getTrajectoryStatus = (clip) => {
        //console.log(clip, representations.value)
        return representations.value.filter(item => item.id === clip)[0].trajectory.status
    }

    const getTransTrajectoryStatus = (clip, type) => {

        if(representations.value.filter(item => item.id === clip)[0].init === null || representations.value.filter(item => item.id === clip)[0].end === null) {
            return representations.value.filter(item => item.id === clip)[0].trajectory.status
        } else {
            console.log(type)
            //console.log(representations.value.filter(item => item.id === clip)[0][`${type}_traj`])
            return representations.value.filter(item => item.id === clip)[0][`${type}_traj`].status
        }
    }

    const setTrajectorySettings = (clip, settings) => {
        representations.value.filter(item => item.id === clip)[0].trajectory.settings = settings
    }

    const setTrajectorySettingsProp = (clip, property, value) => {
        representations.value.filter(item => item.id === clip)[0].trajectory.settings[property] = value

        /*console.log(clip, property, value)
        console.log(representations.value.filter(item => item.id === clip)[0].trajectory.settings[property])
        console.log(representations.value)*/

    }

    const setTrajectorySettingsFit = (clip, settings) => {
        representations.value.filter(item => item.id === clip)[0].trajectory.settingsFit = settings
    }

    const setTrajectorySettingsPropFit = (clip, property, value) => {
        representations.value.filter(item => item.id === clip)[0].trajectory.settingsFit[property] = value
    }

    const getTrajectorySettingsPropFit = (clip, property) => {
        return representations.value.filter(item => item.id === clip)[0].trajectory.settingsFit[property]
    }

    const setAllFrameCount = (fc) => {
        representations.value.forEach(rpr => {
            if('trajectory' in rpr) rpr.trajectory.settingsFit.frameCount = fc
            
            if('init_traj' in rpr) rpr.init_traj.settingsFit.frameCount = fc
            if('end_traj' in rpr) rpr.end_traj.settingsFit.frameCount = fc
        })
        //console.log(representations.value)
    }

    // resets trajectory settings for new clip but preserving range & frameCount
    const adjustTrajectorySettings = (prev_cl, new_cl) => {
        const prev_traj_settings = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === prev_cl)[0].trajectory))
        const frameCount = prev_traj_settings.settingsFit.frameCount
        prev_traj_settings.status = false
        prev_traj_settings.settings = JSON.parse(JSON.stringify(globals.representations.trajSettings))
        prev_traj_settings.settings.range = [1, frameCount]
        prev_traj_settings.settings.frameCount = frameCount
        prev_traj_settings.settingsFit = JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
        prev_traj_settings.settingsFit.range = [1, frameCount]
        prev_traj_settings.settingsFit.frameCount = frameCount

        representations.value.filter(item => item.id === new_cl)[0].trajectory = prev_traj_settings

        //console.log(representations.value)
    }

    const getAllKeyframes = (trans = false) => {

        let allKFs = []
        storedRepresentations.forEach(item => {
            allKFs.push(...item.keyframes)
        })

        allKFs = allKFs.map((item) => ({ 
            id: item.id,
            val: item.val,
            orientation: item.orientation
        }))

        if(!trans) allKFs = allKFs.filter(item => getKeyframeInfo(item.id)?.parentKind !== 'transition')

        return JSON.parse(JSON.stringify(allKFs))
    } 

    const getAllKeyframesC = () => {

        let allKFs = []
        storedCaptions.forEach(item => {
            allKFs.push(...item.keyframes)
        })

        allKFs = allKFs.map((item) => ({ 
            id: item.id,
            val: item.val,
            orientation: item.orientation
        }))

        return JSON.parse(JSON.stringify(allKFs))
    } 

    const reassociateClipTrans = (transition_to_associate, clip_to_associate, trans_type, clip_type) => {

        // go to representations > transition and get init / end (the one to modify), save as clip_to_discard
        let clip_to_discard = representations.value.filter(item => item.id === transition_to_associate)[0][clip_type]
        console.log('clip to discard ' + clip_to_discard)

        // go to representations > transition and modify init / end with clip_to_associate -- must run
        // even when clip_to_discard is null (a transition orphaned by a clip removal, being
        // re-associated to a *new* clip), otherwise the transition/clip never actually get linked
        // in storage even though the clone representations below still get drawn
        representations.value.filter(item => item.id === transition_to_associate)[0][clip_type] = clip_to_associate

        // go to representations > clip_to_associate and put trans_in / trans_out to transition_to_associate
        representations.value.filter(item => item.id === clip_to_associate)[0][`trans_${trans_type}`] = transition_to_associate

        let trans_representations = null
        if(clip_to_discard !== null) {

            // go to representations > clip_to_discard and put trans_in / trans_out to null
            representations.value.filter(item => item.id === clip_to_discard)[0][`trans_${trans_type}`] = null

            // remove all instances of clip_to_discard.N in representations.value.transition.list.copy_of
            trans_representations = cleanClipStorage(clip_to_discard, transition_to_associate)

        }
        
        // get values from clip_to_associate
        var clp1 = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === clip_to_associate)[0]))

        //console.log(representations.value.filter(item => item.id === transition_to_associate)[0].list)

        //const repr_trans_list = []
        const clip_trans_relation = []
        // generate new list of representations for the transition
        clp1.list.forEach(item => {
            
            var repr_trans_item = {}

            var uuid = Math.random().toString(36).slice(-6)
            var trans_id = `${transition_to_associate}.${uuid}`

            clip_trans_relation.push({ clp: item.id, trns: trans_id })

            repr_trans_item.copy_of = item.id
            repr_trans_item.copy_of_parent = clip_to_associate
            repr_trans_item.id = trans_id
            repr_trans_item.name = trans_id
            repr_trans_item.initial = clip_type === 'init'
            repr_trans_item.properties = item.properties
            repr_trans_item.show = item.show
            repr_trans_item.visible = item.visible

            // push into transition list
            representations.value.filter(item => item.id === transition_to_associate)[0].list.push(repr_trans_item)

        })

        // generate new list of labels for the transition
        clp1.labels.forEach(item => {

            var label_trans_item = {}

            label_trans_item.initial = clip_type === 'init'
            const uuid = Math.random().toString(36).slice(-6)
            label_trans_item.copy_of = item.id
            label_trans_item.copy_of_parent = clip_to_associate

            label_trans_item.id = `${transition_to_associate}.label.${uuid}`
            label_trans_item.name = `${transition_to_associate}.label.${uuid}`
            label_trans_item.properties = item.properties

            // push into transition list
            representations.value.filter(item => item.id === transition_to_associate)[0].labels.push(label_trans_item)
        })

        // generate new list of measurements for the transition
        clp1.others.forEach(item => {

            var other_trans_item = {}

            other_trans_item.initial = clip_type === 'init'
            var id = item.id.match(globals.timeline.m_regex)[3]
            const uuid = Math.random().toString(36).slice(-6)
            other_trans_item.copy_of = item.id
            other_trans_item.copy_of_parent = clip_to_associate
            other_trans_item.properties = JSON.parse(JSON.stringify(item.properties))
            other_trans_item.show = item.show
            other_trans_item.visible = item.visible

            var suffix = (item.id.indexOf('dist') !== -1) ? 'dist' : 'angle'
            other_trans_item.kind = suffix
            if(suffix === 'dist') other_trans_item.dist = item.dist
            else other_trans_item.angle = item.angle
            other_trans_item.id = `${transition_to_associate}.${suffix}.${uuid}`
            other_trans_item.name = `${transition_to_associate}.${suffix}.${uuid}`
            other_trans_item.properties.name = `${transition_to_associate}.${suffix}.${uuid}`

            var type = (item.id.indexOf('dist') !== -1) ? 'distances' : 'angles'

            // push into transition list
            representations.value.filter(item => item.id === transition_to_associate)[0].others.push(other_trans_item)
        })

        // modify orientation of transition keyframe
        var trans_frame = (clip_type == 'init') ? 1 : 2
        var clip_frame = (clip_type == 'init') ? 2 : 1
        var orientation = storedRepresentations.filter(item => item.id === clip_to_associate)[0].keyframes
                                                .filter(item => item.id === `kf_${clip_to_associate}_${clip_frame}`)[0].orientation

        var m4 = decomposeMatrix4(orientation)
        var new_or = composeMatrix4(m4.translation, m4.rotation, m4.scale)

        storedRepresentations.filter(item => item.id === transition_to_associate)[0]
            .keyframes.filter(item => item.id === `kf_${transition_to_associate}_${trans_frame}`)[0].orientation = new_or

        return { 
            tr: trans_representations, 
            nc: clp1, 
            nt: representations.value.filter(item => item.id === transition_to_associate)[0],
            rel: clip_trans_relation }

    }

    return {
        storedRepresentations,
        representationNames,
        mappedKeyframes,
        mappedFrames,
        mappedKeyframesC,
        mappedFramesC,
        representations,
        getKeyframeInfo,
        getMapKeyFrames,
        getMapKeyFramesC,
        mapFrames,
        mapFramesC,
        checkTimer,
        checkTimerC,
        setClipBounds,
        setCaptionBounds,
        getClipGroupStyle,
        storeNewTransition,
        storeNewFade,
        storeNewRepresentation,
        storeNewCaption,
        //loadProjectRepresentations,
        getStoredRepresentationsList,
        getAllRepresentations,
        getAllCaptions,
        getRowKeyframes,
        getRowKeyframesC,
        getLastKeyframe,
        getKeyframeOrientation,
        getNextTimelineGap,
        getNextTimelineGapC,
        getPrevTimelineGapSingle,
        getNextTimelineGapSingle,
        getFrameOrientation,
        getFrameOpacity,
        checkTransitionSector,
        setKeyframeOrientation,
        setKeyframeValue,
        setKeyframeValueC,
        recalculateMaxMinKF,
        recalculateMaxMinKFC,
        removeRepresentationFromList,
        removeMeasurementFromClip,
        addFirstRepresentation,
        addCaption,
        addNewDistance,
        updateDistance,
        getLabels,
        getLabelsByClip,
        getLabelById,
        getMeasurements,
        addNewRepresentation,
        checkTransAndInsertToRepr,
        checkTransAndInsertDist,
        checkTransAndInsertLbl,
        checkTransAndDelDist,
        checkTransAndDelLbl,
        checkTransAndDelFromRepr,
        checkTransAndModifyRepr,
        checkTransAndModifyReprProp,
        checkTransAndModifyDist,
        checkTransAndModifyLbl,
        updateRepresentationProp,
        updateRepresentationList,
        insertTransitionToRepresentations,
        insertFadeToRepresentations,
        cloneRepresentationFromClip,
        cloneRepresentationFromList,
        updateRepresentationListProp,
        removeClipStorage,
        removeCaptionStorage,
        removeTransitionStorage,
        cleanClipStorage,
        nextEntityId,
        getMaxRepresentationNames,
        getMaxCaptionNames,
        getLastRepresentationNames,
        getClipRepresentations,
        getCaptionProperties,
        updateCaptionStorage,
        checkIfSuitableForTransition,
        getMaxtransitionNames,
        getLastTransitionNames,
        transitionExists,
        transitionExistsSingle,
        getTransitionTypes,
        getTransitionProperties,
        addStorageLabel,
        updateStorageLabel,
        removeStorageLabel,
        getStorage,
        setStructureStorage,
        resetStructureStorage,
        checkRepresentationVisibility,
        getNumberOfClips,
        getNumberOfOnlyClips,
        getFirstClip,
        getFirstRepresentation,
        getTransitionInitEnd,
        getClipSettings,
        checkIfTimerInClip,
        setKFTime,
        setKFTimeTrj,
        getKFMin,
        getKFMax,
        getTrajectoryClip,
        setTrajectoryStatus,
        getTrajectoryStatus,
        getTransTrajectoryStatus,
        setTrajectorySettings,
        setTrajectorySettingsProp,
        setTrajectorySettingsFit,
        setTrajectorySettingsPropFit,
        getTrajectorySettingsPropFit,
        setAllFrameCount,
        adjustTrajectorySettings,
        getAllKeyframes,
        getAllKeyframesC,
        reassociateClipTrans
    }

}