import { ref, computed } from 'vue'
import useStage from "@/modules/ngl/useStage"
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import mouseControls from '@/modules/ngl/mouseControls'
import globals from '@/globals'

let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const { getStage } = useStage()
    const { currentComponentName } = useComponents()
    const { representationNames, storeNewRepresentation, getRowKeyframes } = structureStorage()
    const { settings, timeline, timelineModel, setKeyframe, getProperty, addFirstRepresentation } = structureSettings()
    const { enableControls } = mouseControls()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)
    const timelineStep = computed(() => settings.timelineStep)

    const setCurrentRepresentation = (value, name) => {
        currentRepresentation.value = value
        //currentRepresentationName.value = currentRepresentation.value.name
        currentRepresentationName.value = name
    }

    const createNewRepresentation = () => {
        console.log("New representation")

        //console.log(representationNames)
        // getting keys of representationNames
        var keys = Object.keys(representationNames);
        // getting max representation id (repr_X)
        var max_repr = parseInt(Math.max(...keys))
        // new representation name
        const new_repr_name = `repr_${max_repr + 1}`
        // previous representation name (the new one will be exactly after this one)
        const prev_repr_name = `repr_${max_repr}`

        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        const newRepr = currComp.addRepresentation( "licorice", { name: `${new_repr_name}.1`, sele: "*",  color:'sstruc' } )

        // get keyframes from previous representation
        const prevKeyframes = getRowKeyframes(prev_repr_name)
        //set new keyframes time according to last kf of previous representation
        //const kfs_time = [prevKeyframes[1].val + globals.timeline.step, prevKeyframes[1].val + globals.timeline.step + globals.representations.kf_gap]
        // *******************
        const kfs_time = [prevKeyframes[1].val + timelineStep.value, prevKeyframes[1].val + timelineStep.value + globals.representations.kf_gap]
        // *******************
        // store representation
        storeNewRepresentation(new_repr_name, newRepr, prevKeyframes[1].orientation, kfs_time)

        // get keyframes from new representation
        const newKeyframes = getRowKeyframes(new_repr_name)
        // update timeline model
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0].keyframes.push(...newKeyframes)

        // sets previous representation maximum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === prevKeyframes[1].id)[0].max = prevKeyframes[1].val
        // sets new representation minimum value
        timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === newKeyframes[0].id)[0].min = newKeyframes[0].val

        // set time timeline to first frame of the new representation
        timeline.setTime(newKeyframes[0].val)
        // set keyframe to first frame of the new representation
        setKeyframe(newKeyframes[0].id)

        // enable mouse controls
        enableControls(stage)

        // set current representation
        setCurrentRepresentation(newRepr, new_repr_name)

        // create new representation in settings
        addFirstRepresentation(new_repr_name)

        /*
        * recalculate ALL when moving representations :______)
        * think of how to recalculate the gaps between representations when frame rate is changed
        */
    }

    // TODO IN A SINGLE FOR????
    const setRepresentationsVisibility = (representation, status) => {
        // set all representations in the group 'representation' to true
        const re = new RegExp(`${representation}.*`, 'gm')
        for(const item of stage.getRepresentationsByName(re).list){
            //console.log(item.parameters.name)
            item.setVisibility( status )
        }
        // set all representations that are not in the group 'representation' to false
        const re2 = new RegExp(`^((?!(${representation})).)*$`, 'gm')
        for(const item of stage.getRepresentationsByName(re2).list){
            //console.log(item.parameters.name)
            item.setVisibility( !status )
        }
    }

    const getRepresentationByName = (name) => {
        const re = new RegExp(`${name}.*`, 'gm')
        return stage.getRepresentationsByName(re).list[0]
    }

    return { 
        currentRepresentation,
        currentRepresentationName,
        setCurrentRepresentation,
        createNewRepresentation,
        setRepresentationsVisibility,
        getRepresentationByName
    }

}