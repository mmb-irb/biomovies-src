// Keeps the stage's window (structure/stageWindow.js) on the timeline's cursor, in the memory saving mode (every item
// otherwise, see updateSavingMode): every time change (useTimeline.js setFrameActions) asks for the items near it, and
// when they are not those on the stage the window moves (commonRepresentations.js moveStageWindow), one move at a time,
// the last one asked for winning. While the item at the
// cursor is still being drawn, stageWindowStatus.waiting names it: the stage shows a note (MolstarViewport.vue), the
// timeline's playback waits (Timeline.vue), the right panel does not edit it yet (Controls.vue), and the export, the
// assistant's previews and commands wait for it (waitForStageWindow).
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import { indexStage } from '@/modules/structure/stageDiff'
import useStage from '@/modules/molstar/useStage'
import { appToast } from '@/modules/common/notify'
import { itemSpans, itemIndexAt, windowIds, sameIds, savingNeeded } from '@/modules/structure/stageWindow'
import { drawnItems, setDrawnItems, stageWindowStatus, isMemorySaving, setMemorySaving, savingDecided, setSavingDecided } from '@/modules/structure/stageWindowState'

const storage = structureStorage()

// Whatever draws the stage from the storage -- a project load, undo/redo (useStructureHistory.js redrawStage) -- and the
// window's moves run one at a time: `fn` runs once those before it are done. Never nested (it would wait for itself).
let lock = Promise.resolve()
export const withStage = (fn) => {
    const run = lock.then(fn)
    lock = run.catch(() => {})
    return run
}

// the window asked for while a move runs, and the move running
let wanted = null
let moving = null
// the items a running move draws
let entering = new Set()

const spans = () => itemSpans(storage.getAllRepresentations() || [], storage.getStoredRepresentationsList() || [])

const cursorTime = () => {
    try {
        return structureSettings().timeline.object?.getTime() ?? 0
    } catch (e) {
        return 0
    }
}

// the atoms of the structure (the biggest structure on the stage: the shared one, and its copies have as many), once
// per stage; 0 before it is loaded
const atomsByStage = new WeakMap()
const atomCount = () => {
    const plugin = useStage().getStage()
    if(!plugin?.state?.data) return 0
    if(atomsByStage.has(plugin)) return atomsByStage.get(plugin)
    let atoms = 0
    plugin.state.data.cells.forEach(cell => {
        const data = cell.obj?.data
        if(cell.obj?.type?.name === 'Structure' && data?.elementCount > atoms) atoms = data.elementCount
    })
    if(atoms) atomsByStage.set(plugin, atoms)
    return atoms
}

// The memory saving mode switched on when the project needs it (stageWindow.js savingNeeded): when it opens, or later,
// when it has grown that big; said once, and on until the project closes. Off, every item is on the stage.
const updateSavingMode = (items) => {
    if(isMemorySaving()) return
    const representations = (storage.getAllRepresentations() || []).reduce((n, entry) => n + (entry.list?.length || 0), 0)
    const atoms = atomCount()
    // looked at once there is something to look at (a new project starts empty)
    const opening = !savingDecided()
    if(items.length && atoms) setSavingDecided()
    if(!savingNeeded({ representations, atoms, items })) return
    setMemorySaving()
    const what = 'only the clips, transitions and fades near the cursor are kept on the stage, and the others are prepared when the cursor gets near them (playing waits for them: "Preparing…" on the stage).'
    appToast.add({
        severity: 'info',
        summary: 'Memory saving mode',
        detail: opening ? `This project is big: ${what}` : `The project has grown big: from now on ${what}`,
        group: 'timeline',
        life: 15000
    })
}

// the ids of the items to have on the stage with the cursor at `time` (now, by default): those near it in the memory
// saving mode, all of them otherwise
export const windowAt = (time = cursorTime()) => {
    const items = spans()
    updateSavingMode(items)
    return isMemorySaving() ? windowIds(items, time) : new Set(items.map(item => item.id))
}

// the note: the item the cursor is in, while its representations are not all drawn
const updateStatus = (time = cursorTime()) => {
    const items = spans()
    const item = items[itemIndexAt(items, time)]
    const inside = item && time >= item.start && time <= item.end
    const waiting = inside && (entering.has(item.id) || !drawnItems().has(item.id))
    stageWindowStatus.waiting = waiting ? item.id : null
    stageWindowStatus.name = waiting ? `${item.kind} ${item.number}` : ''
}

// The moment at the cursor applied again, now that what the window drew is there (visibility, a transition's opacity,
// the trajectory frame): the timeline only acts on a change of time, so it is set 1 ms off and back, at once (as the
// export's setTimelineTime), so that a frame captured right after this sees the moment as it is.
const refreshMoment = () => {
    const object = structureSettings().timeline.object
    if(!object) return
    const t = object.getTime()
    object.setTime(t + 1)
    object.setTime(t)
}

const runMoves = () => withStage(async () => {
    const { moveStageWindow } = commonRepresentations()
    let moved = false
    try {
        while(wanted && !sameIds(wanted, drawnItems())) {
            const ids = wanted
            const drawn = new Set(drawnItems())
            entering = new Set([...ids].filter(id => !drawn.has(id)))
            updateStatus()
            await moveStageWindow(indexStage(storage.getAllRepresentations() || []), drawn, ids, { first: stageWindowStatus.waiting })
            setDrawnItems(ids)
            moved = true
        }
    } catch (e) {
        console.error(`stage window: ${e.message}`)
        // not tried again until the cursor moves
        wanted = null
    } finally {
        entering = new Set()
    }
    updateStatus()
    if(moved) refreshMoment()
})

// one run of moves at a time; one asked for while the last ended (the moment applied again moves the cursor) starts
// another, so that no item at the cursor is left waiting (the playback would wait for it for ever)
const startMoves = () => {
    if(moving) return
    moving = runMoves().finally(() => {
        moving = null
        if(wanted && !sameIds(wanted, drawnItems())) startMoves()
        else wanted = null
    })
}

// the cursor is at `time`: the window follows it
export const followCursor = (time) => {
    const ids = windowAt(time)
    if(!sameIds(ids, wanted || drawnItems())) {
        wanted = ids
        startMoves()
    }
    updateStatus(time)
}

// resolves once the window is where the cursor asked for it (at once when no move runs)
export const waitForStageWindow = async () => {
    while(moving) await moving.catch(() => {})
}
export const stageWindowIdle = () => !moving
