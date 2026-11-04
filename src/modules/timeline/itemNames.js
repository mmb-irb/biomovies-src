// The clips, transitions and fades by the names the assistant gives them (commands/context.js timelineItems,
// describeTimeline.js): their number among those of their kind, in time order ("clip 3", "transition 2 (clip 2 → clip
// 3)"). Shown to the user where they are: the timeline's tooltip on each (trajectoryTooltip.js) and the right panel
// (Controls.vue), so that what the assistant names can be found in a long movie.
import { timelineItems } from '@/modules/commands/context'

// { kind, number, name ('Clip 3'), detail (null, 'clip 2 → clip 3', 'into clip 1', 'out of clip 4') } of the item with
// that id, or null
export const itemName = (id) => {
    if(!id) return null
    let listed
    try {
        listed = timelineItems()
    } catch (e) {
        return null
    }
    const item = listed.items.find(entry => entry.id === id)
    if(!item) return null
    const clipNumber = (clip) => listed.clips.find(entry => entry.id === clip)?.number ?? '?'
    const kind = item.kind
    const name = `${kind[0].toUpperCase()}${kind.slice(1)} ${item.number}`
    let detail = null
    if(kind === 'transition') detail = `clip ${clipNumber(item.entry.init)} → clip ${clipNumber(item.entry.end)}`
    if(kind === 'fade') detail = item.side === 'in' ? `into clip ${clipNumber(item.entry.end)}` : `out of clip ${clipNumber(item.entry.init)}`
    return { kind, number: item.number, name, detail }
}

// 'Clip 3', 'Transition 2 (clip 2 → clip 3)'
export const itemTitle = (id) => {
    const named = itemName(id)
    return named ? `${named.name}${named.detail ? ` (${named.detail})` : ''}` : null
}
