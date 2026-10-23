// The editor's commands on the timeline's items (commands/definitions.js): addClip, addTransition, addFade, setDuration
// and removeItem. Each makes room or takes time out by ripple (timeline/ripple.js: everything after the change moves,
// descriptions included), then adds or removes through the same functions as the editor's buttons
// (useRepresentations.js insertClip, useTransitions.js insertTransition / insertFade, removeClip, removeTransition,
// useCaptions.js removeCaption). Every change is in the command's undo step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import useRepresentations from '@/modules/representations/useRepresentations'
import useTransitions from '@/modules/representations/useTransitions'
import useCaptions from '@/modules/captions/useCaptions'
import { planDescriptionsWarp, toSteps, STEP, MIN_ITEM } from '@/modules/timeline/ripple'
import { seconds } from '@/modules/commands/describeTimeline'
import {
    CommandError, requireProject, checkStructure, prepareEdit, timelineItems, descriptionItems, resolveClip,
    resolveItem, nameItem, clearStaleSelection, refreshMoment
} from '@/modules/commands/context'

const settingsApi = structureSettings()
const storage = structureStorage()
const { pushToHistory } = structureHistory()

// the shortest a clip can be (as a split part, globals.representations.split_min) and a transition or fade made by a
// command (the editor's own need a gap of more than t_gap: 360 ms at least)
const MIN_CLIP = 200
const MIN_TRANSITION = 360

// Makes room (`delta` > 0) or takes time out (`delta` < 0) at `point` (ms): the descriptions the warp leaves too short
// are removed first, with their element on the stage, then every item moves. Returns what it did for the result
// (rippleNote): `moved`, whether anything was after the point, and the descriptions removed, named.
const ripple = (point, delta) => {
    const outcome = { point, delta, moved: false, removed: [] }
    if(!delta) return outcome
    const descriptions = descriptionItems()
    const plan = planDescriptionsWarp(descriptions.map(item => ({ id: item.id, start: item.start, end: item.end })), point, delta)
    if(plan.removed.length) {
        const { removeCaption } = useCaptions()
        plan.removed.forEach(id => removeCaption(id, { skipHistory: true }))
    }
    outcome.moved = storage.shiftTimeline(point, delta, plan.kept) > 0
    const { timeline } = settingsApi
    timeline.object.rescale()
    timeline.object.redraw()
    outcome.removed = descriptions.filter(item => plan.removed.includes(item.id)).map(nameItem)
    return outcome
}

// a clip-row item with its times and number as they are after the change
const describeNew = (kind, id) => {
    const item = timelineItems()[`${kind}s`].find(entry => entry.id === id)
    return { [kind]: id, number: item.number, start: seconds(item.start), end: seconds(item.end) }
}

// what the result says about the ripple: only what happened (appending a clip at the end moves nothing)
const rippleNote = ({ point, delta, moved, removed }) => {
    const note = {}
    if(moved) note.moved = `${delta > 0 ? 'later' : 'earlier'} by ${seconds(Math.abs(delta))} s: everything from ${seconds(delta > 0 ? point : point + delta)} s on`
    if(removed.length) note.removedDescriptions = removed
    return note
}

// A duration asked for (seconds) on the timeline's step: the ms, and a note when that changed it (1.5 s is 1.52 s:
// 0.04 s steps are frames at 25 per second), which the result passes on.
const onSteps = (asked) => {
    const ms = toSteps(asked)
    return { ms, note: Math.abs(ms - asked * 1000) > 0.5 ? { rounded: `${asked} s is ${seconds(ms)} s on the timeline's step of ${seconds(STEP)} s` } : {} }
}

const done = (itemType, action, name) => {
    clearStaleSelection()
    settingsApi.setSaved(false)
    pushToHistory('timeline', { item_type: itemType, action, item_name: name })
}

const attached = (timeline, id) => id ? timeline.items.find(item => item.id === id) || null : null

