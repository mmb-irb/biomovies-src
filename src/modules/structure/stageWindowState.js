// The state of the stage's window (structure/stageWindow.js): which items have their representations on the stage, and
// which representations are being drawn. Shared by the drawing (representations/commonRepresentations.js) and the
// window's moves (structure/stageWindowSync.js) without importing one from the other.
import { reactive } from 'vue'

// ids of the clips / transitions / fades whose representations are on the stage (or being drawn by an edit)
let drawn = new Set()
// names of the representations being drawn (commonRepresentations.js cloneRepresentation), not live yet
const creating = new Set()

export const drawnItems = () => drawn
export const setDrawnItems = (ids) => { drawn = new Set(ids) }
export const noteItemDrawn = (id) => { if(id) drawn.add(id) }

export const noteCreating = (name, on) => { if(on) creating.add(name); else creating.delete(name) }
export const isCreating = (name) => creating.has(name)

// `waiting`: the id of the item at the cursor while its representations are still being drawn (the stage shows a
// note, the timeline's playback waits for it, the right panel does not edit it yet); `name`: how it is called there
export const stageWindowStatus = reactive({ waiting: null, name: '' })

// the memory saving mode (stageWindow.js savingNeeded): on once the project needs it, until it closes; `decided`: the
// project was looked at once (when it opened), a later switch is said as such
let saving = false
let decided = false
export const isMemorySaving = () => saving
export const setMemorySaving = () => { saving = true }
export const savingDecided = () => decided
export const setSavingDecided = () => { decided = true }

// a new stage (a project opened or created): nothing of the one before is on it
export const forgetStageWindow = () => {
    saving = false
    decided = false
    drawn = new Set()
    creating.clear()
    stageWindowStatus.waiting = null
    stageWindowStatus.name = ''
}
