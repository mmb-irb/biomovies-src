import { ref, computed } from 'vue'
import useStage from "@/modules/ngl/useStage"
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import { representations } from '../../globals'

let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const { getStage } = useStage()
    const { currentComponentName } = useComponents()
    const { representationNames, storeNewRepresentation, getRowKeyframes } = structureStorage()
    const { timeline, timelineModel, setKeyframe } = structureSettings()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)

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

        // PROVISIONAL UNTIL IT WORKS
        const kfs_time = [1100, 2100]
        storeNewRepresentation(new_repr_name, newRepr, stage.viewerControls.getOrientation(), kfs_time)

        const newKeyframes = getRowKeyframes(new_repr_name)
        timelineModel.rows.filter(item => item.id === 'Representations')[0].keyframes.push(...newKeyframes)

        //console.log(timelineModel)
        timeline.setTime(1100)
        // set keyframe (first of new)
        //console.log(newKeyframes)
        setKeyframe('kf_repr_2_1')

        setCurrentRepresentation(newRepr, new_repr_name)

        /*
        * calculate new keyframe times (from prev last frame)
        * put time of the first one (timeline.setTime())
        * set keyframe (get name of the first KF of the new representation)
        * calculate new orientation from the second keyframe of the last representation
        * recalculate ALL when moving representations :______)
        */
    }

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