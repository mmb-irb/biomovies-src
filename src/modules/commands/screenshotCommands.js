// The editor's commands that take pictures of the movie (commands/definitions.js), as the video shows it (videos/
// useExport.js renderStill: the descriptions, the logo), for the assistant to check the framing and the look (roadmap
// item 9, part 2): screenshot, one moment (the cursor goes there and stays), and previewMovie, the key moments of the
// whole movie in one picture (the cursor is put back). With a focus (what a clip is about), each picture comes with how
// that selection sits in it, measured with the picture's own camera and its descriptions' boxes (commands/framing.js),
// and the issues in words. The result carries the picture (PNG, base64); the runner (commands/runner.js) saves it next
// to a script, or shows it in the console.
import { CommandError, requireProject, prepareEdit, onSteps, timelineItems, descriptionItems, nameItem, timelineEnd, resolveClip, getMolstar, refreshMoment } from '@/modules/commands/context'
import { seconds } from '@/modules/commands/describeTimeline'
import { askedSelection } from '@/modules/commands/representationInput'
import { measureFocus } from '@/modules/commands/framing'
import { selectionPositions } from '@/modules/molstar/selectionSphere'
import { STEP } from '@/modules/timeline/ripple'
import structureSettings from '@/modules/structure/structureSettings'

// loaded when first used, as the editor's Mol* modules (commands/context.js getMolstar): the export module imports them
let exportModule = null
const getExport = () => exportModule || (exportModule = import('@/modules/videos/useExport'))

// previewMovie: at most this many moments, each a picture this wide (16:9), under a line naming it
const MAX_MOMENTS = 12
const TILE_W = 320
const TILE_H = 180
const LABEL_H = 18
const GAP = 4

const render = async (ms, width) => {
    const { renderStill } = await getExport()
    try {
        return await renderStill(ms, { width })
    } catch (e) {
        throw new CommandError(e.message)
    }
}

// the clip, transition or fade at `ms` (one step apart, they never share one) and the descriptions over it
const momentAt = (ms, timeline = timelineItems(), descriptions = descriptionItems()) => ({
    item: timeline.items.find(item => ms >= item.start && ms <= item.end) || null,
    descriptions: descriptions.filter(item => ms >= item.start && ms <= item.end)
})

// a description as an issue names it: description 2 ("The inhibitor N3 in...")
const describeBox = (item) => {
    const text = item.props?.text || ''
    return `description ${item.number} ("${text.length > 30 ? `${text.slice(0, 30)}...` : text}")`
}

// how `selection` sits in a picture just rendered (renderStill's `project` and `captions`)
const measure = async (selection, still, descriptions) => {
    const m = await getMolstar()
    const positions = await selectionPositions(m.getStage(), m.getCurrentStructureRef(), askedSelection(selection))
    const byId = new Map(descriptions.map(item => [item.id, item]))
    const boxes = still.captions
        .filter(box => byId.has(box.id))
        .map(box => ({ ...box, name: describeBox(byId.get(box.id)) }))
    return measureFocus({ points: positions.map(still.project), W: still.canvas.width, H: still.canvas.height, boxes, selection })
}

// the moments previewMovie shows by default, the most that fit: each clip's start, middle and end, else its start and
// end, else its middle, with the middle of each transition (fades show little: an empty stage half of it); else 12 clip
// middles spread over the movie. [{ ms, item, at }]
const defaultMoments = (timeline) => {
    const middle = (item) => Math.round((item.start + item.end) / 2 / STEP) * STEP
    const transitions = timeline.transitions.map(item => ({ ms: middle(item), item, at: 'middle' }))
    const levels = [
        ['start', 'middle', 'end'],
        ['start', 'end'],
        ['middle']
    ]
    for(const level of levels) {
        const clips = timeline.clips.flatMap(item => level.map(at => ({ ms: at === 'start' ? item.start : at === 'end' ? item.end : middle(item), item, at })))
        const moments = [...clips, ...transitions].sort((a, b) => a.ms - b.ms)
        if(moments.length <= MAX_MOMENTS) return moments
    }
    const clips = timeline.clips.map(item => ({ ms: middle(item), item, at: 'middle' }))
    return Array.from({ length: MAX_MOMENTS }, (_, i) => clips[Math.round(i * (clips.length - 1) / (MAX_MOMENTS - 1))])
}