export const TIMELINE_HANDLERS = {

    addClip: async (input) => {
        requireProject()
        checkStructure(input.structure)
        if(input.after !== undefined && input.before !== undefined) throw new CommandError('Give "after" or "before", not both.')
        await prepareEdit()
        const timeline = timelineItems()
        const before = input.before !== undefined
        const anchor = before ? resolveClip(input.before, timeline)
            : input.after !== undefined ? resolveClip(input.after, timeline)
            : timeline.clips[timeline.clips.length - 1]
        const asked = input.duration !== undefined ? onSteps(input.duration) : { ms: anchor.end - anchor.start, note: {} }
        const duration = asked.ms
        if(duration < MIN_CLIP) throw new CommandError(`A clip lasts at least ${seconds(MIN_CLIP)} s.`)
        // A clip goes between two clips only where no transition joins them (it would split it): next to the anchor's
        // fade, on the other side of it.
        let point
        if(before) {
            const lead = attached(timeline, anchor.entry.trans_in)
            if(lead && lead.kind === 'transition') {
                throw new CommandError(`Clip ${anchor.number} has a transition before it (${nameItem(lead)}): remove it first (removeItem), or add the clip somewhere else.`)
            }
            point = lead ? lead.start : anchor.start
        } else {
            const trail = attached(timeline, anchor.entry.trans_out)
            if(trail && trail.kind === 'transition') {
                throw new CommandError(`Clip ${anchor.number} has a transition after it (${nameItem(trail)}): remove it first (removeItem), or add the clip somewhere else.`)
            }
            point = (trail ? trail.end : anchor.end) + STEP
        }
        const rippled = ripple(point, duration + STEP)
        const { insertClip } = useRepresentations()
        const id = await insertClip(anchor.id, [point, point + duration], { copy: !!input.copy, before, skipHistory: true })
        done('clip', 'add', id)
        return { ...describeNew('clip', id), ...asked.note, ...rippleNote(rippled) }
    },

    addTransition: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const timeline = timelineItems()
        const from = resolveClip(input.from, timeline)
        const to = timeline.clips.find(item => item.number === from.number + 1)
        if(!to) throw new CommandError(`Clip ${from.number} is the last clip: a transition goes from a clip to the next one.`)
        const trail = attached(timeline, from.entry.trans_out)
        if(trail) {
            throw new CommandError(trail.kind === 'transition'
                ? `Clip ${from.number} already has a transition to clip ${to.number} (${nameItem(trail)}).`
                : `Clip ${from.number} has a fade out (${nameItem(trail)}): remove it first (removeItem).`)
        }
        const lead = attached(timeline, to.entry.trans_in)
        if(lead) throw new CommandError(`Clip ${to.number} has a fade in (${nameItem(lead)}): remove it first (removeItem).`)
        const asked = onSteps(input.duration === undefined ? 1 : input.duration)
        const duration = asked.ms
        if(duration < MIN_TRANSITION) throw new CommandError(`A transition lasts at least ${seconds(MIN_TRANSITION)} s.`)
        // the transition goes from one step after the first clip to one step before the second
        const rippled = ripple(to.start, from.end + 2 * STEP + duration - to.start)
        const { insertTransition } = useTransitions()
        const id = await insertTransition(from.id, to.id, { skipHistory: true })
        done('transition', 'add', id)
        return { ...describeNew('transition', id), from: from.number, to: to.number, ...asked.note, ...rippleNote(rippled) }
    },

    addFade: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const timeline = timelineItems()
        const clip = resolveClip(input.clip, timeline)
        const asked = onSteps(input.duration === undefined ? 0.4 : input.duration)
        const length = asked.ms
        if(length < MIN_TRANSITION) throw new CommandError(`A fade lasts at least ${seconds(MIN_TRANSITION)} s.`)
        let point = null
        let delta = 0
        if(input.side === 'in') {
            const lead = attached(timeline, clip.entry.trans_in)
            if(lead) {
                throw new CommandError(lead.kind === 'transition'
                    ? `Clip ${clip.number} has a transition before it (${nameItem(lead)}): a fade in goes before a clip with nothing joined to it.`
                    : `Clip ${clip.number} already has a fade in (${nameItem(lead)}).`)
            }
            // the fade ends one step before the clip and starts one step after what comes before it (or at 0)
            const previous = timeline.items.filter(item => item.end < clip.start).pop()
            const earliest = previous ? previous.end + STEP : 0
            point = clip.start
            delta = Math.max(0, earliest + length + STEP - clip.start)
        } else {
            const trail = attached(timeline, clip.entry.trans_out)
            if(trail) {
                throw new CommandError(trail.kind === 'transition'
                    ? `Clip ${clip.number} has a transition after it (${nameItem(trail)}): a fade out goes after a clip with nothing joined to it.`
                    : `Clip ${clip.number} already has a fade out (${nameItem(trail)}).`)
            }
            const next = timeline.items.find(item => item.start > clip.end)
            if(next) {
                point = next.start
                delta = Math.max(0, clip.end + 2 * STEP + length - next.start)
            }
        }
        const rippled = point === null ? ripple(0, 0) : ripple(point, delta)
        const { insertFade } = useTransitions()
        const id = await insertFade(clip.id, input.side, { length, skipHistory: true })
        done('transition', 'add', id)
        return { ...describeNew('fade', id), clip: clip.number, side: input.side, ...asked.note, ...rippleNote(rippled) }
    },

    setDuration: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const item = resolveItem(input.item)
        const asked = onSteps(input.duration)
        const duration = asked.ms
        const minimum = item.kind === 'clip' || item.kind === 'description' ? MIN_ITEM : MIN_TRANSITION
        if(duration < minimum) throw new CommandError(`A ${item.kind} lasts at least ${seconds(minimum)} s.`)
        let note = {}
        if(item.kind === 'description') {
            // a description only changes its own end: the next description keeps its time
            const next = descriptionItems().find(entry => entry.number === item.number + 1)
            const end = item.start + duration
            if(next && end > next.start - STEP) {
                throw new CommandError(`Description ${item.number} can last at most ${seconds(next.start - STEP - item.start)} s: description ${next.number} starts at ${seconds(next.start)} s.`)
            }
            storage.setKeyframeTimes(new Map([[item.keyframes[1].id, end]]))
            settingsApi.timeline.object.rescale()
            settingsApi.timeline.object.redraw()
        } else {
            // its end, and everything from there on, moves
            note = rippleNote(ripple(item.end, duration - (item.end - item.start)))
        }
        done('duration', 'modify', item.id)
        await refreshMoment()
        const now = resolveItem(item.id)
        return { [item.kind]: item.id, number: now.number, start: seconds(now.start), end: seconds(now.end), ...asked.note, ...note }
    },

    removeItem: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const item = resolveItem(input.item)
        if(item.kind === 'description') {
            const { removeCaption } = useCaptions()
            removeCaption(item.id, { skipHistory: true })
            done('caption', 'remove', item.id)
            await refreshMoment()
            return { removed: [nameItem(item)] }
        }
        const timeline = timelineItems()
        // a clip goes with what joins it (its transitions and fades)
        let gone = [item]
        if(item.kind === 'clip') {
            if(timeline.clips.length < 2) throw new CommandError('The last clip cannot be removed: a movie has at least one clip.')
            gone = [attached(timeline, item.entry.trans_in), item, attached(timeline, item.entry.trans_out)].filter(Boolean)
        }
        const spanStart = Math.min(...gone.map(entry => entry.start))
        const spanEnd = Math.max(...gone.map(entry => entry.end))
        const rest = timeline.items.filter(entry => !gone.includes(entry))
        const previous = rest.filter(entry => entry.end < spanStart).pop()
        const next = rest.find(entry => entry.start > spanEnd)
        const names = gone.map(nameItem)
        const { removeTransition } = useTransitions()
        gone.filter(entry => entry.kind !== 'clip').forEach(entry => removeTransition(entry.id, { skipHistory: true }))
        if(item.kind === 'clip') {
            const { removeClip } = useRepresentations()
            removeClip(item.id, { skipHistory: true })
        }
        // what follows takes its place, one step after what comes before (or at 0)
        const point = next ? next.start : spanEnd + STEP
        const rippled = ripple(point, (previous ? previous.end + STEP : 0) - point)
        done(item.kind === 'clip' ? 'clip' : 'transition', 'remove', item.id)
        await refreshMoment(previous ? previous.end : 0)
        return { removed: names, ...rippleNote(rippled) }
    }

}
