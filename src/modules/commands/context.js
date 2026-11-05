// What the editor's commands share (commands/commands.js): the error they give, the checks of the open project, and
// the references their inputs use (commands/definitions.js): clips, transitions, fades and descriptions by number (in
// time order, as describeTimeline numbers them) or id, and times in seconds on the timeline's step.
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import { stopTimelinePlayback } from '@/modules/timeline/useTimeline'
import { isExploring, leaveExploration } from '@/modules/timeline/exploration'
import { STEP, toSteps } from '@/modules/timeline/ripple'
import { revealCursor } from '@/modules/timeline/timelineZoom'
import { waitForStageWindow } from '@/modules/structure/stageWindowSync'
import { seconds } from '@/modules/commands/describeTimeline'
import { CommandError } from '@/modules/commands/errors'

export { CommandError }

const { flags } = useFlags()
const settingsApi = structureSettings()
const storage = structureStorage()

// The editor's Mol* modules, loaded when a command first needs them, as the other modules do (e.g.
// representations/useRepresentations.js): imported statically from here (loaded with the app, main.js) they would change
// the order the modules are evaluated in at the start.
let molstarPromise = null
export const getMolstar = () => {
    if(!molstarPromise) {
        molstarPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useComponents')
        ]).then(([stageMod, componentsMod]) => ({
            getStage: stageMod.default().getStage,
            getCurrentStructureRef: componentsMod.getCurrentStructureRef,
            getCurrentTrajectory: componentsMod.getCurrentTrajectory
        }))
    }
    return molstarPromise
}

// the editor with a project in it (MolstarViewport.vue and Timeline.vue loaded)
export const requireProject = () => {
    if(!flags.stageLoaded || !flags.timelineLoaded) {
        throw new CommandError('No project is open: create one first (createProject), or open one.')
    }
}

// `structure` (definitions.js): the structure of the open project, by its name. A project has one for now (several
// with roadmap item 8): any other name is an error that names the one there is.
export const checkStructure = (structure) => {
    if(structure === undefined) return
    const name = settingsApi.getProperty('currentFile')
    if(structure !== name) throw new CommandError(`There is no structure "${structure}" in this project: its structure is "${name}".`)
}

// Before a command changes the project: the timeline stops playing and exploration mode is left, as the editor's own
// changes of the whole project do (undo, the export window).
export const prepareEdit = async () => {
    stopTimelinePlayback()
    if(isExploring()) await leaveExploration({ restoreCamera: false })
}

// The clips' row as it is now, in time order: every clip, transition and fade with its times (ms) and its number among
// those of its kind; `entry` is the stored one (representations), `side` a fade's ('in': before its clip).
export const timelineItems = () => {
    const keyframes = new Map(storage.getStoredRepresentationsList().map(item => [item.id, item.keyframes]))
    const items = storage.getAllRepresentations()
        .map(entry => {
            const kfs = keyframes.get(entry.id)
            if(!kfs || kfs.length !== 2) return null
            const kind = entry.type === 'clip' ? 'clip' : (entry.init && entry.end ? 'transition' : 'fade')
            const item = { id: entry.id, kind, entry, start: kfs[0].val, end: kfs[1].val }
            if(kind === 'fade') item.side = entry.end ? 'in' : 'out'
            return item
        })
        .filter(Boolean)
        .sort((a, b) => a.start - b.start)
    const ofKind = (kind) => items.filter(item => item.kind === kind).map((item, i) => Object.assign(item, { number: i + 1 }))
    return { items, clips: ofKind('clip'), transitions: ofKind('transition'), fades: ofKind('fade') }
}

// the descriptions as they are now, in time order, numbered
export const descriptionItems = () => {
    const keyframes = new Map(storage.getStoredCaptionsList().map(item => [item.id, item.keyframes]))
    return storage.getAllCaptions()
        .map(caption => {
            const kfs = keyframes.get(caption.id)
            return kfs && kfs.length === 2 ? { id: caption.id, kind: 'description', start: kfs[0].val, end: kfs[1].val, keyframes: kfs, props: caption.props } : null
        })
        .filter(Boolean)
        .sort((a, b) => a.start - b.start)
        .map((item, i) => Object.assign(item, { number: i + 1 }))
}

// A duration or a time asked for (seconds) on the timeline's step: the ms, and a note when that changed it (1.5 s is 1.52 s:
// 0.04 s steps are frames at 25 per second), which the result passes on.
export const onSteps = (asked, what = '') => {
    const ms = toSteps(asked)
    return { ms, note: Math.abs(ms - asked * 1000) > 0.5 ? { rounded: `${what ? `${what}: ` : ''}${asked} s is ${seconds(ms)} s on the timeline's step of ${seconds(STEP)} s` } : {} }
}

// an item as the messages and results name it: "clip 2 (id_5, 3.04-5.4 s)"
export const nameItem = (item) => `${item.kind} ${item.number} (${item.id}, ${seconds(item.start)}-${seconds(item.end)} s)`
const listOf = (items) => items.length ? items.map(nameItem).join(', ') : 'none'

const NAMED = /^\s*(clip|transition|fade|description)\s+(\d+)\s*$/i

