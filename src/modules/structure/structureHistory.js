import globals from '@/globals'
import { reactive, ref } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'

const { getTimeline, getSettings } = structureSettings()
const { getStorage } = structureStorage()
const { generateStructure } = commonUtils()

let index = ref(0)
let history = reactive({
    stack: [],
    structure: []
})

export default function structureHistory() {

    const getIndex = () => {
        return index.value
    }

    const setIndex = (i) => {
        index.value = i
    }

    const incIndex = () => {
        index.value ++
    }

    const decIndex = () => {
        index.value --
    }

    const addItemToHistory = (structure, action, properties) => {
        const new_id = Math.random().toString(36).slice(-6)

        /*structure.id = new_id
        history.structure.push(structure)*/

        history.structure.push({
            id: new_id,
            obj: JSON.stringify(structure)
        })

        const new_stack_item = {
            id: new_id,
            action: action,
            properties: properties,
            timestamp: Date.now()
        }

        history.stack.push(new_stack_item)

        return new_id
    }

    const cleanStack = () => {

        /*const new_stack = []
        const new_structure = []

        // SOMETHING WRONG HAPPENS WITH THE TiMELINE!!!

        // TRY TO SAVE THE ITEMS OF history.structure AS STRINGS AND JSON.parse ON UNDO!!!!

        for ( var i = 0; i <= getIndex(); i++ ) {
            new_stack.push(JSON.parse(JSON.stringify(history.stack[i])))
            new_structure.push(JSON.parse(JSON.stringify(history.structure[i])))
        }

        history.stack = []
        history.stack = JSON.parse(JSON.stringify(new_stack))

        history.structure = []
        history.structure = JSON.parse(JSON.stringify(new_structure))*/

        history.stack.length = getIndex() + 1
        history.structure.length = getIndex() + 1

    }

    const pushToHistory = (action, properties) => {

        //console.log(getIndex(), history.stack.length)

        if(getIndex() < history.stack.length - 1) cleanStack()

        //console.log(getTimeline().rows[0].keyframes)

        const structure = generateStructure(getStorage(), getTimeline(), getSettings())

        const new_id = addItemToHistory(structure, action, properties)
        //console.log(history)

        const idx = history.stack.findIndex(item => item.id === new_id)
        setIndex(idx)
        //console.log(getIndex())

        // CHECK IF MORE ITEMS AFTER index AND REMOVE THEM!!!

    }

    const resetStructureHistory = () => {

        index.value = 0
        history.stack = []
        history.structure = []

    }


    return { 
        history,
        getIndex, setIndex, incIndex, decIndex,
        addItemToHistory,
        pushToHistory,
        resetStructureHistory
    }

}