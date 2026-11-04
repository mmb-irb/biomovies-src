// The part of the movie the export makes (the export window's "Part of the movie", ExportRange.vue): from `from` to `to`
// (ms on the timeline's step), the whole movie when both are null or when the window's switch is off (`enabled`, off by
// default; the part is kept while off). Kept while the project is open, cleared when it is closed (Home.vue); never
// saved in the project. Pure apart from the state: the timeline's items are passed in
// ({ id, kind, number, start, end }, commands/context.js timelineItems), so it can be checked on its own (node).
import { reactive } from 'vue'

export const exportRange = reactive({ enabled: false, from: null, to: null })
export const clearExportRange = ({ keepSwitch = false } = {}) => {
    exportRange.from = null
    exportRange.to = null
    if(!keepSwitch) exportRange.enabled = false
}
// the range the export uses: null (the whole movie) while the switch is off
export const rangeToExport = () => exportRange.enabled ? { from: exportRange.from, to: exportRange.to } : null

// the range as it applies to a movie ending at `last` (the movie may have changed since it was chosen): { from, to,
// whole }, at least one step long
export const effectiveRange = (range, last, step) => {
    if(!(last > 0)) return { from: 0, to: Math.max(0, last || 0), whole: true }
    let from = range?.from ?? 0
    let to = range?.to ?? last
    from = Math.min(Math.max(0, from), Math.max(0, last - step))
    to = Math.min(Math.max(from + step, to), last)
    return { from, to, whole: from <= 0 && to >= last }
}

// times (ms) of the output frames from `from` to `to`: every `frameMs` from `from`, plus `to` when the grid misses it
export const timesBetween = (from, to, frameMs) => {
    const times = []
    for(let t = from; t <= to + 1e-6; t += frameMs) times.push(t)
    if(times[times.length - 1] < to) times.push(to)
    return times
}

export const onStep = (ms, step) => Math.round(ms / step) * step

// the edges of the items (their starts and ends) and of the movie, sorted, once each
export const itemEdges = (items, last) => [...new Set([0, last, ...items.flatMap(item => [item.start, item.end])])].sort((a, b) => a - b)

// `time` moved to the nearest edge within `px` pixels (`msPerPx`: ms per pixel of the strip as zoomed), else unchanged
export const snapToEdge = (time, edges, msPerPx, px = 6) => {
    let best = null
    for(const edge of edges) {
        const d = Math.abs(edge - time)
        if(d <= px * msPerPx && (best === null || d < Math.abs(best - time))) best = edge
    }
    return best ?? time
}

// a moment in words: "start of clip 2", "mid clip 2", "end of clip 4", "in transition 1", "fade 2"; the end of an item
// rather than the start of the next when `side` is 'to'
export const momentIn = (time, items, side = 'from') => {
    const at = items.filter(item => time >= item.start && time <= item.end)
    if(!at.length) return null
    const item = side === 'to' ? (at.find(entry => entry.end === time) || at[0]) : (at.find(entry => entry.start === time) || at[at.length - 1])
    const name = `${item.kind} ${item.number}`
    if(time === item.start) return `start of ${name}`
    if(time === item.end) return `end of ${name}`
    return item.kind === 'clip' ? `mid ${name}` : `in ${name}`
}

// What is typed in the From or To field: a clip number ("37", "clip 37", "c37": its start for From, its end for To) or
// seconds ("12.4", "12 s", "12s", "12,4"). { time } or { error }
export const readRangeInput = (text, side, clips, step) => {
    const value = String(text || '').trim().toLowerCase()
    const clip = value.match(/^(?:clip\s*|c\s*)?(\d+)$/)
    if(clip && !/s$/.test(value)) {
        const found = clips.find(item => item.number === Number(clip[1]))
        if(!found) return { error: `There is no clip ${clip[1]} (the movie has ${clips.length} clip${clips.length === 1 ? '' : 's'}).` }
        return { time: side === 'to' ? found.end : found.start }
    }
    const secs = value.replace(',', '.').match(/^(\d+(?:\.\d*)?|\.\d+)\s*(?:s|sec|seconds?)?$/)
    if(secs) return { time: onStep(Number(secs[1]) * 1000, step) }
    return { error: 'Type a clip number (37) or seconds (12.4 or 12 s).' }
}

// what the field shows: "clip 37" when the time is that clip's start (From) or end (To), else seconds
export const rangeFieldText = (time, side, clips) => {
    const clip = clips.find(item => (side === 'to' ? item.end : item.start) === time)
    return clip ? `clip ${clip.number}` : `${(time / 1000).toFixed(2)} s`
}
