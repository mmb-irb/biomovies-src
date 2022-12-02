import { ref, computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import mouseControls from '@/modules/ngl/mouseControls'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import globals from '@/globals'

let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const toast = useToast()
    const { getStage } = useStage()
    const { currentComponentName/*, currentComponent*/ } = useComponents()
    const { representationNames, storeNewRepresentation, getRowKeyframes, addFirstRepresentation, getNextTimelineGap } = structureStorage()
    const { settings, timeline, timelineModel, setKeyframe, getProperty } = structureSettings()
    const { enableControls } = mouseControls()
    const { drawNewRepresentation } = drawRepresentation()

    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)
    //const currComp = computed(() => currentComponent.value)
    const timelineStep = computed(() => settings.timelineStep)
    const currClip = computed(() => settings.currentClip)

    const setCurrentRepresentation = (value, name) => {
        currentRepresentation.value = value
        //currentRepresentationName.value = currentRepresentation.value.name
        currentRepresentationName.value = name
    }

    const createNewClip = () => {

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail:'Before creating a new clip, an existing one must be selected. The new clip will be added at <strong>the end of the timeline</strong>.',
                group: 'bc',
                life: 10000
            });
            return false;
        }

        console.log("New clip")

        //console.log(representationNames)
        // getting keys of representationNames
        var keys = Object.keys(representationNames);
        // getting max representation id (repr_X)
        var max_repr = parseInt(Math.max(...keys))
        // new representation name
        const new_repr_name = `repr_${max_repr + 1}`
        // previous representation name (the new one will be exactly after this one)
        //const prev_repr_name = `repr_${max_repr}`
        const prev_repr_name = currClip.value
        
        // get current component
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        //const newRepr = currComp.addRepresentation( 'licorice', { name: `${new_repr_name}.1`, sele: '*',  color:'sstruc' } )
        const newRepr = currComp.addRepresentation( globals.representations.initRepresentation.style, { 
            name: `${new_repr_name}.1`, 
            sele: globals.representations.initRepresentation.properties.sele, 
            radius: globals.representations.initRepresentation.properties.radius,
            color: globals.representations.initRepresentation.properties.color
        } )

        // get keyframes from previous representation
        const prevKeyframes = getRowKeyframes(prev_repr_name)
        //console.log(prevKeyframes)
        //set new keyframes time according to last kf of previous representation
        //const kfs_time = [prevKeyframes[1].val + globals.timeline.step, prevKeyframes[1].val + globals.timeline.step + globals.representations.kf_gap]
        // *******************
        // TODO: SI NO HI HA ESPAI ENTRE EL CLIP SELECCIONAT I EL SEGÜENT (kfa + timelineStep.value < kfb), POSAR EL NOU DARRERE EL DARRER KF DEL TIMELINE (CALCULAR-LO)
        // SI HI HA ESPAI, POSAR-LO JUST DARRERE DEL DARRER FRAME DEL CLIP SELECCIONAT 
        // I LLAVORS HE "D'OMPLIR" L'ESPAI BUIT ENTRE LES DUES REPRESENTACIONS (MODIFICANT kf_gap)
        const new_repr_kfs = getNextTimelineGap(prevKeyframes)
        //const kfs_time = [prevKeyframes[1].val + timelineStep.value, prevKeyframes[1].val + timelineStep.value + globals.representations.kf_gap]
        //console.log(kfs_time)
        // *******************
        // store representation
        storeNewRepresentation(new_repr_name, newRepr, prevKeyframes[1].orientation, new_repr_kfs)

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

    const cloneClip = () => {

        if(!currClip.value) {
            toast.add({ 
                severity:'warn', 
                summary: 'No clip selected', 
                detail:'Please select the clip to clone. The new clip will be added at <strong>the end of the timeline</strong>.',
                group: 'bc',
                life: 10000
            });
            return false;
        }

        console.log("Clone current clip")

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

    const cloneRepresentation = (stage, repname, style, props) => {

        //console.log(currentRepresentationName.value)

        // get current component
        var comp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        drawNewRepresentation(comp, style, repname, props)

        //console.log(style, repname, props)

    }

    const setMolecularRepresentation = (stage, repname, mol_repr, props) => {
        // get current component
        var comp = stage.getComponentsByName(currCompName.value).list[0]
        // get current representation(s)
        const re = new RegExp(`.*\\b${repname}\\b.*`, 'gm')
        // remove current representation(s)
        for(const item of stage.getRepresentationsByName(re).list) {
            comp.removeRepresentation(item)
        }
        // create new representation
        drawNewRepresentation(comp, mol_repr, repname, props)
    }

    const setVisibilityRepresentation = (stage, repname, status) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            item.setVisibility( status )
        }
    }

    const setVisibilityGroup = (stage, groupname, status) => {
        const re = new RegExp('(' + groupname + '.\\d+)', 'g')
        for(const item of stage.getRepresentationsByName(re).list) {
            item.setVisibility( status )
        }
    }

    const deleteRepresentation = (stage, repname) => {
        for(const item of stage.getRepresentationsByName(repname).list) {
            item.dispose()
        }
    }

    return { 
        currentRepresentation,
        currentRepresentationName,
        setCurrentRepresentation,
        createNewClip,
        cloneClip,
        setRepresentationsVisibility,
        setLabelsVisibility,
        getRepresentationByName,
        setSelectionRepresentation,
        setOpacityRepresentation,
        setRadiusRepresentation,
        setColorRepresentation,
        cloneRepresentation,
        setMolecularRepresentation,
        setVisibilityRepresentation,
        setVisibilityGroup,
        deleteRepresentation
    }

}