import globals from '@/globals'
import { reactive, computed } from 'vue'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'

const { history, getIndex, setIndex, incIndex, decIndex, addItemToHistory } = structureHistory()
const { timeline, getTimeline, getSettings, setStructureSettings } = structureSettings()
const { getStorage, setStructureStorage, checkTimer } = structureStorage()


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
        addItemToHistory(structure, 'first', 'add')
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

    const undo = async () => {

        const index = getIndex()

        if(index === 0/* || history.value.length === 0*/) {
            console.log('already at the begginning of history')
            return false
        }

        const itemC = getCurrent()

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