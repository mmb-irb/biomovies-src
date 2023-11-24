import { ref, computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import mouseControls from '@/modules/ngl/mouseControls'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
//import useMeasurements from '@/modules/structure/useMeasurements'
import useLabels from '@/modules/structure/useLabels'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import globals from '@/globals'

let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const toast = useToast()
    const { getStage } = useStage()
    const { currentComponentName/*, currentComponent*/ } = useComponents()
    const { 
        //representationNames, 
        setClipBounds,
        storeNewRepresentation, 
        getRowKeyframes, 
        addFirstRepresentation, 
        getNextTimelineGap, 
        cloneRepresentationFromClip, 
        removeClipStorage,
        getMaxRepresentationNames,
        getLastRepresentationNames,
        setKeyframeOrientation,
        cleanClipStorage,
        checkRepresentationVisibility,
        getNumberOfOnlyClips,
        getTransitionInitEnd,
        adjustTrajectorySettings,
        getAllRepresentations,
        reassociateClipTrans
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { settings, timeline, timelineModel, setKeyframe, getProperty, setProperty, setCurrentClip, setSaved } = structureSettings()
    const { enableControls } = mouseControls()
    const { drawNewRepresentation } = drawRepresentation()
    //const { createDistance, createAngle, getMeasurements, deleteMeasurement } = useMeasurements()
    const { getLabelsByClip, cloneLabel, deleteClipLabels } = useLabels()
    const { cloneListOfRepresentations, cloneRepresentation, cloneListOfMeasurements, removeClipRepresentations } = commonRepresentations()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)
    //const currComp = computed(() => currentComponent.value)
    //const timelineStep = computed(() => settings.timelineStep)
    const currClip = computed(() => settings.currentClip)
    const kfPair = computed(() => settings.kfPair)

    const setCurrentRepresentation = (value, name) => {
        if(name) {
            if(name.includes('trans')) {
                currentRepresentation.value = null
                currentRepresentationName.value = null
            } else {
                currentRepresentation.value = value
                //currentRepresentationName.value = currentRepresentation.value.name
                currentRepresentationName.value = name
                console.log('setting current representation to ', name)
            }
        }

        if(value === null && name === null) {
            currentRepresentation.value = null
            currentRepresentationName.value = null

            console.log('setting current representation to null')
        }
    }

    const checkIfKfsSameClip = () => {
        if(kfPair.value) {
            var g1 = kfPair.value.kfs[0].id.match(globals.timeline.kf_regex)[1]
            return kfPair.value.kfs[1].id.includes(g1)
        }

        //console.log(kfPair.value)

        return true
    }

    const createNewClip = () => {

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Before creating a new clip, an existing one must be selected. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(!checkIfKfsSameClip()) {
            toast.add({ 
                severity:'warn', 
                summary: 'Keyframes must belong to the same clip', 
                detail: `Before creating a new clip, an existing one must be selected, and the two keyframes must belong to this same clip. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log("New clip")

        //console.log(representationNames)
        // getting keys of representationNames
        /*var keys = Object.keys(representationNames);
        // getting max clip id (repr_X)
        var max_repr = parseInt(Math.max(...keys))*/
        var max_repr = getMaxRepresentationNames()
        // new clip name
        const new_repr_name = `repr_${max_repr + 1}`
        // previous clip name (the new one will be exactly after this one)
        //const prev_repr_name = `repr_${max_repr}`
        const prev_repr_name = currClip.value
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation (first one of new clip)
        //const newRepr = currComp.addRepresentation( 'licorice', { name: `${new_repr_name}.1`, sele: '*',  color:'sstruc' } )
        const newRepr = currComp.addRepresentation( globals.representations.initRepresentation.style, { 
            name: `${new_repr_name}.1`, 
            sele: globals.representations.initRepresentation.properties.sele, 
            radius: globals.representations.initRepresentation.properties.radius,
            color: globals.representations.initRepresentation.properties.color
        } )

        // get keyframes from selected clip
        const prevKeyframes = getRowKeyframes(prev_repr_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to selected clip (either next to selected clip or at the end of the timeline)
        // *******************
        const nxt_tml_gp = getNextTimelineGap(prevKeyframes)
        const new_repr_kfs = nxt_tml_gp.new_keyframes
        //const kfs_time = [prevKeyframes[1].val + timelineStep.value, prevKeyframes[1].val + timelineStep.value + globals.representations.kf_gap]
        //console.log(kfs_time)
        // *******************
        // store clip
        storeNewRepresentation(new_repr_name/*, newRepr*/, prevKeyframes[1].orientation, new_repr_kfs)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_repr_name)
        // update timeline model
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...newKeyframes)

        // sets previous clip maximum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === prevKeyframes[1].id)[0].max = prevKeyframes[1].val
        // sets new clip minimum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === newKeyframes[0].id)[0].min = newKeyframes[0].val
        // if new clip between clips, set max value for new and min for next clip
        if(nxt_tml_gp.limits.limit_new) {
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === newKeyframes[1].id)[0].max = nxt_tml_gp.limits.limit_new
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === nxt_tml_gp.limits.next_clip)[0].min = nxt_tml_gp.limits.limit_next
        }

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        
        // set keyframe to first frame of the new clip
        setKeyframe(new_kf)

        // enable mouse controls
        enableControls(stage)

        // set current representation
        setCurrentRepresentation(newRepr, new_repr_name)

        // create new representation in settings
        addFirstRepresentation(new_repr_name)

        // adjust trajectories (tricky)
        adjustTrajectorySettings(prev_repr_name, new_repr_name)

        // set time timeline to first frame of the new clip
        timeline.object.setTime(new_time)

        /*
        * think of how to recalculate the gaps between representations when frame rate is changed
        */

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'add', item_name: new_repr_name })
    }

    const cloneClip = () => {

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Please select the clip to clone. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(!checkIfKfsSameClip()) {
            toast.add({ 
                severity:'warn', 
                summary: 'Keyframes must belong to the same clip', 
                detail: `Before creating a new clip, an existing one must be selected, and the two keyframes must belong to this same clip. The new clip will be added <strong>after this selected clip</strong>. If there
                is not enough space, the new clip will be added at <strong>the end of the timeline</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        console.log("Clone current clip")

        // getting keys of representationNames
        /* var keys = Object.keys(representationNames);
        // getting max clip id (repr_X)
        var max_repr = parseInt(Math.max(...keys))*/
        var max_repr = getMaxRepresentationNames()

        // new clip name
        const new_clip_name = `repr_${max_repr + 1}`
        // previous clip name (the new one will be exactly after this one)
        const prev_clip_name = currClip.value
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        // get new clip (cloned from old one)
        const clonedRepr = cloneRepresentationFromClip(prev_clip_name, new_clip_name)
        const new_clip = clonedRepr.clip
        // get array of equivalences between original label id and cloned label id
        const labelsOldNew = clonedRepr.labels

        // clone all representations of the old_clip to stage
        cloneListOfRepresentations(new_clip, stage)

        // clone all measurements of the old_clip to stage
        cloneListOfMeasurements(new_clip, stage, new_clip_name, 'clip')

        // labels
        // check if there are labels for the original clip
        var lbls = getLabelsByClip(prev_clip_name)
        if(lbls.length) {
            lbls.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                // pass new label id (previously created in representations)
                cloneLabel(currComp, prev_clip_name, new_clip_name, nil, labelsOldNew.filter(item => item.old === nil)[0].new)
            })
        }

        // create useLabels.cloneLabel

        //console.log(currComp)

        // get keyframes from selected clip
        const prevKeyframes = getRowKeyframes(prev_clip_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to selected clip (either next to selected clip or at the end of the timeline)
        const nxt_tml_gp = getNextTimelineGap(prevKeyframes)
        const new_repr_kfs = nxt_tml_gp.new_keyframes
        // store clip
        storeNewRepresentation(new_clip_name, /*newRepr,*/ prevKeyframes[1].orientation, new_repr_kfs)

        // get keyframes from new clip
        const newKeyframes = getRowKeyframes(new_clip_name)
        // update timeline model
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...newKeyframes)

        // sets previous clip maximum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === prevKeyframes[1].id)[0].max = prevKeyframes[1].val
        // sets new clip minimum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === newKeyframes[0].id)[0].min = newKeyframes[0].val
        // if new clip between clips, set max value for new and min for next clip
        if(nxt_tml_gp.limits.limit_new) {
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === newKeyframes[1].id)[0].max = nxt_tml_gp.limits.limit_new
            timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === nxt_tml_gp.limits.next_clip)[0].min = nxt_tml_gp.limits.limit_next
        }

        // if setTime is set to the current time, the timeline does not refreshes, so this little trick compares
        // the current time with the first frame of the transition and if the crash, moves the ticker to the last frame of the transition
        const new_time = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].val : newKeyframes[0].val
        // same of new_time =)
        const new_kf = timeline.object.getTime() === newKeyframes[0].val ? newKeyframes[1].id : newKeyframes[0].id
        // set time timeline to first frame of the new clip
        timeline.object.setTime(new_time)
        // set keyframe to first frame of the new clip
        setKeyframe(new_kf)

        // enable mouse controls
        enableControls(stage)

        // set current representation
        // Not sure if this null will work. If not, get the first representation of the new clip (repr_X.1)
        // ????????????????
        setCurrentRepresentation(null, new_clip_name)
        // ????????????????

        setProperty('removeClipEnabled', true)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'add', item_name: new_clip_name })

    }

    const checkOrphanTransition = (trans) => {
        console.log(trans)

        let isOrphan = false
        let t
        if(trans.in) {
            // get from representations if trans.in has init === null && end === null
            t = getTransitionInitEnd(trans.in)
            if(t.init === null & t.end === null ) isOrphan = true
        }

        if(trans.out) {
            // get from representations if trans.out has init === null && end === null
            t = getTransitionInitEnd(trans.out)
            if(t.init === null & t.end === null ) isOrphan = true
        }

        return isOrphan

    }

    const removeClip = (clip) => {
        console.log(`removing clip ${clip}`)

        // check if it's the only clip (it can happend when there is only a clip AND a transition)
        if(getNumberOfOnlyClips() < 2) {
            toast.add({ 
                severity:'warn', 
                summary: 'Unable to remove clip', 
                detail: `The last clip of the timeline can't be removed.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        // get clip bounds for recalculating min / max further
        setClipBounds(clip)

        // clean representations & representationNames from structureStorage 
        const trans = removeClipStorage(clip)

        // if transition associated to clip, clean Storage representations 
        // and remove transitions representations from stage
        let ts
        if(trans.in) {
            ts = cleanClipStorage(clip, trans.in)
            // remove representations in transition
            const ret1 = new RegExp(`\\b${ts.transitions.join('\\b|\\b')}\\b`, 'gm')
            console.log(ret1)
            for(const item of stage.getRepresentationsByName(ret1).list) {
                currComp.removeRepresentation(item)
            }
            // remove measurements in transition
            if(ts.measurements.length > 0) {
                const rem1 = new RegExp(`\\b${ts.measurements.join('\\b|\\b')}\\b`, 'gm')
                for(const item of stage.getRepresentationsByName(rem1).list) {
                    currComp.removeRepresentation(item)
                }
            }
            // remove labels in transition
            ts.labels.forEach(item => {
                currComp.eachAnnotation( (annotation) => {
                    if(annotation.id === item) currComp.removeAnnotation(annotation)
                })
            })
        }
        if(trans.out) {
            ts = cleanClipStorage(clip, trans.out)
            // remove representations in transition
            const ret2 = new RegExp(`\\b${ts.transitions.join('\\b|\\b')}\\b`, 'gm')
            for(const item of stage.getRepresentationsByName(ret2).list) {
                currComp.removeRepresentation(item)
            }
            // remove measurements in transition
            if(ts.measurements.length > 0) {
                const rem2 = new RegExp(`\\b${ts.measurements.join('\\b|\\b')}\\b`, 'gm')
                for(const item of stage.getRepresentationsByName(rem2).list) {
                    currComp.removeRepresentation(item)
                }
            }
            // remove labels in transition
            ts.labels.forEach(item => {
                currComp.eachAnnotation( (annotation) => {
                    if(annotation.id === item) currComp.removeAnnotation(annotation)
                })
            })
        }

        // warn about orphan transitions
        const orphan = checkOrphanTransition(trans)
        if(orphan) {
            toast.add({ 
                severity:'warn', 
                summary: 'Orphan transition', 
                detail: `There is a <strong>transition with no clips associated</strong>. It's recommended to remove it from the timeline.`,
                group: 'bc',
                life: 10000
            });
        }

        // remove clip representations
        removeClipRepresentations(clip, stage)

        /*const re = new RegExp(`.*\\b${clip}\\b.*`, 'gm')
        console.log(re)
        for(const item of stage.getRepresentationsByName(re).list) {
            //console.log(item)
            currComp.removeRepresentation(item)
        }*/
        // remove labels
        deleteClipLabels(stage, clip)

        const new_kfs = timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                            .keyframes.filter(item => item.clip !== clip)
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes = new_kfs

        timeline.object.redraw()

        // set current representation to the last one of the timeline
        // TODO: SET TO LAST BEFORE REMOVED?
        var last_repr = getLastRepresentationNames()
        //console.log(last_repr)
        
        setCurrentRepresentation(null, last_repr)

        setProperty('removeClip', { status: false, name: null })

        setCurrentClip(null)

        //console.log(currComp)

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'clip', action: 'remove', item_name: clip })
    }

    const associateClipTrans = (kf1, kf2) => {
        
        // error when both of the kf's belong to a transition
        if(kf1.id.includes('trans') && kf2.id.includes('trans')) {
            toast.add({ 
                severity: 'warn', 
                summary: 'Two transition keyframes provided', 
                detail: `In order to <strong>associate</strong> a clip and a transition, <strong>one of the keyframes</strong> must belong to a <strong>clip</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        // error when none of the kf's belong to a transition
        if(!kf1.id.includes('trans') && !kf2.id.includes('trans')) {
            toast.add({ 
                severity: 'warn', 
                summary: 'Two clip keyframes provided', 
                detail: `In order to <strong>associate</strong> a clip and a transition, <strong>one of the keyframes</strong> must belong to a <strong>transition</strong>.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        //console.log(kf1, kf2)

        let transition_to_associate, kf_trans, clip_to_associate, kf_clip

        // get kf transition and save transition_to_associate
        if(kf1.id.includes('trans')) {
            kf_trans = kf1.id
            transition_to_associate = kf1.id.match(globals.timeline.kf_regex)[1]
        } else {
            kf_trans = kf2.id
            transition_to_associate = kf2.id.match(globals.timeline.kf_regex)[1]
        }

        //console.log('transition to associate: ' + transition_to_associate)

        // check type of trans kf (1: init / 2: end)
        let trans_type = kf_trans.match(globals.timeline.kf_type_regex)[1] === '1' ? 'out' : 'in'
        //console.log('type of transition: ' + trans_type)

        // get kf clip and save clip_to_associate
        if(kf1.id.includes('repr')) {
            kf_clip = kf1.id
            clip_to_associate = kf1.id.match(globals.timeline.kf_regex)[1]
        } else {
            kf_clip = kf2.id
            clip_to_associate = kf2.id.match(globals.timeline.kf_regex)[1]
        }

        //console.log('clip to associate: ' + clip_to_associate)

        // check type of clip kf (1: init / 2: end)
        let clip_type = kf_clip.match(globals.timeline.kf_type_regex)[1] === '1' ? 'end' : 'init'
        //console.log('type of clip: ' + clip_type)

        // update storage structure
        const result_storage = reassociateClipTrans(transition_to_associate, clip_to_associate, trans_type, clip_type)
        const trans_representations = result_storage.tr

        // CLEAN STAGE FROM DISCARDED REPRESENTATIONS
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        if(trans_representations) {
            // remove all representations in stage
            const ret = new RegExp(`\\b${trans_representations.transitions.join('\\b|\\b')}\\b`, 'gm')
            for(const item of stage.getRepresentationsByName(ret).list) {
                currComp.removeRepresentation(item)
            }
            // remove measurements in transition
            if(trans_representations.measurements.length > 0) {
                const rem = new RegExp(`\\b${trans_representations.measurements.join('\\b|\\b')}\\b`, 'gm')
                for(const item of stage.getRepresentationsByName(rem).list) {
                    currComp.removeRepresentation(item)
                }
            }
            // remove labels in transition
            trans_representations.labels.forEach(item => {
                currComp.eachAnnotation( (annotation) => {
                    if(annotation.id === item) currComp.removeAnnotation(annotation)
                })
            })
        }

        // DRAW NEW REPRESENTATIONS
        const clip_to_clone = result_storage.nc
        const clip_trans_relation = result_storage.rel
        clip_to_clone.list.forEach(o => {
            let sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.properties.selectionText
            } else {
                sele = o.properties.selection.id
            }

            var newProps = {
                sele: sele,
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }
            
            var new_trans_name = clip_trans_relation.filter(item => item.clp === o.id)[0].trns
            cloneRepresentation(stage, new_trans_name, o.properties.style.id, newProps)
        })

        // DRAW NEW MEASUREMENTS
        var new_trans_params = result_storage.nt
        cloneListOfMeasurements(new_trans_params, stage, transition_to_associate, 'trans', 't')

        // DRAW NEW LABELS
        new_trans_params.labels.forEach(o => {
            var old_nil = o.copy_of.match(globals.timeline.m_regex)[3]
            var new_nil = o.id.match(globals.timeline.mt_regex)[3]
            // pass new label id (previously created in representations)
            cloneLabel(currComp, clip_to_clone.id, transition_to_associate, old_nil, new_nil, o.initial)
        })

        // console.log(getAllRepresentations())

        timeline.object.setTime(kf1.val)

        toast.add({ 
            severity:'info', 
            summary: 'Association completed', 
            detail: `The selected transition and clip have been properly associated.`,
            group: 'bc',
            life: 10000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'group', action: 'associate' })
        
    }

    /*const reorientClip = (clip, type) => {

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail: `Please <strong>select the clip</strong> in wich you want to reorient its keyframes.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        if(!checkIfKfsSameClip()) {
            toast.add({ 
                severity:'warn', 
                summary: 'Keyframes must belong to the same clip', 
                detail: `In order to reorient two keyframes, both of them must belong to the <strong>same clip</strong>.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        // kf id to change (opposite of type)
        let to_change = (type === 1) ? 2 : 1
        // get clip keyframes
        const kfs = getRowKeyframes(clip)
        // get kf from which we need to take the orientation
        const init_kf = kfs.filter(item => item.id === `kf_${clip}_${type}`)[0]
        // set KF orientation for the other kf of the clip
        setKeyframeOrientation(`kf_${clip}_${to_change}`, init_kf.orientation) 

    }*/

    const reorientFrames = (type) => {

        const multKfs = getProperty('multipleKFs')

        if(multKfs.length < 2) {
            var submsg1 = (type === 1) ? 'first one to the last one' : 'last one to the first one'
            toast.add({ 
                severity:'warn', 
                summary: 'Not enough keyframes selected', 
                detail: `Please <strong>select at least two keyframes</strong> for applying the orientation of the ${submsg1}.`,
                group: 'bc',
                life: 10000
            });
            return false;
        }

        if(type === 1) multKfs.sort((a,b) => a.val - b.val)
        else multKfs.sort((a,b) => b.val - a.val)

        // get source and destination KF
        const kf_src = multKfs[0]
        const kf_dst = multKfs[multKfs.length - 1]
        // set KF orientation for the other kf of the clip
        setKeyframeOrientation(kf_dst.id, kf_src.orientation)

        // dirty trick for "resetting" the timeline and show new representation when current kf is the one that must change
        var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        setTimeout(() => timeline.object.setTime(ct), 1 )

        var submsg2 = (type === 2) ? ['first', 'last'] : ['last', 'first']
        toast.add({ 
            severity:'info', 
            summary: 'Keyframes reoriented', 
            detail: `The <strong>${submsg2[0]} keyframe</strong> of the selection has been aligned with the <strong>${submsg2[1]} one</strong>.`,
            group: 'bc',
            life: 10000
        });

        // set saved to false & update history
        setSaved(false)
        pushToHistory('timeline', { item_type: 'keyframe', action: 'modify', item_name: kf_dst.id })

    }

    const setRepresentationsVisibility = (clip, status) => {
        // set all representations in the group 'clip' to true
        //const re = new RegExp(`${clip}.*`, 'gm')
        const re = new RegExp(`.*\\b${clip}\\b.*`, 'gm')
        for(const item of stage.getRepresentationsByName(re).list){
            //console.log(item.parameters.name)
            //console.log(item.parameters.name, item.parameters.visible)
            if(checkRepresentationVisibility(clip, item.parameters.name) !== false)
                item.setVisibility( status )
        }
        // set all representations that are not in the group 'clip' to false
        //const re2 = new RegExp(`^((?!(${clip})).)*$`, 'gm')
        const re2 = new RegExp(`^((?!(${clip}\\..*)).)*$`, 'gm')
        //console.log(stage.getRepresentationsByName(re2).list)
        for(const item of stage.getRepresentationsByName(re2).list){
            //console.log(item.parameters.name)
            item.setVisibility( !status )
        }
    }

    const setLabelsVisibility = (representation, status) => {
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                if(annotation.repr === representation) {
                    annotation.setVisibility(status)
                } else {
                    annotation.setVisibility(!status)
                }
            })
        })
    }

    const getRepresentationByName = (name) => {
        const re = new RegExp(`${name}.*`, 'gm')
        return stage.getRepresentationsByName(re).list[0]
    }

    const setSelectionRepresentation = (stage, repname, selection) => {
        stage.getRepresentationsByName(repname).list.forEach(function( item ){
            item.setSelection( selection )
        })
    }

    const setOpacityRepresentation = (stage, repname, opacity) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            item.setParameters( { opacity: (opacity / 100) } )
        }
    }

    const setRadiusRepresentation = (stage, repname, radius) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            item.setParameters( { radius: (radius / 10) } )
        }
    }

    const setColorRepresentation = (stage, repname, colorScheme, color) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            if(colorScheme === 'uniform') item.setColor( color )
            else item.setColor( colorScheme )
        }
    }

    /*const cloneRepresentation = (stage, repname, style, props) => {

        //console.log(currentRepresentationName.value)

        // get current component
        var comp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        drawNewRepresentation(comp, style, repname, props)

    }*/

    const setMolecularRepresentation = (stage, repname, mol_repr, props, visibility = true) => {
        // get current component
        var comp = stage.getComponentsByName(currCompName.value).list[0]
        // get current representation(s)
        const re = new RegExp(`.*\\b${repname}\\b.*`, 'gm')
        console.log(repname, re)
        console.log(stage.getRepresentationsByName(re).list)
        // remove current representation(s)
        for(const item of stage.getRepresentationsByName(re).list) {
            comp.removeRepresentation(item)
        }
        // create new representation
        drawNewRepresentation(comp, mol_repr, repname, props, visibility)

        // dirty trick for "resetting" the timeline and avoid to load all the captions at the same time
        /*var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        setTimeout(() => timeline.object.setTime(ct), 1 )*/

        // COMPROVAR QUE timeline.object.getTime() ÉS ENTRE ELS FRAMES DEL CLIP (parent de repname)
        // SI NO HI ÉS, ANAR AL 1R KF
        //timeline.object.setTime(1100)

        // I QUE DESPRÉS SELECCIONI ELS DOS FRAMES A PODER SER (SELECCIONAR CLIP, HEHE) O UN (timeline.select???)
    }

    const setVisibilityRepresentation = (stage, repname, status) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            item.setVisibility( status )
        }
    }

    const setVisibilityClip = (stage, groupname, status) => {
        const re = new RegExp('(' + groupname + '.\\d+)', 'g')
        for(const item of stage.getRepresentationsByName(re).list) {
            item.setVisibility( status )
        }
    }

    /*const deleteRepresentation = (stage, repname) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            item.dispose()
        }
    }*/

    return { 
        currentRepresentation,
        currentRepresentationName,
        setCurrentRepresentation,
        createNewClip,
        cloneClip,
        removeClip,
        //reorientClip,
        reorientFrames,
        associateClipTrans,
        setRepresentationsVisibility,
        setLabelsVisibility,
        getRepresentationByName,
        setSelectionRepresentation,
        setOpacityRepresentation,
        setRadiusRepresentation,
        setColorRepresentation,
        //cloneRepresentation,
        setMolecularRepresentation,
        setVisibilityRepresentation,
        setVisibilityClip,
        //deleteRepresentation
    }

}