// a clip: its number, its id, or "clip 2"
export const resolveClip = (ref, timeline = timelineItems()) => {
    let clip = null
    if(typeof ref === 'number') clip = timeline.clips.find(item => item.number === ref)
    else {
        const named = String(ref).match(NAMED)
        if(named && named[1].toLowerCase() === 'clip') clip = timeline.clips.find(item => item.number === Number(named[2]))
        else clip = timeline.clips.find(item => item.id === ref)
    }
    if(!clip) {
        const other = timeline.items.find(item => item.id === ref)
        if(other) throw new CommandError(`${JSON.stringify(ref)} is a ${other.kind}, not a clip. The clips: ${listOf(timeline.clips)}.`)
        throw new CommandError(`There is no clip ${JSON.stringify(ref)}. The clips: ${listOf(timeline.clips)}.`)
    }
    return clip
}

// any item of the timeline: an id, "clip 2", "transition 1", "fade 1", "description 3", or a bare number (a clip)
export const resolveItem = (ref) => {
    const timeline = timelineItems()
    if(typeof ref === 'number') return resolveClip(ref, timeline)
    const descriptions = descriptionItems()
    const named = String(ref).match(NAMED)
    if(named) {
        const kind = named[1].toLowerCase()
        const list = kind === 'description' ? descriptions : timeline[`${kind}s`]
        const item = list.find(entry => entry.number === Number(named[2]))
        if(!item) throw new CommandError(`There is no ${kind} ${named[2]}. The ${kind}s: ${listOf(list)}.`)
        return item
    }
    const item = timeline.items.find(entry => entry.id === ref) || descriptions.find(entry => entry.id === ref)
    if(!item) throw new CommandError(`There is no item ${JSON.stringify(ref)} on the timeline (describeTimeline lists them).`)
    return item
}

// a description: its number in time order, its id, or "description 3"
export const resolveDescription = (ref) => {
    const descriptions = descriptionItems()
    let item = null
    if(typeof ref === 'number') item = descriptions.find(entry => entry.number === ref)
    else {
        const named = String(ref).match(NAMED)
        if(named && named[1].toLowerCase() !== 'description') throw new CommandError(`${JSON.stringify(ref)} is not a description. The descriptions: ${listOf(descriptions)}.`)
        item = named ? descriptions.find(entry => entry.number === Number(named[2])) : descriptions.find(entry => entry.id === ref)
    }
    if(!item) throw new CommandError(`There is no description ${JSON.stringify(ref)}. The descriptions: ${listOf(descriptions)}.`)
    return item
}

// The selection left by the editor's clicks refers to keyframes and pairs that a command may have moved or removed: the
// timeline's own selection state is cleared (what a command selects itself, the new item's keyframe, stays).
export const clearStaleSelection = () => {
    settingsApi.setProperty('kfPair', null)
    settingsApi.setProperty('multipleKFs', [])
    settingsApi.setProperty('multipleKFsPush', [])
    settingsApi.setProperty('multipleKFsPushC', [])
    settingsApi.setProperty('removeClip', { status: false, name: null })
    settingsApi.setCurrentClip(null)
}

// the end of the timeline (ms): its last keyframe on either row
export const timelineEnd = () => {
    const ends = [...timelineItems().items, ...descriptionItems()].map(item => item.end)
    return ends.length ? Math.max(...ends) : 0
}

// The stage shows the moment at the cursor again, after what was there moved or went (as an undo ends): the time is set
// one ms off and back, since the timeline only acts on a change of time. The cursor stays on the timeline, and the view
// scrolls to it when it is off the screen (timelineZoom.js revealCursor), as after the other moves below.
export const refreshMoment = async (time = null) => {
    const { timeline } = settingsApi
    const end = timelineEnd()
    const now = time === null ? timeline.object.getTime() : time
    const t = Math.max(0, Math.min(Math.round(now / STEP) * STEP, end))
    timeline.object.setTime(t + 1)
    await new Promise(resolve => setTimeout(resolve, 1))
    timeline.object.setTime(t)
    revealCursor(timeline.object)
    await waitForStageWindow()
}

// The stage shows `clip` (an item of timelineItems): the cursor goes to its first keyframe, unless it is in the clip
// already, as a click on the ruler there would (the selection cleared, the panel following). A command that changes a
// clip's representations then acts as the panel does, on the clip on the stage (a new representation is drawn visible),
// and the user sees the change.
export const showClip = async (clip) => {
    const { timeline } = settingsApi
    const now = timeline.object.getTime()
    if(now < clip.start || now > clip.end) {
        timeline.object.setTime(clip.start)
        await new Promise(resolve => setTimeout(resolve, 1))
    }
    revealCursor(timeline.object)
    // its representations drawn (only the items near the cursor are on the stage: structure/stageWindow.js), so that
    // the command changes them, not only the project
    await waitForStageWindow()
}

// The stage shows a keyframe of `clip` ('start' or 'end') as it is stored now, its camera changed by a command: the
// cursor goes to it, or, when it is there already, steps into the clip and back (the timeline only acts on a change of
// time; stepping out of the clip would empty the stage for a moment).
export const showKeyframe = async (clip, keyframe) => {
    const { timeline } = settingsApi
    const t = keyframe === 'end' ? clip.end : clip.start
    if(timeline.object.getTime() === t) {
        timeline.object.setTime(keyframe === 'end' ? t - 1 : t + 1)
        await new Promise(resolve => setTimeout(resolve, 1))
    }
    timeline.object.setTime(t)
    await new Promise(resolve => setTimeout(resolve, 1))
    revealCursor(timeline.object)
    await waitForStageWindow()
}
