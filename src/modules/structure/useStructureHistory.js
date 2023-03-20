import globals from '@/globals'
import { reactive, computed } from 'vue'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import commonUtils from '@/modules/utils/common'

const { history, getIndex, setIndex, incIndex, decIndex, addItemToHistory } = structureHistory()
const { timeline, getTimeline, getSettings, setStructureSettings } = structureSettings()
const { getStorage, setStructureStorage, checkTimer } = structureStorage()
const { cloneListOfRepresentations, removeClipRepresentations, cloneListOfMeasurements } = commonRepresentations()
const { hex2rgba } = commonUtils()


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

        

    }

    const undo = async (stage) => {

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

        //and then make changes in representations depending on the action / type

        // taking current action
        switch(itemC.action) {
            case 'timeline': 
                console.log('undo timeline!!')

                // if undoing remove clip / transition, redraw representations
                
                // TODO: LABELS
                if((itemC.properties.item_type === 'clip' || itemC.properties.item_type === 'transition') && itemC.properties.action === 'remove') {
                    const prevClip = str.representations.filter(item => item.id === itemC.properties.item_name)[0]
                    cloneListOfRepresentations(prevClip, stage)
                    // TODO: TRANSITION ASSOCIATED!!!!
                    cloneListOfMeasurements(prevClip, stage, itemC.properties.item_name)
                }

                // if undoing add clip / transition, remove representations
                // TODO: TRANSITION ASSOCIATED!!!! NOT SURE?? ORDER IS ALWAYS UNDO TRANS & UNDO CLIP...
                // TODO: LABELS
                if((itemC.properties.item_type === 'clip' || itemC.properties.item_type === 'transition') && itemC.properties.action === 'add') {
                    removeClipRepresentations(itemC.properties.item_name, stage)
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

                // TODO: LABELS && DISTANCES!!!!! APART!!! 

                // redraw timeline just in case
                timeline.redraw()

                // dirty trick for updating frame actions
                var ct = timeline.getTime()
                timeline.setTime(ct + 1)
                setTimeout(() => timeline.setTime(ct), 1 )

                break;
            case 'stage': 
                console.log('undo stage!!')
                break;
            case 'representations': 
                console.log('undo representations!!')
                break;
            case 'settings': 
                console.log('undo settings!!')
                break;
        }

    }

    const redo = () => {

        /*if(index === history.value.length - 1 || history.value.length === 0) {
            console.log('already at the end of history')
            return false
        }*/

    }


    return { 
        //pushToHistory,
        initHistory,
        undo,
        redo
    }

}