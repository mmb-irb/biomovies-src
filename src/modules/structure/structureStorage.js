import globals from '@/globals'
import { reactive, computed, watch } from 'vue'
import matrixUtils from '@/modules/utils/matrix'
import structureSettings from '@/modules/structure/structureSettings'
import commonUtils from '@/modules/utils/common'
import { fitFrameAt } from '@/modules/timeline/trajectoryFrames'
import { clipSpeed, planTransition } from '@/modules/timeline/transitionFrames'
import { clipColor } from '@/modules/timeline/clipColors'
import { warpTime } from '@/modules/timeline/ripple'

const { settings, getProperty, setProperty, timelineModel, setSaved, setCurrentCaption, registerKeyframeKindResolver } = structureSettings()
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

// Phase 7b-ii-c-1/5: a single monotonic counter, shared across every entity kind
// (clips, transitions, captions, representations, measurements, labels), replacing
// the per-kind "parse every existing id via regex and take the max" mechanism
// (getMaxRepresentationNames/getMaxtransitionNames/getMaxCaptionNames) and the old
// repr_N/trans_N/caption_N/dot-joined-child id shape entirely -- every id generated
// from here on is a flat, opaque `id_N`, with no parent/kind encoded in the string
// (parent comes from nesting, kind from an explicit field). Starts at 2 since the
// bootstrap clip below already consumes id_1 and its first representation already
// consumes id_2 (globals.representations.first_name/first_repr_id) --
// resetStructureStorage() re-syncs this same starting value when a project is
// closed/reset for the same reason.
let entityCounter = 2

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
                    id: globals.representations.first_repr_id,
                    name: globals.representations.first_repr_id,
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
                        wholeRes: globals.representations.initSettings.wholeRes,
                        showInteractions: globals.representations.initSettings.showInteractions
                    }
                }
            ],
            trajectory: {
                status: false,
                settings: JSON.parse(JSON.stringify(globals.representations.trajSettings)),
                settingsFit: JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
            },
            others: [],
            labels: []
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

    // lets structureSettings.js's setKeyframe/setClip keep currentKeyframeKind in sync
    // without a static import back to this file (which would cycle, since this file
    // already imports structureSettings.js) -- see structureSettings.js's
    // registerKeyframeKindResolver for the other half of this. Re-registering on every
    // structureStorage() call is harmless: every instance's getKeyframeInfo closes over
    // the same module-level state and behaves identically.
    registerKeyframeKindResolver((kf) => getKeyframeInfo(kf)?.parentKind)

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
        // delete kf from mappedKeyframes (every entry: a stale duplicate would keep showing it at its old time)
        Object.keys(mappedKeyframes).filter(key => mappedKeyframes[key] === kf).forEach(key => delete mappedKeyframes[key])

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

    // A mappedFrames/mappedFramesC value is `${owner}_${time}` (owner = a clip,
    // transition or caption id). Frames must be matched by that OWNER, exactly --
    // never by substring: `'id_14_1080'.indexOf('id_1') !== -1`, so moving or removing
    // clip `id_1` used to wipe every frame of `id_10`..`id_19` (and `id_3` those of
    // `id_30`..`id_39`, `caption_1` those of `caption_10`..), which is exactly "a
    // transition disappears and nothing is shown on its frames" -- and, since
    // moving the clip back only regenerates the CLIP's own frames, it never came back.
    // Only ever hit the clip/transition pairs whose ids happen to be prefixes of each
    // other, hence "the other 3 connections are fine".
    const ownsFrame = (value, owner) => value.match(globals.timeline.f_regex)?.[1] === owner

    // add single frames
    const mapFrames = (kfs, r) => {

        // search if fs with this r (name) and remove them
        for (const [key, value] of Object.entries(mappedFrames)) {
            if(ownsFrame(value, r)) delete mappedFrames[key]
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
            if(ownsFrame(value, r)) delete mappedFramesC[key]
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
            if(ownsFrame(value, clip)) delete mappedFrames[key]
        }
    }

    // remove caption from frames
    const delCaptionFrames = (caption) => {
        for (const [key, value] of Object.entries(mappedFramesC)) {
            if(ownsFrame(value, caption)) delete mappedFramesC[key]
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
            const representation = mappedFrames[t].match(globals.timeline.f_regex)[1]
            const parentKind = representations.value.filter(item => item.id === representation)[0]?.type === 'trans' ? 'transition' : 'clip'
            return { type: 'fr', representation: representation, parentKind: parentKind }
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
        transitionNames[name] = [`${name}.1`]
        addMapKeyframes([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFrames([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)

    }

    // `length`: how long the fade is (ms); the UI's fades take t_gap, the commands' any (modules/commands)
    const storeNewFade = (name, kf, type, min = null, max = null, length = globals.representations.t_gap) => {
        
        const time = type === 'in'?
        [
            kf.val - timelineStep.value - length,
            kf.val - timelineStep.value,
            
        ] :
        [
            kf.val + timelineStep.value,
            kf.val + timelineStep.value + length,
            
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
        transitionNames[name] = [`${name}.1`]
        addMapKeyframes([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }])
        mapFrames([ { [time[0]]: `kf_${name}_1` }, { [time[1]]: `kf_${name}_2` }], name)

    }

    // The colour of every clip, by id (timeline/clipColors.js): its structure's hue (one structure per project for now),
    // in the tone of its place along the row. Worked out from the clips' positions each time, never stored, so it
    // follows splits, joins and insertions, and projects saved with the old random colours are recoloured.
    const getClipColors = () => {
        const theme = getProperty('theme') === 'light' ? 'light' : 'dark'
        const clips = representations.value
            .filter(item => item.type === 'clip')
            .map(item => ({ id: item.id, start: storedRepresentations.find(stored => stored.id === item.id)?.keyframes[0]?.val ?? 0 }))
            .sort((a, b) => a.start - b.start)
        return new Map(clips.map((item, position) => [item.id, clipColor(0, position, theme)]))
    }

    // the group of a clip on the timeline, with its colour as drawn now (the left border of its panels:
    // DynamicRepresentation.vue, TrajectoryControls.vue), not the one saved with it
    const getClipGroupStyle = (clip) => {
        return { ...timelineGroups[clip], color: getClipColors().get(clip) || timelineGroups[clip]?.color }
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
        representationNames[name] = [`${name}.1`]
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

        captionNames[name] = [`${name}`]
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

    // Which own model + structure (molstar/useComponents.js, "owner") a representation is drawn in: its clip's id, or,
    // for a transition's copy, `${transitionId}:init` (copy of the clip before it) / `${transitionId}:end` (of the clip
    // after it). null when the representation is not in storage (yet).
    const getRepresentationOwnerKey = (repname) => {
        for(const entry of representations.value) {
            const item = entry.list.find(o => o.name === repname || o.id === repname)
            if(!item) continue
            return entry.type === 'trans' ? `${entry.id}:${item.initial ? 'init' : 'end'}` : entry.id
        }
        return null
    }

    const getAllCaptions = () => {
        return captions.value
    }

    // the descriptions' keyframes ({ id, keyframes }): `storedCaptions` is reassigned when one is removed, so the array
    // exported below can be an old one
    const getStoredCaptionsList = () => {
        return storedCaptions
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

    // a clip or transition keyframe as it is now ({ id, clip, val, orientation }), or null when it is gone -- for code
    // holding a keyframe from an earlier selection (settings.selectedKeyframe), which a split, a join, a removal or a
    // drag may have moved or deleted since
    const getStoredKeyframe = (kf) => {
        if(!kf) return null
        for(const entry of storedRepresentations) {
            const item = entry.keyframes.find(k => k.id === kf)
            if(item) return { id: item.id, clip: entry.id, val: item.val, orientation: item.orientation }
        }
        return null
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

    // Room for a new clip BEFORE the clip with keyframes `kfs`: between the item before it (one step after its last
    // keyframe; time 0 when there is none) and one step before the clip. Transitions and fades are items of their own
    // (their keyframes sit one step away from their clips'), so a clip with a fade in or a transition before it has no
    // room. Same length as the clip when it fits, otherwise the whole room; null when the room is shorter than
    // t_gap (the same threshold getNextTimelineGap uses to fill a gap after a clip).
    const getPreviousTimelineGap = (kfs) => {
        const arrayTimes = Object.keys(mappedKeyframes).map((item) => parseInt(item)).sort((a, b) => a - b)
        const idx = arrayTimes.findIndex(element => element === kfs[0].val)
        if(idx === -1) return null
        const start = idx > 0 ? arrayTimes[idx - 1] + timelineStep.value : 0
        const end = kfs[0].val - timelineStep.value
        if(end - start < globals.representations.t_gap) return null
        const length = Math.min(kfs[1].val - kfs[0].val, end - start)
        return {
            new_keyframes: [end - length, end],
            // keyframe of the item before (its last one), whose bounds change
            prev_keyframe: idx > 0 ? mappedKeyframes[arrayTimes[idx - 1]] : null
        }
    }

    // Room for a new description BEFORE the description with keyframes `kfs` (getPreviousTimelineGap for clips, on the
    // descriptions row): between the description before it (one step after its last keyframe; time 0 when there is
    // none) and one step before it. `length` long (kf_gap, as a new description after one; a cloned one: its
    // original's) when it fits, otherwise the whole room; null when the room is shorter than t_gap.
    const getPreviousTimelineGapC = (kfs, length = globals.representations.kf_gap) => {
        const arrayTimes = Object.keys(mappedKeyframesC).map((item) => parseInt(item)).sort((a, b) => a - b)
        const idx = arrayTimes.findIndex(element => element === kfs[0].val)
        if(idx === -1) return null
        const start = idx > 0 ? arrayTimes[idx - 1] + timelineStep.value : 0
        const end = kfs[0].val - timelineStep.value
        if(end - start < globals.representations.t_gap) return null
        const fits = Math.min(length, end - start)
        return {
            new_keyframes: [end - fits, end],
            // keyframe of the description before (its last one), whose bounds change
            prev_keyframe: idx > 0 ? mappedKeyframesC[arrayTimes[idx - 1]] : null
        }
    }

    // calculates next blank gap from the provided keyframes (kfs); `length`: of the new description (kf_gap; a cloned
    // one: its original's)
    const getNextTimelineGapC = (kfs, length = globals.representations.kf_gap) => {

        let new_keyframes = []
        let limits = {}

        // get max mappeKeyframes value
        var arrayTimes = Object.keys(mappedKeyframesC)
        arrayTimes = arrayTimes.map((item) => parseInt(item))
        var max_kf = Math.max(...arrayTimes)

        // if original kf2 > mappedKeyframesC maximum, then put new clip next to the last KF
        if(kfs[1].val >= max_kf) {
            new_keyframes = [kfs[1].val + timelineStep.value, kfs[1].val + timelineStep.value + length]
        } else {
            // else, check if there enough room between keyframes, if not, put new clip next to the last KF
            // find original kf2 in arrayTimes
            // NOT SURE IF THIS WORKS ALWAYS
            var idx = arrayTimes.findIndex(element => element === kfs[1].val)

            // get difference between original kf2 and next keyframe
            var diff = arrayTimes[idx + 1] - arrayTimes[idx]

            // if diff > globals.representations.t_gap, put new clip in the gap, if not, put new clip next to the last KF
            if(diff > globals.representations.t_gap) {
                var gap = diff <= length + timelineStep.value ? diff - timelineStep.value : length + timelineStep.value
                new_keyframes = [arrayTimes[idx] + timelineStep.value, arrayTimes[idx] + gap]
                limits.limit_new = arrayTimes[idx + 1] - timelineStep.value
                limits.limit_next = arrayTimes[idx] + gap + timelineStep.value
                limits.next_clip = mappedKeyframesC[arrayTimes[idx + 1]]
            } else {
                new_keyframes = [max_kf + timelineStep.value, max_kf + timelineStep.value + length]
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

    // The timeline model (`timelineModel.rows[].keyframes[]`, the objects the timeline
    // component hands back on selection and that are saved with the project) keeps its OWN
    // `orientation` per keyframe, separate from storedRepresentations'. Every orientation
    // write used to update only the stored one (a TODO here said so), so the timeline copy
    // went stale as soon as a keyframe was rotated, and anything that read it -- the keyframe
    // selection the "Align ... keyframe" buttons use, the project's saved timeline, the
    // initial camera of a reopened project -- saw the pose from BEFORE the rotation. Same
    // class of bug as the stale `kfPair` snapshot fixed in useTransitions.js (2026-08-14).
    // Each store gets its own copy: sharing one object between stores and keyframes would
    // let an in-place edit of one silently change the others.
    const copyOrientation = (orientation) => {
        if(orientation === null || orientation === undefined) return orientation
        return (typeof orientation.clone === 'function') ? orientation.clone() : JSON.parse(JSON.stringify(orientation))
    }

    const setTimelineKeyframeOrientation = (kf, orientation) => {
        timelineModel.rows.forEach(row => {
            const timelineKf = row.keyframes.find(item => item.id === kf)
            if(timelineKf) timelineKf.orientation = copyOrientation(orientation)
        })
    }

    const setKeyframeOrientation = (kf, orientation) => {
        const { parentId: repr_id, position } = getKeyframeInfo(kf)
        storedRepresentations.filter(item => item.id === repr_id)[0]
            .keyframes.filter(item => item.id === kf)[0].orientation = copyOrientation(orientation)
        setTimelineKeyframeOrientation(kf, orientation)

        // check if this KF is linked to a transition
        var trans
        trans = (position === 'start') ? representations.value.filter(item => item.id === repr_id)[0].trans_in : representations.value.filter(item => item.id === repr_id)[0].trans_out
        // if repr_id has an associated transition, modify orientation of the previous or next keyframe of this transition
        if(trans) {
            var trans_frame = (position === 'start') ? 2 : 1
            //console.log(`modify frame ${trans_frame} from ${trans}`)
            storedRepresentations.filter(item => item.id === trans)[0]
                .keyframes.filter(item => item.id === `kf_${trans}_${trans_frame}`)[0].orientation = copyOrientation(orientation)
            setTimelineKeyframeOrientation(`kf_${trans}_${trans_frame}`, orientation)
        }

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

    // Recomputes the drag limits (`min`/`max` on the timeline model's keyframes, which the timeline component
    // enforces while dragging) around one keyframe: the keyframe's own limit towards its neighbour and the
    // neighbour's limit towards it. The position is looked up by keyframe id (not by `time`) so a mapping that
    // is momentarily out of step with the model cannot make it fail, and a neighbour that does not exist is
    // skipped instead of throwing (it used to: "Cannot set properties of undefined (setting 'max')").
    const recalculateMaxMinKFGeneric = (kf, rowId, mapped) => {

        const arrayTimes = Object.keys(mapped).map((item) => parseInt(item)).sort((a, b) => a - b)

        // get keyframe position (start = init KF, end = end KF)
        const position = getKeyframeInfo(kf)?.position

        const curr_idx = arrayTimes.findIndex(element => mapped[element] === kf)
        if(curr_idx === -1) return
        const time = arrayTimes[curr_idx]
        const prev_time = arrayTimes[curr_idx - 1]
        const next_time = arrayTimes[curr_idx + 1]

        const rowKfs = timelineModel.rows.find(item => item.id === rowId)?.keyframes || []
        const setBound = (id, prop, value) => {
            const target = rowKfs.find(item => item.id === id)
            if(target) target[prop] = value
        }

        // Both limits of the keyframe, and its neighbours' limits towards it. Only the limit towards its own item's other
        // keyframe used to be set here (the outer one was left to the neighbour's recalculation, or to whatever was
        // there): a keyframe that became the last one of the timeline (Join clips: the first clip's end moved to where
        // the second ended) kept a max below its own position, and the library, which clamps a drag to every dragged
        // keyframe's min / max, threw the whole clip far to the left, out of the timeline.
        // if position === 'start', it's an init KF, if 'end', it's an end KF
        if(position === 'start') {
            // set max for current keyframe
            setBound(kf, 'max', next_time - globals.timeline.step * 2)
            // the item before (one step away), or the start of the timeline
            if(prev_time !== undefined) {
                setBound(mapped[prev_time], 'max', time - timelineStep.value)
                setBound(kf, 'min', prev_time + timelineStep.value)
            } else {
                setBound(kf, 'min', 0)
            }
        } else if (position === 'end') {
            // set min for current keyframe
            setBound(kf, 'min', prev_time + globals.timeline.step * 2)
            // the item after (one step away), or nothing
            if(next_time !== undefined) {
                setBound(mapped[next_time], 'min', time + timelineStep.value)
                setBound(kf, 'max', next_time - timelineStep.value)
            } else {
                setBound(kf, 'max', Number.MAX_SAFE_INTEGER)
            }
        } else {
            console.error('Unknown KF type!')
        }

    }

    const recalculateMaxMinKF = (kf) => recalculateMaxMinKFGeneric(kf, getProperty('currentFile'), mappedKeyframes)

    const recalculateMaxMinKFC = (kf) => recalculateMaxMinKFGeneric(kf, globals.timeline.captions, mappedKeyframesC)

    // every keyframe's limits from the positions (clips, transitions and descriptions): after undo/redo and when a
    // project opens, since the limits are saved with the timeline and an older version could have saved wrong ones
    const recalculateAllKFBounds = () => {
        storedRepresentations.forEach(entry => entry.keyframes.forEach(item => recalculateMaxMinKF(item.id)))
        storedCaptions.forEach(entry => entry.keyframes.forEach(item => recalculateMaxMinKFC(item.id)))
    }

    // Every keyframe map worked out again from the stored keyframe times, after many of them moved at once
    // (setKeyframeTimes): the clips' row (mappedKeyframes, mappedFrames) and the descriptions' (mappedKeyframesC,
    // mappedFramesC). Moving them one by one (setKeyframeValue) moves what is in the way, which works for one keyframe
    // or the far end first, not for a whole timeline.
    const rebuildKeyframeMaps = () => {
        const step = timelineStep.value
        const rebuild = (items, keyframesMap, framesMap) => {
            for(const key of Object.keys(keyframesMap)) delete keyframesMap[key]
            for(const key of Object.keys(framesMap)) delete framesMap[key]
            items.forEach(item => {
                const [kf1, kf2] = item.keyframes
                if(!kf1 || !kf2) return
                keyframesMap[kf1.val] = kf1.id
                keyframesMap[kf2.val] = kf2.id
                for(let t = kf1.val + step; t < kf2.val; t += step) framesMap[t] = `${item.id}_${t}`
            })
        }
        rebuild(storedRepresentations, mappedKeyframes, mappedFrames)
        rebuild(storedCaptions, mappedKeyframesC, mappedFramesC)
    }

    // Moves keyframes of both rows at once (`times`: Map of keyframe id -> ms): the stored keyframes and the timeline's
    // copies of them (the same objects in a new project, copies after reopening or an undo), then the maps and every
    // drag limit. The callers keep items apart and on the timeline's step.
    const setKeyframeTimes = (times) => {
        if(!times.size) return
        const move = (kf) => { if(times.has(kf.id)) kf.val = times.get(kf.id) }
        storedRepresentations.forEach(item => item.keyframes.forEach(move))
        storedCaptions.forEach(item => item.keyframes.forEach(move))
        timelineModel.rows.forEach(row => row.keyframes.forEach(move))
        rebuildKeyframeMaps()
        recalculateAllKFBounds()
    }

    // Ripple (timeline/ripple.js; the commands, roadmap item 9): every clip, transition and fade keyframe through the
    // warp around `point` (`delta` ms opened there, or taken out before it), and the descriptions at the times planned
    // for them (planDescriptionsWarp: [{ id, start, end }]; the caller has removed those it removes). Returns how many
    // keyframes moved (none when nothing was after the point).
    const shiftTimeline = (point, delta, descriptionTimes = []) => {
        const times = new Map()
        storedRepresentations.forEach(item => item.keyframes.forEach(kf => {
            const t = warpTime(kf.val, point, delta)
            if(t !== kf.val) times.set(kf.id, t)
        }))
        descriptionTimes.forEach(({ id, start, end }) => {
            const kfs = storedCaptions.find(item => item.id === id)?.keyframes
            if(!kfs) return
            if(kfs[0].val !== start) times.set(kfs[0].id, start)
            if(kfs[1].val !== end) times.set(kfs[1].id, end)
        })
        setKeyframeTimes(times)
        return times.size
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
        // calculate current frame in the transition. The ratio below is an exact integer
        // for every on-grid timer in real arithmetic, but in floating point it can come
        // out a hair ABOVE it (e.g. 22.000000000000004), and `ceil` then jumps a whole
        // frame: a frame repeated or skipped in the middle of a transition (frames 23/24
        // and 27/28 of a 42-frame one) -- a visible stall in every fade and in the camera
        // interpolation, which shares this function. The tiny epsilon absorbs that
        // rounding; an off-grid timer (e.g. the +1ms "dirty trick") is a real fraction of
        // a frame and still rounds up exactly as before.
        const curr_fr = Math.ceil(((timer - kfs[0].val) / total) * num_frames - 1e-6)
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

    const addFirstRepresentation = (name, reprId) => {
        representations.value.push({
            id: name,
            type: 'clip',
            trans_in: null,
            trans_out: null,
            list: [
                {
                    id: reprId,
                    name: reprId,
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
                        wholeRes: globals.representations.initSettings.wholeRes,
                        showInteractions: globals.representations.initSettings.showInteractions
                      }
                }
            ],
            trajectory: { 
                status: false,
                settings: JSON.parse(JSON.stringify(globals.representations.trajSettings)),
                settingsFit: JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
            },
            others: [],
            labels: []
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
                    color: label.properties.color,
                    // set apart from its atom (molstar/calloutLabels.js); none before 0.10.0: 3D text at the atom
                    callout: !!label.properties.callout,
                    // where its text goes: by itself out of the structure ('auto': `turn`, `gap`) or `offset` ('fixed')
                    placement: label.properties.placement === 'fixed' ? 'fixed' : 'auto',
                    offset: label.properties.offset,
                    turn: label.properties.turn,
                    gap: label.properties.gap,
                    // fades in the clip's transitions and fades (unchecked in the list: shown only while its clip is)
                    transitions: label.properties.transitions !== false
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
            return entry.others
                .filter(item => item.kind === suffix)
                .map(item => ({
                    id: item.id,
                    repr: entry.id,
                    sele: suffix === 'dist'
                        ? [item.properties.atomPair[0][0], item.properties.atomPair[0][1]]
                        : [item.properties.atomTriple[0][0], item.properties.atomTriple[0][1], item.properties.atomTriple[0][2]],
                    [suffix === 'dist' ? 'dist' : 'angle']: item[suffix === 'dist' ? 'dist' : 'angle'],
                    color: item.properties.color,
                    type: entry.type === 'trans' ? 'trans' : 'clip',
                    size: item.properties.labelSize,
                    // fades in the clip's transitions and fades (transitions/stillAnnotations.js)
                    transitions: item.properties.transitions !== false
                }))
        })
        return reactive(type !== null ? all.filter(item => item.type === type) : all)
    }

    // Adds a representation with `properties` to the list of clip `clip`, shown (and expanded in the panel); returns its
    // id. representations/useRepresentations.js addRepresentationToClip draws it, with its copies in the transitions.
    const addRepresentationToList = (clip, properties) => {
        const name = `id_${nextEntityId()}`
        representations.value.find(item => item.id === clip).list.push({ id: name, name, show: true, visible: true, properties })
        return name
    }

    // check if given representation has associated transition(s),
    // then, update representations structure
    // A representation added to a clip (new or cloned, the panel's + and clone buttons) gets its copy in the transition or
    // fade on each side of the clip. Like the copies a new transition makes (insertTransitionToRepresentations), each
    // knows its source clip (copy_of_parent: removing the clip or relinking the transition finds them by it; without it
    // they fell back to a substring test of the ids, 'id_12' containing 'id_1') and has its own copy of the properties
    // (they used to share the clip's object until the project was saved and reopened).
    const checkTransAndInsertToRepr = (clip, name, props) => {
        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out
        var t_in = null
        if(trans_in) {
            var name_in = `id_${nextEntityId()}`
            representations.value.filter(item => item.id === trans_in)[0].list
            .push({
                id: name_in,
                copy_of: name,
                copy_of_parent: clip,
                name: name_in,
                show: true,
                visible: true,
                properties: JSON.parse(JSON.stringify(props)),
                initial: false
            })
            t_in = {
                transition: trans_in,
                representation: name_in
            }
        }
        var t_out = null
        if(trans_out) {
            var name_out = `id_${nextEntityId()}`
            representations.value.filter(item => item.id === trans_out)[0].list
            .push({
                id: name_out,
                copy_of: name,
                copy_of_parent: clip,
                name: name_out,
                show: true,
                visible: true,
                properties: JSON.parse(JSON.stringify(props)),
                initial: true
            })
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
            var name_in = `id_${nextEntityId()}`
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
            t_in = { transition: trans_in, representation: name_in }
        }
        var t_out = null
        if(trans_out) {
            var name_out = `id_${nextEntityId()}`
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
            t_out = { transition: trans_out, representation: name_out }
        }

        console.log(representations.value)

        return {
            in: t_in,
            out: t_out
        }
    }

    // check if given measurement has associated transition(s),
    // then, update representations structure
    // A label added to a clip gets its copy in the transition or fade on each side of the clip, each with its own
    // properties: they were the object given (a new label's: the defaults, mouseObserver.js DEFAULT_LABEL_PROPS), so an
    // edit of the label, which edits its copies too (checkTransAndModifyLbl), changed the next new label's defaults.
    const checkTransAndInsertLbl = (clip, label) => {
        const trans_in = representations.value.filter(item => item.id === clip)[0].trans_in
        const trans_out = representations.value.filter(item => item.id === clip)[0].trans_out

        const old_name = label.name

        var t_in = null
        if(trans_in) {
            var name_in = `id_${nextEntityId()}`
            representations.value.filter(item => item.id === trans_in)[0].labels
            .push({
                id: name_in,
                copy_of: old_name,
                copy_of_parent: clip,
                name: name_in,
                properties: JSON.parse(JSON.stringify(label.props)),
                initial: false
            })
            t_in = { transition: trans_in, representation: name_in }
        }
        var t_out = null
        if(trans_out) {
            var name_out = `id_${nextEntityId()}`
            representations.value.filter(item => item.id === trans_out)[0].labels
            .push({
                id: name_out,
                copy_of: old_name,
                copy_of_parent: clip,
                name: name_out,
                properties: JSON.parse(JSON.stringify(label.props)),
                initial: true
            })
            t_out = { transition: trans_out, representation: name_out }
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

        // tag each item's origin explicitly, per source clip, before merging -- once
        // merged there is no longer a structural way to tell which clip an item came
        // from (flat opaque ids carry no parent prefix to test), so this has to happen
        // first, not be reconstructed from the id string afterward
        const tagOrigin = (items, initial, parent) => items.forEach(item => {
            item.initial = initial
            item.copy_of = item.id
            item.copy_of_parent = parent
        })
        tagOrigin(clp1.list, true, kfPair.kfs[0].clip)
        tagOrigin(clp1.others, true, kfPair.kfs[0].clip)
        tagOrigin(clp1.labels, true, kfPair.kfs[0].clip)
        tagOrigin(clp2.list, false, kfPair.kfs[1].clip)
        tagOrigin(clp2.others, false, kfPair.kfs[1].clip)
        tagOrigin(clp2.labels, false, kfPair.kfs[1].clip)

        var new_list = [...clp1.list, ...clp2.list]
        var new_others = [...clp1.others, ...clp2.others]
        var new_labels = [...clp1.labels, ...clp2.labels]

        var trajectory1 = clp1.trajectory
        var trajectory2 = clp2.trajectory

        new_list.forEach(item => {
            item.id = `id_${nextEntityId()}`
            item.name = item.id
        })
        new_others.forEach(item => {
            item.id = `id_${nextEntityId()}`
            item.name = item.id
            item.properties.name = item.id
        })
        new_labels.forEach(item => {
            item.id = `id_${nextEntityId()}`
            item.name = item.id
        })

        // get list and others from both clips, merged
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
            labels: new_labels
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

        new_list.forEach(item => {
            item.initial = initial
            item.copy_of = item.id
            item.copy_of_parent = clip
            item.id = `id_${nextEntityId()}`
            item.name = item.id
        })
        new_others.forEach(item => {
            item.initial = initial
            item.copy_of = item.id
            item.copy_of_parent = clip

            item.id = `id_${nextEntityId()}`
            item.name = item.id
            item.properties.name = item.id
        })
        new_labels.forEach(item => {
            item.initial = initial
            item.copy_of = item.id
            item.copy_of_parent = clip

            item.id = `id_${nextEntityId()}`
            item.name = item.id
        })

        // get list and others from both clips, merged
        const trans = {
            id: new_trans_name,
            type: 'trans',
            init: type === 'out' ? clip : null,
            end: type === 'in' ? clip : null,
            list: new_list,
            // TODO TRAJECTORIES
            trajectory: trajectory,
            others: new_others,
            labels: new_labels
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
            item.id = `id_${nextEntityId()}`
            item.name = item.id
        })
        // Phase 7g-ii: same old-id/new-id bookkeeping as `lbls` below, now also kept
        // for measurements -- needed so a Molstar-backed clone can resolve the
        // SOURCE measurement's own live ref (registered under its old id) after this
        // loop has already overwritten `item.id` with a fresh one, mirroring exactly
        // why `lbls` already existed for labels.
        var others = []
        clp.others.forEach(item => {
            var oldFullId = item.id

            item.id = `id_${nextEntityId()}`
            item.name = item.id
            item.properties.name = item.id

            others.push({
                old: oldFullId,
                new: item.id
            })
        })
        var lbls = []
        clp.labels.forEach(item => {
            var oldFullId = item.id

            item.id = `id_${nextEntityId()}`
            item.name = item.id

            lbls.push({
                old: oldFullId,
                new: item.id
            })

        })

        // add to representations object
        representations.value.push(clp)

        //console.log(representations.value)

        // returns new clip
        return { clip: clp, labels: lbls, others }

    }

    // update representation property
    const updateRepresentationListProp = (parent, child, prop, value) => {
        //console.log(child)
        representations.value.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0].properties[prop] = value

        //console.log(representations)
    }

    const removeClipStorage = (clip) => {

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
        const { [clip]: foo, ...rest } = representationNames
        representationNames = rest

        // remove clip keyframes from mappedKeyframes
        delClipKeyframes(clip)

        // remove clip frames from mappedFrames
        delClipFrames(clip)

        // remove clip from storedRepresentations
        storedRepresentations = storedRepresentations.filter(item => item.id !== clip)


        delete timelineGroups[clip]

        return trans

        //return reprs_list
    }

    const removeCaptionStorage = (caption) => {

        // remove caption from "captions"
        captions.value = captions.value.filter(item => item.id !== caption)

        // remove caption from captionNames
        const { [caption]: foo, ...rest } = captionNames
        captionNames = rest

        // remove caption keyframes from mappedKeyframes
        delCaptionKeyframes(caption)

        // remove caption frames from mappedFrames
        delCaptionFrames(caption)

        // remove caption from storedCaptions
        storedCaptions = storedCaptions.filter(item => item.id !== caption)

        if(storedCaptions.length === 0) {
            setProperty('firstCaption', false)
            setCurrentCaption('caption_1')
        }

        delete timelineGroups[caption]

    }

    const removeTransitionStorage = (trans) => {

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
        const { [trans]: foo, ...rest } = transitionNames
        transitionNames = rest

        // remove trans keyframes from mappedKeyframes
        delClipKeyframes(trans)

        // remove trans frames from mappedFrames
        delClipFrames(trans)

        // remove clip from storedRepresentations
        storedRepresentations = storedRepresentations.filter(item => item.id !== trans)


        delete timelineGroups[trans]

        //return reprs_list
    }

    // removes traces of removed clip if transitions affected
    // matches an item to its clone source clip -- exact via copy_of_parent (set at
    // creation time since Phase 7b-ii-c-1, immune to the repr_1-vs-repr_10 substring
    // collision the old check had) when available, falling back to the old substring
    // check only for items from a project saved before that field existed
    const copiedFromClip = (item, clip) => item.copy_of_parent ? item.copy_of_parent === clip : item.copy_of.includes(clip)

    const cleanClipStorage = (clip, trans) => {

        // remove clip from init / end
        const t = representations.value.filter(item => item.id === trans)[0]

        if(t.init === clip) t.init = null
        if(t.end === clip) t.end = null

        // get transitions names to be removed
        const tr = representations.value.filter(item => item.id === trans)[0]
                    .list.filter(item => copiedFromClip(item, clip))
                    .map(item => item.id)

        // clean trans representations
        representations.value.filter(item => item.id === trans)[0].list = representations.value.filter(item => item.id === trans)[0]
                                                                                    .list.filter(item => !copiedFromClip(item, clip))

        // get measurements names to be removed
        const mr = representations.value.filter(item => item.id === trans)[0]
                    .others.filter(item => copiedFromClip(item, clip))
                    .map(item => item.id)

        // clean trans measurements
        representations.value.filter(item => item.id === trans)[0].others = representations.value.filter(item => item.id === trans)[0]
                                                                                    .others.filter(item => !copiedFromClip(item, clip))

        // get measurements names to be removed
        const lr = representations.value.filter(item => item.id === trans)[0]
                    .labels.filter(item => copiedFromClip(item, clip))
                    .map(item => item.id)

        // clean trans labels
        representations.value.filter(item => item.id === trans)[0].labels = representations.value.filter(item => item.id === trans)[0]
                                                                                    .labels.filter(item => !copiedFromClip(item, clip))

        //console.log(representations.value)

        return {
            transitions: tr,
            measurements: mr,
            labels: lr
        }

    }

    // getMaxCaptionNames's only remaining caller (useCaptions.js) only cares whether
    // this is 0 (no captions yet) or not -- representationNames/transitionNames/
    // captionNames are keyed by the full entity id string (not a parsed number,
    // since Phase 7b-ii-c-2), so there's no meaningful numeric "max" left to compute
    const getMaxCaptionNames = () => {
        return Object.keys(captionNames).length === 0 ? 0 : 1
    }

    // "last" = most recently created of this kind -- since keys are non-numeric-looking
    // strings (e.g. "repr_5"), Object.keys() preserves insertion order, so the last key
    // is simply the most recently created one
    const getLastRepresentationNames = () => {
        const keys = Object.keys(representationNames)
        return keys[keys.length - 1]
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

    // "last" = most recently created transition -- see getLastRepresentationNames
    const getLastTransitionNames = () => {
        const keys = Object.keys(transitionNames)
        return keys[keys.length - 1]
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
                                    kind: 'repr',
                                    initial: item.initial,
                                    visible: item.visible,
                                    opacity: item.properties.opacity,
                                    // `style`, `radius` and `color` are only read by
                                    // transitionControls.js's own coverage-preserving crossfade, to
                                    // work out which SIDE of the transition visually envelops the
                                    // other, and whether the two sides are geometrically COINCIDENT
                                    // (same style + same radius) and if so whether they even look
                                    // different -- see there for why each of those decisions is what
                                    // makes the fade smooth. `color` is collapsed the same way
                                    // commonRepresentations.js's cloneListOfRepresentations already
                                    // collapses it for the clone itself (a uniform scheme is
                                    // identified by its hex colour, any other scheme by its id), so
                                    // the two agree on what "same appearance" means. Nothing else
                                    // consumes any of the three; measurements (below) deliberately
                                    // have none of them and are excluded from those decisions.
                                    style: item.properties.style.id,
                                    radius: item.properties.radius,
                                    color: (item.properties.colorScheme.id === 'uniform') ? item.properties.color : item.properties.colorScheme.id,
                                    // which atoms: with style/radius/color/opacity, what decides whether a
                                    // representation on one side is IDENTICAL to one on the other (and so
                                    // fades invisibly underneath it) -- see transitionControls.js
                                    // the "Show interactions" switch is part of what a representation LOOKS like:
                                    // two sides identical except for it are not an identical transition, or the
                                    // overlay of one never fades and the other never appears (see transitionControls.js)
                                    interactions: !!item.properties.showInteractions,
                                    sele: JSON.stringify([
                                        item.properties.selection?.id,
                                        item.properties.selectionText,
                                        item.properties.distBased,
                                        item.properties.distSelection,
                                        item.properties.distance,
                                        item.properties.wholeRes
                                    ])
                                }))

        const measures_types = representations.value.filter(item => item.id === trans)[0].others
                                .map((item) => ({
                                    id: item.id,
                                    kind: item.kind,
                                    initial: item.initial,
                                    visible: item.visible,
                                    opacity: .5,
                                    // the clip's measurement it is a copy of (one that skips transitions keeps its copies
                                    // hidden: transitions/stillAnnotations.js)
                                    copy_of: item.copy_of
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

        repairKeyframeMaps('opening')

    }

    // The timeline model is what the user sees (and drags), so on load / undo / redo the stored keyframe times,
    // mappedKeyframes and mappedFrames are rebuilt from it. Projects saved before the fix of the single keyframe drag
    // (useTimeline.js onDrag, 2026-10-16) can carry a keyframe whose map entry is still at its old time: at its real
    // time the stage showed nothing and the representation panel failed (getKeyframe() undefined). Also run before
    // every save (Home.vue, `when` 'saving'): a project of 0.12.0 (the user's 012.biomovies, 2026-11-24) was saved with a
    // clip's end at 1 s in the timeline and the clip, and at 2.32 s in the maps (not reproduced): a file is never written
    // out of step, and the warning says when it happened. Returns whether something was rebuilt.
    const repairKeyframeMaps = (when = 'opening') => {
        const rowKfs = new Map()
        timelineModel.rows.forEach(row => {
            if(row.id === globals.timeline.captions) return
            row.keyframes.forEach(kf => rowKfs.set(kf.id, kf.val))
        })
        const rebuilt = {}
        let changed = false
        storedRepresentations.forEach(item => {
            item.keyframes.forEach(kf => {
                const val = rowKfs.get(kf.id)
                if(val !== undefined && val !== kf.val) {
                    changed = true
                    kf.val = val
                }
                rebuilt[kf.val] = kf.id
            })
        })
        const before = Object.entries(mappedKeyframes)
        if(before.length !== Object.keys(rebuilt).length || before.some(([t, id]) => rebuilt[t] !== id)) changed = true
        if(!changed) return false
        console.warn(`Keyframe times out of step with the timeline (${when}): rebuilding the keyframe maps`)
        for(const key of Object.keys(mappedKeyframes)) delete mappedKeyframes[key]
        Object.assign(mappedKeyframes, rebuilt)
        storedRepresentations.forEach(item => {
            const [kf1, kf2] = item.keyframes
            if(kf1 && kf2) mapFrames([ { [kf1.val]: kf1.id }, { [kf2.val]: kf2.id } ], item.id)
        })
        return true
    }

    const resetStructureStorage = () => {

        entityCounter = 2

        representations.value = [{
            id: globals.representations.first_name,
            type: 'clip',
            trans_in: null,
            trans_out: null,
            list: [
                {
                    id: globals.representations.first_repr_id,
                    name: globals.representations.first_repr_id,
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
                        wholeRes: globals.representations.initSettings.wholeRes,
                        showInteractions: globals.representations.initSettings.showInteractions
                    }
                }
            ],
            trajectory: { 
                status: false,
                settings: JSON.parse(JSON.stringify(globals.representations.trajSettings)),
                settingsFit: JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
            },
            others: [],
            labels: []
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

    // A transition between two clips that both play their trajectories (roadmap item 19): what is on its sides (the
    // frame the first clip ends on, the one the second starts on, their speeds and times) and the plan of the frames
    // in between (timeline/transitionFrames.js). null for a fade, next to a clip that does not play its trajectory, or
    // without a trajectory / "fit" playback: such transitions keep a fixed frame on each side, as before.
    const getTransitionTrajectory = (trans) => {
        if(!getProperty('isTraj') || !getProperty('fitFrames')) return null
        const entry = representations.value.find(item => item.id === trans)
        if(!entry || entry.type !== 'trans' || !entry.init || !entry.end) return null
        const a = representations.value.find(item => item.id === entry.init)
        const b = representations.value.find(item => item.id === entry.end)
        const settingsA = a?.trajectory?.status ? a.trajectory.settingsFit : null
        const settingsB = b?.trajectory?.status ? b.trajectory.settingsFit : null
        if(!settingsA || !settingsB) return null
        const kfsA = storedRepresentations.find(item => item.id === a.id)?.keyframes
        const kfsB = storedRepresentations.find(item => item.id === b.id)?.keyframes
        if(!kfsA?.[1] || !kfsB?.[0]) return null
        const t = {
            trans, from: a.id, to: b.id, settingsA, settingsB,
            aStart: kfsA[0].val, aEnd: kfsA[1].val, bStart: kfsB[0].val,
            fA: fitFrameAt(settingsA, kfsA[0].val, kfsA[1].val),
            fB: fitFrameAt(settingsB, kfsB[0].val, kfsB[0].val),
            sA: clipSpeed(settingsA),
            sB: clipSpeed(settingsB)
        }
        return { ...t, plan: planTransition(t) }
    }

    // undefined for a clip that is gone (the right panel can still show it for a moment while undo puts back a project
    // without it)
    const getTrajectoryClip = (clip) => {
        return representations.value.find(item => item.id === clip)?.trajectory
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

    // a trajectory was just loaded into an open project (Project > Load Trajectory): every clip, transition and fade
    // gets its frame range (all of it) and frame count, as a new project with a trajectory would
    const setAllTrajectoryRanges = (fc) => {
        const apply = (block) => {
            if(!block) return
            if(block.settings) {
                block.settings.range = [1, fc]
                block.settings.frameCount = fc
            }
            if(block.settingsFit) {
                block.settingsFit.range = [1, fc]
                block.settingsFit.frameCount = fc
            }
        }
        representations.value.forEach(rpr => {
            apply(rpr.trajectory)
            apply(rpr.init_traj)
            apply(rpr.end_traj)
        })
    }

    // a template file made with a trajectory of another length (roadmap item 27): every clip, transition and fade gets
    // this one's frame count `fc`, and a range past its end is cut at it. { made: the frame count the template was made
    // with, null when the same; cut: how many clips, transitions and fades had their range cut }
    const fitAllTrajectoryRanges = (fc) => {
        let made = null
        let cut = 0
        const fit = (block) => {
            if(!block) return
            let changed = false
            for(const settings of [block.settings, block.settingsFit]) {
                if(!settings) continue
                if(settings.frameCount && settings.frameCount !== fc) made = settings.frameCount
                settings.frameCount = fc
                if(Array.isArray(settings.range) && (settings.range[0] > fc || settings.range[1] > fc)) {
                    settings.range = [Math.min(settings.range[0], fc), Math.min(settings.range[1], fc)]
                    changed = true
                }
            }
            if(changed) cut++
        }
        representations.value.forEach(rpr => {
            fit(rpr.trajectory)
            fit(rpr.init_traj)
            fit(rpr.end_traj)
        })
        return { made, cut }
    }

    // the trajectory was removed from the project (Project > Remove Trajectory): every clip, transition and fade goes
    // back to the trajectory settings of a project without one
    const resetAllTrajectorySettings = () => {
        const reset = (block) => {
            if(!block) return
            block.status = false
            block.settings = JSON.parse(JSON.stringify(globals.representations.trajSettings))
            block.settingsFit = JSON.parse(JSON.stringify(globals.representations.trajSettingsFit))
        }
        representations.value.forEach(rpr => {
            reset(rpr.trajectory)
            reset(rpr.init_traj)
            reset(rpr.end_traj)
        })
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

    // Split clip (useRepresentations.js splitClip). `new_clip` is the copy of `clip` (cloneRepresentationFromClip: the
    // same representations, measurements and labels, in the same order, new ids) that becomes the second part.

    // The transition or fade out after `clip` now follows `new_clip`: its copies of `clip`'s entities become copies of
    // the second part's (so editing them reaches the transition, structureStorage checkTransAndModify*). Their nodes on
    // the stage stay: they belong to the transition's own side, whose frame is now the last of `new_clip` -- the same.
    const moveTransOutToClip = (clip, new_clip, othersOldNew, labelsOldNew) => {
        const src = representations.value.find(item => item.id === clip)
        const dst = representations.value.find(item => item.id === new_clip)
        const trans = src?.trans_out ? representations.value.find(item => item.id === src.trans_out) : null
        if(!trans || !dst) return null
        const maps = {
            list: new Map(src.list.map((item, i) => [item.id, dst.list[i]?.id])),
            others: new Map(othersOldNew.map(item => [item.old, item.new])),
            labels: new Map(labelsOldNew.map(item => [item.old, item.new]))
        }
        Object.entries(maps).forEach(([key, map]) => (trans[key] || []).forEach(item => {
            if(item.copy_of_parent !== clip) return
            if(map.get(item.copy_of)) item.copy_of = map.get(item.copy_of)
            item.copy_of_parent = new_clip
        }))
        if(trans.init === clip) trans.init = new_clip
        // the copy of the clip's trajectory settings a transition / fade out keeps (not read yet, kept in step)
        if('init_traj' in trans) trans.init_traj = JSON.parse(JSON.stringify(dst.trajectory))
        else if(trans.end === null && 'trajectory' in trans) trans.trajectory = JSON.parse(JSON.stringify(dst.trajectory))
        dst.trans_out = trans.id
        src.trans_out = null
        return trans.id
    }

    // Join clips (useRepresentations.js joinClips): the two clips a selection of keyframes joins -- the last keyframe of
    // a clip and the first keyframe of the next item, when that item is a clip (no transition or fade between them) --
    // as { first, second }, or null
    const getJoinableClips = (kfs) => {
        if(!kfs || kfs.length !== 2) return null
        const infos = kfs.map(kf => getKeyframeInfo(kf.id))
        if(infos.some(info => !info || info.parentKind !== 'clip') || infos[0].parentId === infos[1].parentId) return null
        const endInfo = infos.find(info => info.position === 'end')
        const startInfo = infos.find(info => info.position === 'start')
        if(!endInfo || !startInfo) return null
        const endKf = storedRepresentations.find(item => item.id === endInfo.parentId)?.keyframes[1]
        const startKf = storedRepresentations.find(item => item.id === startInfo.parentId)?.keyframes[0]
        if(!endKf || !startKf || startKf.val <= endKf.val) return null
        const between = Object.keys(mappedKeyframes).map(item => parseInt(item)).some(t => t > endKf.val && t < startKf.val)
        return between ? null : { first: endInfo.parentId, second: startInfo.parentId }
    }

    // Join descriptions (useCaptions.js joinCaptions): the two descriptions a selection of keyframes joins -- the last
    // keyframe of one and the first keyframe of the next one on the row -- as { first, second }, or null
    const getJoinableCaptions = (kfs) => {
        if(!kfs || kfs.length !== 2) return null
        const infos = kfs.map(kf => getKeyframeInfo(kf.id))
        if(infos.some(info => !info || info.parentKind !== 'caption') || infos[0].parentId === infos[1].parentId) return null
        const endInfo = infos.find(info => info.position === 'end')
        const startInfo = infos.find(info => info.position === 'start')
        if(!endInfo || !startInfo) return null
        const endKf = storedCaptions.find(item => item.id === endInfo.parentId)?.keyframes[1]
        const startKf = storedCaptions.find(item => item.id === startInfo.parentId)?.keyframes[0]
        if(!endKf || !startKf || startKf.val <= endKf.val) return null
        const between = Object.keys(mappedKeyframesC).map(item => parseInt(item)).some(t => t > endKf.val && t < startKf.val)
        return between ? null : { first: endInfo.parentId, second: startInfo.parentId }
    }

    // whether two clips draw the same thing: the same representations, measurements and labels in the same order, ids
    // aside (e.g. the two parts of a split clip)
    const sameClipContent = (a, b) => {
        const content = (id) => {
            const entry = representations.value.find(item => item.id === id)
            return JSON.stringify({
                list: entry.list.map(o => ({ properties: o.properties, visible: o.visible })),
                others: entry.others.map(o => ({ kind: o.kind, properties: { ...o.properties, name: null } })),
                labels: entry.labels.map(l => l.properties)
            })
        }
        return content(a) === content(b)
    }

    // The trajectory of a joined clip (`first` takes `second`'s place on the timeline): when both play in "fit" mode
    // the same way, their ranges together (the two parts of a split clip get their range back); otherwise `first`'s
    // settings stay
    const joinTrajectorySettings = (first, second) => {
        const a = representations.value.find(item => item.id === first)?.trajectory
        const b = representations.value.find(item => item.id === second)?.trajectory
        if(!a?.settingsFit || !b?.settingsFit || !getProperty('fitFrames') || !a.status || !b.status) return
        if(!!a.settingsFit.bounce !== !!b.settingsFit.bounce) return
        a.settingsFit.range = [Math.min(a.settingsFit.range[0], b.settingsFit.range[0]), Math.max(a.settingsFit.range[1], b.settingsFit.range[1])]
    }

    // The first part (`clip`, ending at `end_time`) stops at the frame the clip showed there, the second (`new_clip`,
    // starting at `start_time`) goes on from the frame the clip showed then (timeline/trajectoryFrames.js): the video
    // does not change. With bounce (frames played backwards) the ends swap. Only when the trajectory plays in "fit"
    // mode: otherwise a clip shows the first frame of its range, which the copy already does. Called before the clip's
    // keyframes move.
    const splitTrajectorySettings = (clip, new_clip, end_time, start_time) => {
        const src = representations.value.find(item => item.id === clip)
        const dst = representations.value.find(item => item.id === new_clip)
        const fit = src?.trajectory?.settingsFit
        if(!fit || !dst?.trajectory?.settingsFit || !getProperty('fitFrames') || !src.trajectory.status) return
        const start = storedRepresentations.find(item => item.id === clip).keyframes[0].val
        const atEnd = fitFrameAt(fit, start, end_time)
        const atStart = fitFrameAt(fit, start, start_time)
        const [first, last] = fit.range
        src.trajectory.settingsFit.range = fit.bounce ? [atEnd, last] : [first, atEnd]
        dst.trajectory.settingsFit.range = fit.bounce ? [first, atStart] : [atStart, last]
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

    // The keyframes of a selection that "Align last/first keyframe..." works on. A transition keyframe that
    // touches a clip (both ends of a transition, the inner end of a fade) is a mirror of that clip's keyframe
    // (setKeyframeOrientation keeps it in sync, and it sits at the same time), so it stands for the clip
    // keyframe instead; the outer end of a fade has no clip and stands for itself. Without this, the ties at
    // the same time made the source/destination arbitrary and an aligned transition keyframe fell out of sync
    // with its clip. Needs at least one clip keyframe in the selection (aligning a fade on its own is not a
    // use case), otherwise returns [].
    const getAlignableKeyframes = (kfs) => {
        const byId = new Map()
        let hasClip = false
        for(const kf of kfs) {
            const info = getKeyframeInfo(kf.id)
            if(!info || info.parentKind === 'caption') continue
            let id = kf.id
            if(info.parentKind === 'clip') {
                hasClip = true
            } else {
                const trans = representations.value.find(item => item.id === info.parentId)
                const clip = trans && (info.position === 'start' ? trans.init : trans.end)
                if(clip) id = `kf_${clip}_${info.position === 'start' ? 2 : 1}`
            }
            if(byId.has(id)) continue
            const stored = storedRepresentations.flatMap(item => item.keyframes).find(item => item.id === id)
            if(stored) byId.set(id, { id, val: stored.val, orientation: stored.orientation })
        }
        return hasClip ? JSON.parse(JSON.stringify([...byId.values()])) : []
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

        // unlink the clip being replaced FIRST: cleanClipStorage also empties the transition's init / end when
        // it holds that clip, so when the clip being associated is the one already there (re-associating the
        // same clip, to rebuild the transition's copies of it) linking first left the transition with init /
        // end = null (a fade, as far as the timeline glyphs and the rest of the app could tell) and the clip
        // with trans_in / trans_out = null
        let trans_representations = null
        if(clip_to_discard !== null) {

            // go to representations > clip_to_discard and put trans_in / trans_out to null
            representations.value.filter(item => item.id === clip_to_discard)[0][`trans_${trans_type}`] = null

            // remove all instances of clip_to_discard.N in representations.value.transition.list.copy_of
            trans_representations = cleanClipStorage(clip_to_discard, transition_to_associate)

        }

        // go to representations > transition and modify init / end with clip_to_associate -- must run
        // even when clip_to_discard is null (a transition orphaned by a clip removal, being
        // re-associated to a *new* clip), otherwise the transition/clip never actually get linked
        // in storage even though the clone representations below still get drawn
        representations.value.filter(item => item.id === transition_to_associate)[0][clip_type] = clip_to_associate

        // go to representations > clip_to_associate and put trans_in / trans_out to transition_to_associate
        representations.value.filter(item => item.id === clip_to_associate)[0][`trans_${trans_type}`] = transition_to_associate
        
        // get values from clip_to_associate
        var clp1 = JSON.parse(JSON.stringify(representations.value.filter(item => item.id === clip_to_associate)[0]))

        //console.log(representations.value.filter(item => item.id === transition_to_associate)[0].list)

        //const repr_trans_list = []
        const clip_trans_relation = []
        // generate new list of representations for the transition
        clp1.list.forEach(item => {

            var repr_trans_item = {}

            var trans_id = `id_${nextEntityId()}`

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
            label_trans_item.copy_of = item.id
            label_trans_item.copy_of_parent = clip_to_associate

            label_trans_item.id = `id_${nextEntityId()}`
            label_trans_item.name = label_trans_item.id
            label_trans_item.properties = item.properties

            // push into transition list
            representations.value.filter(item => item.id === transition_to_associate)[0].labels.push(label_trans_item)
        })

        // generate new list of measurements for the transition
        clp1.others.forEach(item => {

            var other_trans_item = {}

            other_trans_item.initial = clip_type === 'init'
            other_trans_item.copy_of = item.id
            other_trans_item.copy_of_parent = clip_to_associate
            other_trans_item.properties = JSON.parse(JSON.stringify(item.properties))
            other_trans_item.show = item.show
            other_trans_item.visible = item.visible

            other_trans_item.kind = item.kind
            if(item.kind === 'dist') other_trans_item.dist = item.dist
            else other_trans_item.angle = item.angle
            other_trans_item.id = `id_${nextEntityId()}`
            other_trans_item.name = other_trans_item.id
            other_trans_item.properties.name = other_trans_item.id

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

        const trans_kf_id = `kf_${transition_to_associate}_${trans_frame}`
        const trans_kf = storedRepresentations.filter(item => item.id === transition_to_associate)[0]
            .keyframes.filter(item => item.id === trans_kf_id)[0]
        trans_kf.orientation = new_or
        // the timeline model keeps its own copy (read by the Align buttons' selection, among others)
        setTimelineKeyframeOrientation(trans_kf_id, new_or)

        // associating a clip to the outer end of a fade turns it into a transition: its keyframe (a small circle)
        // gets the shape of a transition keyframe (a full-height rect, as storeNewTransition creates them), so it is
        // as easy to pick as the other one; the glyph drawn over it comes from init / end, not from this
        const timeline_kf = timelineModel.rows.flatMap(row => row.keyframes).find(item => item.id === trans_kf_id)
        for(const kf of new Set([trans_kf, timeline_kf])) {
            if(kf && kf.style && kf.style.shape === 'circle') {
                kf.style.shape = 'rect'
                kf.style.height = 30
            }
        }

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
        getClipColors,
        storeNewTransition,
        storeNewFade,
        storeNewRepresentation,
        storeNewCaption,
        //loadProjectRepresentations,
        getStoredRepresentationsList,
        getAllRepresentations,
        repairKeyframeMaps,
        getRepresentationOwnerKey,
        getAllCaptions,
        getRowKeyframes,
        getRowKeyframesC,
        getLastKeyframe,
        getKeyframeOrientation,
        getStoredKeyframe,
        getNextTimelineGap,
        getPreviousTimelineGap,
        getNextTimelineGapC,
        getPreviousTimelineGapC,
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
        recalculateAllKFBounds,
        rebuildKeyframeMaps,
        setKeyframeTimes,
        shiftTimeline,
        getStoredCaptionsList,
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
        addRepresentationToList,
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
        updateRepresentationListProp,
        removeClipStorage,
        removeCaptionStorage,
        removeTransitionStorage,
        cleanClipStorage,
        nextEntityId,
        getMaxCaptionNames,
        getLastRepresentationNames,
        getClipRepresentations,
        getCaptionProperties,
        updateCaptionStorage,
        checkIfSuitableForTransition,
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
        setKFTime,
        setKFTimeTrj,
        getKFMin,
        getKFMax,
        getTrajectoryClip,
        getTransitionTrajectory,
        setTrajectoryStatus,
        getTrajectoryStatus,
        getTransTrajectoryStatus,
        setTrajectorySettings,
        setTrajectorySettingsProp,
        setTrajectorySettingsFit,
        setTrajectorySettingsPropFit,
        getTrajectorySettingsPropFit,
        setAllFrameCount,
        setAllTrajectoryRanges,
        fitAllTrajectoryRanges,
        resetAllTrajectorySettings,
        adjustTrajectorySettings,
        moveTransOutToClip,
        splitTrajectorySettings,
        getJoinableClips,
        getJoinableCaptions,
        sameClipContent,
        joinTrajectorySettings,
        getAllKeyframes,
        getAlignableKeyframes,
        getAllKeyframesC,
        reassociateClipTrans
    }

}