export const SCREENSHOT_HANDLERS = {

    screenshot: async (input) => {
        requireProject()
        const width = input.width ?? 640
        const { ms, note } = onSteps(input.time, 'time')
        const end = timelineEnd()
        if(ms > end) throw new CommandError(`The movie is ${seconds(end)} s long: there is nothing to see at ${input.time} s.`)
        await prepareEdit()
        const { item, descriptions } = momentAt(ms)
        // the focus checked before the picture is taken: a selection that matches nothing says so at once
        if(input.focus !== undefined) {
            const m = await getMolstar()
            await selectionPositions(m.getStage(), m.getCurrentStructureRef(), askedSelection(input.focus))
        }
        const still = await render(ms, width)
        return {
            time: seconds(ms),
            ...note,
            width: still.canvas.width,
            height: still.canvas.height,
            shows: item ? nameItem(item) : 'nothing: no clip, transition or fade at that time',
            ...(descriptions.length ? { descriptions: descriptions.map(nameItem) } : {}),
            ...(input.focus !== undefined ? { focus: await measure(input.focus, still, descriptions) } : {}),
            image: { mediaType: 'image/png', data: still.canvas.toDataURL('image/png').split(',')[1] }
        }
    },

    previewMovie: async (input) => {
        requireProject()
        await prepareEdit()
        const timeline = timelineItems()
        const descriptions = descriptionItems()
        const end = timelineEnd()
        // what each clip is about, every selection checked before any picture is taken
        const focus = new Map()
        const m = await getMolstar()
        for(const { clip, selection } of input.focus || []) {
            const item = resolveClip(clip, timeline)
            await selectionPositions(m.getStage(), m.getCurrentStructureRef(), askedSelection(selection))
            focus.set(item.id, selection)
        }
        const moments = input.times
            ? input.times.map(time => {
                const { ms } = onSteps(time, 'time')
                if(ms > end) throw new CommandError(`The movie is ${seconds(end)} s long: there is nothing to see at ${time} s.`)
                return { ms, item: momentAt(ms, timeline, descriptions).item, at: null }
            })
            : defaultMoments(timeline)
        if(!moments.length) throw new CommandError('The movie has no clip to show.')

        const { timeline: timelineState } = structureSettings()
        const cursor = timelineState.object.getTime()
        const columns = moments.length <= 4 ? moments.length : moments.length <= 9 ? 3 : 4
        const rows = Math.ceil(moments.length / columns)
        const sheet = document.createElement('canvas')
        sheet.width = columns * TILE_W + (columns - 1) * GAP
        sheet.height = rows * (LABEL_H + TILE_H) + (rows - 1) * GAP
        const ctx = sheet.getContext('2d')
        ctx.fillStyle = '#111'
        ctx.fillRect(0, 0, sheet.width, sheet.height)
        const results = []
        const issues = []
        try {
            for(const [i, moment] of moments.entries()) {
                const { item, at } = moment
                const shown = momentAt(moment.ms, timeline, descriptions)
                const still = await render(moment.ms, TILE_W)
                const x = (i % columns) * (TILE_W + GAP)
                const y = Math.floor(i / columns) * (LABEL_H + TILE_H + GAP)
                const label = `${i + 1} · ${seconds(moment.ms)} s · ${item ? `${item.kind} ${item.number}${at && item.kind === 'clip' ? ` ${at}` : ''}` : 'nothing'}`
                ctx.fillStyle = '#e6e6e6'
                ctx.font = '12px Arial, sans-serif'
                ctx.textBaseline = 'middle'
                ctx.fillText(label, x + 4, y + LABEL_H / 2)
                ctx.drawImage(still.canvas, x, y + LABEL_H, TILE_W, TILE_H)
                const selection = item?.kind === 'clip' ? focus.get(item.id) : undefined
                const result = {
                    picture: i + 1,
                    time: seconds(moment.ms),
                    shows: item ? nameItem(item) : 'nothing: no clip, transition or fade at that time',
                    ...(shown.descriptions.length ? { descriptions: shown.descriptions.map(nameItem) } : {})
                }
                if(selection !== undefined) {
                    result.focus = await measure(selection, still, shown.descriptions)
                    for(const issue of result.focus.issues) issues.push(`picture ${i + 1} (${seconds(moment.ms)} s, ${item.kind} ${item.number}): ${selection} ${issue}`)
                }
                results.push(result)
            }
        } finally {
            // the cursor back where it was
            await refreshMoment(cursor)
        }
        return {
            moments: results,
            ...(focus.size ? { issues: issues.length ? issues : 'none found in the focus of the clips' } : {}),
            width: sheet.width,
            height: sheet.height,
            image: { mediaType: 'image/png', data: sheet.toDataURL('image/png').split(',')[1] }
        }
    }

}
