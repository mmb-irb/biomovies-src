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
/*import mouseControls from '@/modules/ngl/mouseControls'
import drawRepresentation from '@/modules/ngl/drawRepresentation'


*/

/*let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)*/

export default function useTransitions() {

    const toast = useToast()

    const { getStage } = useStage()
    const { currentComponentName/*, currentComponent*/ } = useComponents()
    const { 
        /*representationNames, 
        getClipBounds,
        storeNewRepresentation, 
        getRowKeyframes, 
        addFirstRepresentation, 
        getNextTimelineGap, 
        cloneRepresentationFromClip, 
        removeClipStorage,*/
        transitionExists,
        insertTransitionToRepresentations,
        getMaxtransitionNames
    } = structureStorage()
    const { settings/*, timeline, timelineModel, setKeyframe, getProperty, setProperty, setCurrentClip*/ } = structureSettings()
    const { cloneRepresentation } = useRepresentations()
    const { createDistance, createAngle, getMeasurements } = useMeasurements()
    const { getLabelsByClip, cloneLabel } = useLabels()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)
    const timelineStep = computed(() => settings.timelineStep)
    const kfPair = computed(() => settings.kfPair)

    const createTransition = () => {

        if(!kfPair.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No keyframe pair selected', 
                detail: `Please select <strong>two consecutive frames</strong> of different clips with a minimum gap of ${timelineStep.value * 4}ms between them to insert the new transition.`,
                group: 'bc',
                life: 15000
            });
            return false;
        }

        if(!kfPair.value.gap) {
            toast.add({ 
                severity:'warn', 
                summary: 'Insufficient gap between keyframes', 
                detail: `Please leave a <strong>minimum gap of ${timelineStep.value * 4}ms</strong> between the selected keyframes to insert the new transition.`,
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
            //console.log(rpr)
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
        // check if there are labels for the two clips
        var lbls1 = getLabelsByClip(kfPair.value.kfs[0].group)
        var lbls2 = getLabelsByClip(kfPair.value.kfs[1].group)

        // generate new labels if they exist in the two original clips
        if(lbls1.length) {
            lbls1.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                cloneLabel(currComp, kfPair.value.kfs[0].group, new_trans_name, nil)
            })
        }
        if(lbls2.length) {
            lbls2.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                cloneLabel(currComp, kfPair.value.kfs[1].group, new_trans_name, nil)
            })
        }
        //var lbls = [...lbls1, ...lbls2]

        console.log(currComp)

        // TODO: all the keyframes part

        // create structureStorage.storeNewTransition (mappedFrames, mappedKeyframes, etc) with different shape for KF's (circle?)
        // INSERT INTO storedRepresentations (DON'T CREATE A NEW storedTransitions)

        // update timelineModel

        // calculate limits for the transition and the two clips
        

    }

    return {
        createTransition
    }

}