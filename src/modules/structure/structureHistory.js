import globals from '@/globals'
import { reactive, ref } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'

const { getTimeline, getSettings, timeline } = structureSettings()
const { getStorage } = structureStorage()
const { generateStructure } = commonUtils()

let index = ref(0)
let history = reactive({
    stack: [],
    structure: []
})

// A batch of changes that makes one undo step (a script of commands, later an assistant's request; roadmap item 9):
// while it is open, pushToHistory only notes that something changed, and closing it pushes one entry with the state
// the batch ended on. Batches nest (only the outermost one pushes).
let batch = null

// The undo step a group of changes keeps open (roadmap item 9: what Claude Code does for one request is one step):
// { name, id } of the last entry, which the next change of the same group joins instead of pushing its own. Anything
// else closes it: another change (the user's), an undo or redo, a new request (closeHistoryGroup), a new project.
let openGroup = null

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

    // `cursor`: where the timeline's cursor was when the change was made, `from`: where it was before it (pushToHistory);
    // null for none
    const addItemToHistory = (structure, action, properties, { cursor = null, from = cursor } = {}) => {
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
            cursor,
            from,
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

    // where the timeline's cursor is now (none before the editor's timeline exists)
    const cursorNow = () => timeline.object?.getTime?.() ?? null

    // `from`: where the cursor was before the change, given by the changes that move it (a new clip takes it to the
    // clip, a split to the second part...); the others leave it where it is. `group`: the change belongs to a group
    // that makes one undo step (openGroup)
    const pushToHistory = (action, properties, { from = null, group = null } = {}) => {

        if(batch) {
            batch.changed = true
            return
        }

        //console.log(getIndex(), history.stack.length)

        if(getIndex() < history.stack.length - 1) cleanStack()

        //console.log(getTimeline().rows[0].keyframes)

        const structure = generateStructure(getStorage(), getTimeline(), getSettings())

        // the group's open step, still the last one and the current one: it now ends on this state (where it started,
        // its `from`, stays)
        const last = history.stack[history.stack.length - 1]
        if(group && openGroup?.name === group && last?.id === openGroup.id && getIndex() === history.stack.length - 1) {
            history.structure[history.structure.length - 1].obj = JSON.stringify(structure)
            last.cursor = cursorNow()
            last.timestamp = Date.now()
            return
        }

        // where the cursor is, and where it was before the change: undo / redo take the cursor to the change before
        // undoing or redoing it, then where it was before it (undo) or after it (redo) (useStructureHistory.js); none for
        // the scene-wide changes ('settings': background, ambient occlusion, projection), seen at any time
        const cursor = action === 'settings' ? null : cursorNow()
        const new_id = addItemToHistory(structure, action, properties, { cursor, from: cursor === null ? null : (from ?? cursor) })
        //console.log(history)

        const idx = history.stack.findIndex(item => item.id === new_id)
        setIndex(idx)
        openGroup = group ? { name: group, id: new_id } : null
        //console.log(getIndex())

        // CHECK IF MORE ITEMS AFTER index AND REMOVE THEM!!!

    }

    const resetStructureHistory = () => {

        index.value = 0
        history.stack = []
        history.structure = []
        batch = null
        openGroup = null

    }

    // `from`: the cursor when the batch began, before its changes (the entry's `from`)
    const beginHistoryBatch = () => {
        if(!batch) batch = { depth: 0, changed: false, from: cursorNow() }
        batch.depth++
    }

    // `action` / `properties`: the entry pushed when anything changed in the batch (`group`: see pushToHistory);
    // returns whether one was
    const endHistoryBatch = (action, properties, { group = null } = {}) => {
        if(!batch) return false
        batch.depth--
        if(batch.depth > 0) return false
        const { changed, from } = batch
        batch = null
        if(changed) pushToHistory(action, properties, { from, group })
        return changed
    }

    const isHistoryBatchOpen = () => !!batch

    // the next change, of any group, makes a new undo step
    const closeHistoryGroup = () => {
        openGroup = null
    }

    // the open batch starts again from the state now: a project just created in it (the createProject command), whose
    // first state is the history's first entry (useStructureHistory.js initHistory), so that what the batch pushes is
    // only what comes after, from where the cursor is in it
    const restartHistoryBatch = () => {
        if(!batch) return
        batch.changed = false
        batch.from = cursorNow()
    }


    return { 
        history,
        getIndex, setIndex, incIndex, decIndex,
        addItemToHistory,
        pushToHistory,
        resetStructureHistory,
        beginHistoryBatch, endHistoryBatch, isHistoryBatchOpen, restartHistoryBatch, closeHistoryGroup
    }

}