/*import globals from '@/globals'
import { computed } from 'vue'*/
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import useModals from '@/modules/common/useModals'
import useMeasurements from '@/modules/structure/useMeasurements'
/*import commonUtils from '@/modules/utils/common'
import useLabels from '@/modules/structure/useLabels'
import useMeasurements from '@/modules/structure/useMeasurements'*/

const { history, getIndex, setIndex, incIndex, decIndex, addItemToHistory } = structureHistory()
const { timeline, /*getTimeline, getSettings,*/ setStructureSettings, setSaved } = structureSettings()
const { /*getStorage,*/ setStructureStorage, /*checkTimer,*/ getAllRepresentations } = structureStorage()
const { 
    cloneListOfRepresentations, 
    cloneAllMeasurements,
    cloneAllLabels,
    cloneAllTransLabels,
    /*removeClipRepresentations, 
    cloneListOfMeasurements,
    generateLabelsFromClip,
    removeLabelsFromClip,*/
    deleteRepresentation,
    deleteAllLabels
} = commonRepresentations()
const { closeModal } = useModals()
const { setMeasurements } = useMeasurements()
/*const { hex2rgba } = commonUtils()
const { createLabel, addLabel, createLabelInTransition, getLabelById } = useLabels()*/

export default function useStructureHistory() {

    //const stage = getStage()

    /*const addItemToHistory = (structure, action, type) => {
        const new_id = Math.random().toString(36).slice(-6)

        structure.id = new_id
        history.structure.push(structure)

        const new_stack_item = {
            id: new_id,
            action: action,
            type: type,
            timestamp: Date.now()
        }

        history.stack.push(new_stack_item)

        return new_id
    }*/

    // TODO: REMOVE NEXT ITEMS WHEN PUSHING AFTER SOME UNDO(S)
    // TODO: SET A LIMIT AND START REMOVING ITEMS WHEN REACHED

    // TRY TO PUT IN structureHistory IN ORDER TO CALL useTimeline FROM HERE????
    /*const pushToHistory = (action, type) => {

        const structure = generateStructure(getStorage(), getTimeline(), getSettings())

        const new_id = addItemToHistory(structure, action, type)
        console.log(history)

        const index = history.stack.findIndex(item => item.id === new_id)
        setIndex(index)
        console.log(getIndex())

    }*/

    const initHistory = (structure) => {
        addItemToHistory(structure, 'first', {})
        console.log(history)
    }

    const getCurrent = () => {

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const getPrevious = () => {

        decIndex()

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const getNext = () => {

        incIndex()

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    /*const undo_discarded = async (stage) => {

        const index = getIndex()

        const itemC = getCurrent()

        if(index === 0 && itemC.action === 'first') {
            console.log('already at the begginning of history')
            return false
        }

        const itemP = getPrevious()

        //get structure from itemH.id
        const str = history.structure.filter(item => item.id === itemP.id)[0]

        // update whole structure
        setStructureSettings(str.settings, str.timeline, str.timelineGroups)
        setStructureStorage(
          str.representations, 
          str.storedRepresentations, 
          str.representationNames, 
          str.transitionNames, 
          str.mappedKeyframes, 
          str.mappedFrames, 
          str.captions,
          str.storedCaptions,
          str.captionNames,
          str.mappedKeyframesC,
          str.mappedFramesC,
          str.timelineGroups)

        //console.log(str)

        //and then make changes in representations depending on the action / type

        // taking current action
        switch(itemC.action) {
            case 'timeline': 
                console.log('undo timeline!!')

                // if undoing remove clip / transition, redraw representations
                if((itemC.properties.item_type === 'clip' || itemC.properties.item_type === 'transition') && itemC.properties.action === 'remove') {
                    const prevClip = str.representations.filter(item => item.id === itemC.properties.item_name)[0]
                    cloneListOfRepresentations(prevClip, stage)
                    cloneListOfMeasurements(prevClip, stage, itemC.properties.item_name, 'clip', 'c')
                    generateLabelsFromClip(prevClip.labels, stage)

                    // if transitions associated
                    if(prevClip.trans_in) {
                        const tin_list = {
                            list: str.representations.filter(item => item.id === prevClip.trans_in)[0].list.filter(item => item.copy_of.includes(itemC.properties.item_name)),
                            others: str.representations.filter(item => item.id === prevClip.trans_in)[0].others.filter(item => item.copy_of.includes(itemC.properties.item_name)),
                            labels: str.representations.filter(item => item.id === prevClip.trans_in)[0].labels.filter(item => item.copy_of.includes(itemC.properties.item_name))
                        }
                        cloneListOfRepresentations(tin_list, stage)
                        cloneListOfMeasurements(tin_list, stage, prevClip.trans_in, null, 't')
                        generateLabelsFromClip(tin_list.labels, stage)
                    }
                    if(prevClip.trans_out) {
                        const tout_list = {
                            list: str.representations.filter(item => item.id === prevClip.trans_out)[0].list.filter(item => item.copy_of.includes(itemC.properties.item_name)),
                            others: str.representations.filter(item => item.id === prevClip.trans_out)[0].others.filter(item => item.copy_of.includes(itemC.properties.item_name)),
                            labels: str.representations.filter(item => item.id === prevClip.trans_out)[0].labels.filter(item => item.copy_of.includes(itemC.properties.item_name))
                        }
                        cloneListOfRepresentations(tout_list, stage)
                        cloneListOfMeasurements(tout_list, stage, prevClip.trans_out, null, 't')
                        generateLabelsFromClip(tout_list.labels, stage)
                    }
                    
                }

                // if undoing add clip / transition, remove representations
                // TODO: TRANSITION ASSOCIATED?? ORDER IS ALWAYS UNDO TRANS & UNDO CLIP... TO TEST 
                if((itemC.properties.item_type === 'clip' || itemC.properties.item_type === 'transition') && itemC.properties.action === 'add') {
                    removeClipRepresentations(itemC.properties.item_name, stage)
                    removeLabelsFromClip(itemC.properties.item_name, stage)
                }

                // undoing remove caption, redraw html element
                if(itemC.properties.item_type === 'caption' && itemC.properties.action === 'remove') {
                    const prevCaption = str.captions.filter(item => item.id === itemC.properties.item_name)[0]

                    // create html element 
                    const caption = document.createElement("div")
                    caption.setAttribute('id', itemC.properties.item_name)
                    caption.classList.add('caption', `caption-${prevCaption.props.position}`);
                    caption.innerText = prevCaption.props.text
                    caption.style.color = prevCaption.props.color
                    caption.style.backgroundColor = hex2rgba(prevCaption.props.background, 0.6)
                    caption.style.fontSize = `${prevCaption.props.size}px`
                    caption.style.fontFamily = prevCaption.props.font
                    caption.style.padding = '15px'

                    // append html element to stage
                    document.querySelector("#stage").appendChild(caption)
                }

                // undoing add caption, remove html element
                if(itemC.properties.item_type === 'caption' && itemC.properties.action === 'add') {
                    const node =  document.querySelector(`#${itemC.properties.item_name}`)
                    node.parentNode.removeChild(node)
                }

                console.log(stage.compList[0].reprList)
                console.log(stage.compList[0].annotationList)

                // redraw timeline just in case
                timeline.redraw()

                // dirty trick for updating frame actions
                var ct = timeline.getTime()
                timeline.setTime(ct + 1)
                setTimeout(() => timeline.setTime(ct), 1 )

                break;
            case 'stage': 
                console.log('undo stage!!')

                // if undoing add distance / angle, remove representations
                if((itemC.properties.item_type === 'dist' || itemC.properties.item_type === 'angle') && itemC.properties.action === 'add') {
                    deleteRepresentation(stage, itemC.properties.item_name)

                    const prevClip = str.representations.filter(item => item.id === itemC.properties.clip)[0]

                    if(prevClip.trans_in) {
                        ///NO!!!!!!! HE DE PASSAR EL NOM COMPLET; COLLONS!!!
                        const reti = new RegExp(`${prevClip.trans_in}\\.${itemC.properties.item_type}\\..*`, 'gm')
                        deleteRepresentation(stage, reti)
                    }

                }


                // labels (add / remove)

                // orientations (free, align by kf & trans + rot)

                console.log(stage.compList[0].reprList)
                console.log(stage.compList[0].annotationList)

                break;
            case 'representations': 
                console.log('undo representations!!')
                break;
            case 'settings': 
                console.log('undo settings!!')
                break;
        }

    }*/

    const redrawStage = async (stage) => {

        const project_representations = getAllRepresentations()

        const repr_msrs = []
        const trans_msrs = []
        const repr_labels = []
        const trans_labels = []

        // for each clip / transition
        // DRAW REPRESENTATIONS & GET MEASUREMENTS / LABELS
        project_representations.forEach(clp => {

            // clone all representations for this clip
            cloneListOfRepresentations(clp, stage)

            // separate representation measurements from transition measurements
            repr_msrs.push(...clp.others.filter(item => item.id.includes('repr')))
            trans_msrs.push(...clp.others.filter(item => item.id.includes('trans')))

            // separate representation labels from transition labels
            repr_labels.push(...clp.labels.filter(item => item.id.includes('repr')))
            trans_labels.push(...clp.labels.filter(item => item.id.includes('trans')))

        })

        //console.log(repr_msrs, trans_msrs)

        // DRAW MEASUREMENTS
        // first create representation measurements
        cloneAllMeasurements(repr_msrs, stage, 'clip')

        // then create transition measurements
        cloneAllMeasurements(trans_msrs, stage, 'trans')

        // DRAW LABELS
        // first create representation labels
        cloneAllLabels(repr_labels, stage)

        // then create transition labels (we need info from representation labels)
        cloneAllTransLabels(trans_labels, stage)

        // autoView
        stage.autoView()

    }

    const loadAndDraw = (str, stage) => {

        closeModal('labels')

        // update whole structure
        setStructureSettings(str.settings, str.timeline, str.timelineGroups)
        setStructureStorage(
          str.representations, 
          str.storedRepresentations, 
          str.representationNames, 
          str.transitionNames, 
          str.mappedKeyframes, 
          str.mappedFrames, 
          str.captions,
          str.storedCaptions,
          str.captionNames,
          str.mappedKeyframesC,
          str.mappedFramesC,
          str.timelineGroups)

        //console.log(str)

        // delete all representations
        const reti = new RegExp(`.*`, 'gm')
        deleteRepresentation(stage, reti)

        // clean measurements
        setMeasurements({
            distances: [],
            angles: []
        })

        // delete all labels
        deleteAllLabels(stage)

        // redraw everything
        redrawStage(stage)

        //console.log(stage.compList[0].reprList)
        //console.log(stage.compList[0].annotationList)

        // settings
        document.querySelector("#viewport").style.backgroundColor = '#' + str.settings.bgColor
        stage.setParameters({ cameraType: str.settings.cameraType })

        // redraw timeline just in case
        timeline.redraw()

        // dirty trick for updating frame actions
        var ct = timeline.getTime()
        timeline.setTime(ct + 1)
        setTimeout(() => timeline.setTime(ct), 1 )

    }

    const undo = async (stage) => {

        const index = getIndex()

        const itemC = getCurrent()

        if(index === 0 && itemC.action === 'first') {
            console.log('already at the begginning of history')
            return false
        }

        const itemP = getPrevious()

        //console.log(itemP)

        // get prev structure 
        //const str = history.structure.filter(item => item.id === itemP.id)[0]

        const str = JSON.parse(history.structure.filter(item => item.id === itemP.id)[0].obj)

        //console.log(str)

        loadAndDraw(str, stage)

        setSaved(false)

    }

    const redo = async (stage) => {

        const index = getIndex()

        if(index === history.stack.length - 1 ) {
            console.log('already at the end of history')
            return false
        }

        const itemN = getNext()

        // get next structure 
        //const str = history.structure.filter(item => item.id === itemN.id)[0]

        const str = JSON.parse(history.structure.filter(item => item.id === itemN.id)[0].obj)

        loadAndDraw(str, stage)

        setSaved(false)

    }


    return { 
        //pushToHistory,
        initHistory,
        undo,
        redo
    }

}