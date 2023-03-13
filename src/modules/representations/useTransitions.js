import { ref, computed } from 'vue'
import globals from '@/globals'
import { useToast } from 'primevue/usetoast'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useMeasurements from '@/modules/structure/useMeasurements'
import useLabels from '@/modules/structure/useLabels'
//import mouseControls from '@/modules/ngl/mouseControls'
/*import drawRepresentation from '@/modules/ngl/drawRepresentation'


*/

/*let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)*/

export default function useTransitions() {

    const toast = useToast()

    const { getStage } = useStage()
    const { currentComponentName/*, currentComponent*/ } = useComponents()
    const { 
        getRowKeyframes,
        storeNewTransition,
        storeNewFade,
        transitionExists,
        transitionExistsSingle,
        insertTransitionToRepresentations,
        insertFadeToRepresentations,
        getMaxtransitionNames,
        setClipBounds,
        removeTransitionStorage,
        getTransitionProperties,
        getPrevTimelineGapSingle,
        getNextTimelineGapSingle
    } = structureStorage()
    const { settings, timeline, timelineModel, setKeyframe, getProperty, setProperty, setCurrentClip } = structureSettings()
    //const { enableControls } = mouseControls()
    const { cloneRepresentation, setCurrentRepresentation } = useRepresentations()
    const { createDistance, createAngle, getMeasurements } = useMeasurements()
    const { getLabelsByClip, cloneLabel, deleteClipLabels } = useLabels()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)
    const timelineStep = computed(() => settings.timelineStep)
    const kfPair = computed(() => settings.kfPair)

    const createTransition = () => {

        if(!kfPair.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe pair selected', 
                detail: `Please select <strong>two consecutive keyframes</strong> of different clips with a minimum gap of ${globals.representations.t_gap}ms between them to insert the new transition.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(kfPair.value.kfs[0].id.includes('trans') || kfPair.value.kfs[0].id.includes('trans')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Bad keyframes', 
                detail: `One or both selected keyframes belong to a Transition or to a Fade, please <strong>select two consecutive keyframes</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(!kfPair.value.gap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap between keyframes', 
                detail: `Please leave a <strong>minimum gap of ${globals.representations.t_gap}ms</strong> between the selected keyframes to insert the new transition.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(transitionExists(kfPair.value)) {
            toast.add({ 
                severity:'warn', 
                summary: 'Transition already exists', 
                detail: `A transition between this keyframe pair already exists.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log("Create transition")

        var max_trans = getMaxtransitionNames()

        // new transition name
        const new_trans_name = `trans_${max_trans + 1}`
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        const new_trans = insertTransitionToRepresentations(new_trans_name, kfPair.value)

        // clone all representations of the new_trans to stage
        new_trans.list.forEach(o => {
            var sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.props.selectionText
            } else {
                sele = o.properties.selection.id
            }
            //console.log(rpr)
            var newProps = {
                //sele: (o.properties.selection.id === 'custom') ? o.properties.selectionText : o.properties.selection.id,
                sele: sele,
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }
            cloneRepresentation(stage, o.name, o.properties.style.id, newProps)
        })
        // clone all measurements of the old_clip to stage
        new_trans.others.forEach(o => {
            if(o.id.indexOf('dist') !== -1) {
                // console.log("It's a distance")
                var nid = o.id.match(globals.timeline.mt_regex)[3]
                var ap = getMeasurements('distances').filter(item => item.id === nid)[0]
                const nd = createDistance(ap, currComp, new_trans_name)
            } else {
                // console.log("It's an angle")
                var nia = o.id.match(globals.timeline.mt_regex)[3]
                var at = getMeasurements('angles').filter(item => item.id === nia)[0]
                const nd = createAngle(at, currComp, new_trans_name)
            }
        })

        // labels
        // check if there are labels for the two clips
        var lbls1 = getLabelsByClip(kfPair.value.kfs[0].clip)
        var lbls2 = getLabelsByClip(kfPair.value.kfs[1].clip)

        // generate new labels if they exist in the two original clips
        if(lbls1.length) {
            lbls1.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                // CHECK IF LABEL EXISTS ALREADY IN REPRESENTATIONS, GET UUID AND PASS IT TO cloneLabel() IN ORDER TO AVOID THE CREATION OF A NEW UUID
                var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
                var old_id1 = trs.id.match(globals.timeline.mt_regex)[3]
                cloneLabel(currComp, kfPair.value.kfs[0].clip, new_trans_name, nil, old_id1, true)
            })
        }
        if(lbls2.length) {
            lbls2.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                // CHECK IF LABEL EXISTS ALREADY IN REPRESENTATIONS, GET UUID AND PASS IT TO cloneLabel() IN ORDER TO AVOID THE CREATION OF A NEW UUID
                var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
                var old_id2 = trs.id.match(globals.timeline.mt_regex)[3]
                cloneLabel(currComp, kfPair.value.kfs[1].clip, new_trans_name, nil, old_id2, false)
            })
        }
        //var lbls = [...lbls1, ...lbls2]

        //console.log(currComp)

        storeNewTransition(new_trans_name, kfPair.value)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_trans_name)
        // update timeline model
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...newKeyframes)

        // START FORM HERE
        //console.log(kfPair.value.kfs[0].val, kfPair.value.kfs[1].val)

        // sets previous clip maximum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === kfPair.value.kfs[0].id)[0].max = kfPair.value.kfs[0].val
        // sets next clip minimum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === kfPair.value.kfs[1].id)[0].min = kfPair.value.kfs[1].val
        
        //console.log(newKeyframes)

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new transition
        timeline.setTime(new_time)
        // set keyframe to first frame of the new transition
        setKeyframe(new_kf)

        // not enable mouse controls becaus it's a transition
        // enableControls(stage)

        // set current representation
        // Not sure if this null will work. If not, get the first representation of the new clip (repr_X.1)
        // ????????????????
        setCurrentRepresentation(null, new_trans_name)
        // ????????????????

        setProperty('removeClipEnabled', true)

    }

    const removeTransition = (trans) => {
        console.log(`removing transition ${trans}`)

        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        
        const trans_props = getTransitionProperties(trans)

        // get trans bounds for recalculating min / max further
        setClipBounds(trans)

        // clean representations & representationNames from strutureStorage 
        removeTransitionStorage(trans)

        // remove trans representations
        const re = new RegExp(`.*\\b${trans}\\b.*`, 'gm')
        for(const item of stage.getRepresentationsByName(re).list) {
             currComp.removeRepresentation(item)
        }
        // remove labels
        deleteClipLabels(stage, trans)

        const new_kfs = timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                            .keyframes.filter(item => item.clip !== trans)
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes = new_kfs

        // TODO: setTime TO LAST FRAME? TO LAST BEFORE REMOVED?
        timeline.setTime(0)

        // set to init representation of the transition
        setCurrentRepresentation(null, trans_props.init)

        setProperty('removeClip', { status: false, name: null })

        setCurrentClip(null)

    }

    const createFadeIn = () => {

        const cKF = getProperty('selectedKeyframe')
        if(!cKF) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe selected', 
                detail: `Please select <strong>a keyframe</strong> with a minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms before it to insert the Fade In transition.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(cKF.id.includes('trans')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Bad keyframe', 
                detail: `The selected keyframe belongs to a Transition or to a Fade, please <strong>select a clip keyframe</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        const multKfs = getProperty('multipleKFs')
        if(multKfs.length > 1) {
            toast.add({ 
                severity:'warn', 
                summary: 'More than one keyframe', 
                detail: `Fade In transition only works with a single keyframe selected.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        const type = cKF.id.match(globals.timeline.kf_type_regex)[1]
        if(type !== '1') {
            toast.add({ 
                severity:'warn', 
                summary: 'No initial keyframe selected', 
                detail: `For a Fade In transition, the initial keyframe of the clip must be selected.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        // check if there is a transition associated to this KF
        if(transitionExistsSingle(cKF.clip, 'end')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Transition already exists', 
                detail: `A transition associated to this keyframe already exists.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        const prev_tml = getPrevTimelineGapSingle(cKF)
        if(!prev_tml.hasGap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap', 
                detail: `Please leave a <strong>minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms</strong> between the selected keyframe and the previous one.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log('fade in')

        var max_trans = getMaxtransitionNames()

        // new transition name
        const new_trans_name = `trans_${max_trans + 1}`
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        const new_trans = insertFadeToRepresentations(new_trans_name, cKF.clip, 'in')

        console.log(new_trans)

        // clone all representations of the new_trans to stage
        new_trans.list.forEach(o => {
            var sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.props.selectionText
            } else {
                sele = o.properties.selection.id
            }
            var newProps = {
                sele: (o.properties.selection.id === 'custom') ? o.properties.selectionText : o.properties.selection.id,
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }
            cloneRepresentation(stage, o.name, o.properties.style.id, newProps)
        })
        // clone all measurements of the old_clip to stage
        new_trans.others.forEach(o => {
            if(o.id.indexOf('dist') !== -1) {
                // console.log("It's a distance")
                var nid = o.id.match(globals.timeline.mt_regex)[3]
                var ap = getMeasurements('distances').filter(item => item.id === nid)[0]
                const nd = createDistance(ap, currComp, new_trans_name)
            } else {
                // console.log("It's an angle")
                var nia = o.id.match(globals.timeline.mt_regex)[3]
                var at = getMeasurements('angles').filter(item => item.id === nia)[0]
                const nd = createAngle(at, currComp, new_trans_name)
            }
        })

        // labels
        // check if there are labels for the clip
        var lbls1 = getLabelsByClip(cKF.clip)
        // generate new labels if they exist in the two original clips
        if(lbls1.length) {
            lbls1.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
                var old_id1 = trs.id.match(globals.timeline.mt_regex)[3]
                cloneLabel(currComp, cKF.clip, new_trans_name, nil, old_id1, false)
            })
        }

        storeNewFade(new_trans_name, cKF, 'in', prev_tml.prev_val)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_trans_name)
        // update timeline model
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...newKeyframes)

        // sets next clip maximum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === cKF.id)[0].min = cKF.val

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new transition
        timeline.setTime(new_time)
        // set keyframe to first frame of the new transition
        setKeyframe(new_kf)

        // set current representation
        setCurrentRepresentation(null, new_trans_name)

        setProperty('removeClipEnabled', true)
    }

    const createFadeOut = () => {
        
        const cKF = getProperty('selectedKeyframe')
        if(!cKF) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe selected', 
                detail: `Please select <strong>a keyframe</strong> with a minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms after it to insert the Fade Out transition.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(cKF.id.includes('trans')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Bad keyframe', 
                detail: `The selected keyframe belongs to a Transition or to a Fade, please <strong>select a clip keyframe</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        const multKfs = getProperty('multipleKFs')
        if(multKfs.length > 1) {
            toast.add({ 
                severity:'warn', 
                summary: 'More than one keyframe', 
                detail: `Fade Out transition only works with a single keyframe selected.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        const type = cKF.id.match(globals.timeline.kf_type_regex)[1]
        if(type !== '2') {
            toast.add({ 
                severity:'warn', 
                summary: 'No final keyframe selected', 
                detail: `For a Fade Out transition, the final keyframe of the clip must be selected.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        const next_tml = getNextTimelineGapSingle(cKF)
        if(!next_tml.hasGap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap', 
                detail: `Please leave a <strong>minimum gap of ${globals.representations.t_gap + globals.timeline.step*2}ms</strong> between the selected keyframe and the next one.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        // check if there is a transition associated to this KF
        if(transitionExistsSingle(cKF.clip, 'init')) {
            toast.add({ 
                severity:'warn', 
                summary: 'Transition already exists', 
                detail: `A transition associated to this keyframe already exists.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log('fade out')

        var max_trans = getMaxtransitionNames()

        // new transition name
        const new_trans_name = `trans_${max_trans + 1}`
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        const new_trans = insertFadeToRepresentations(new_trans_name, cKF.clip, 'out')

        console.log(new_trans)

        // clone all representations of the new_trans to stage
        new_trans.list.forEach(o => {
            var sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.props.selectionText
            } else {
                sele = o.properties.selection.id
            }
            var newProps = {
                sele: (o.properties.selection.id === 'custom') ? o.properties.selectionText : o.properties.selection.id,
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }
            cloneRepresentation(stage, o.name, o.properties.style.id, newProps)
        })
        // clone all measurements of the old_clip to stage
        new_trans.others.forEach(o => {
            if(o.id.indexOf('dist') !== -1) {
                // console.log("It's a distance")
                var nid = o.id.match(globals.timeline.mt_regex)[3]
                var ap = getMeasurements('distances').filter(item => item.id === nid)[0]
                const nd = createDistance(ap, currComp, new_trans_name)
            } else {
                // console.log("It's an angle")
                var nia = o.id.match(globals.timeline.mt_regex)[3]
                var at = getMeasurements('angles').filter(item => item.id === nia)[0]
                const nd = createAngle(at, currComp, new_trans_name)
            }
        })

        // labels
        // check if there are labels for the clip
        var lbls1 = getLabelsByClip(cKF.clip)
        // generate new labels if they exist in the two original clips
        if(lbls1.length) {
            lbls1.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                var trs = new_trans.labels.filter(item => item.copy_of === o.name)[0]
                var old_id1 = trs.id.match(globals.timeline.mt_regex)[3]
                cloneLabel(currComp, cKF.clip, new_trans_name, nil, old_id1, true)
            })
        }

        storeNewFade(new_trans_name, cKF, 'out', null, next_tml.next_val)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_trans_name)
        // update timeline model
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...newKeyframes)

        // sets next clip maximum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === cKF.id)[0].max = cKF.val

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new transition
        timeline.setTime(new_time)
        // set keyframe to first frame of the new transition
        setKeyframe(new_kf)

        // set current representation
        setCurrentRepresentation(null, new_trans_name)

        setProperty('removeClipEnabled', true)

    }

    return {
        createTransition,
        removeTransition,
        createFadeIn,
        createFadeOut
    }

}