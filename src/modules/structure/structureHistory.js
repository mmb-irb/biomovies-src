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

        structure.id = new_id
        history.structure.push(structure)

        const new_stack_item = {
            id: new_id,
            action: action,
            properties: properties,
            timestamp: Date.now()
        }

        history.stack.push(new_stack_item)

        return new_id
    }

    const pushToHistory = (action, properties) => {

        const structure = generateStructure(getStorage(), getTimeline(), getSettings())

        const new_id = addItemToHistory(structure, action, properties)
        console.log(history)

        const idx = history.stack.findIndex(item => item.id === new_id)
        setIndex(idx)
        console.log(getIndex())

        // CHECK IF MORE ITEMS AFTER index AND REMOVE THEM!!!

    }


    return { 
        history,
        getIndex, setIndex, incIndex, decIndex,
        addItemToHistory,
        pushToHistory
    }

}