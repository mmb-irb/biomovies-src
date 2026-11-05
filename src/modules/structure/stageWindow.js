// Which clips, transitions and fades have their representations on the stage: only those near the timeline's cursor
// (the "window"), not every one of the project. Pure: no Molstar, no Vue, so it can be checked on its own (node).
//
// Every clip, and each side of every transition and fade, draws its representations in its own model + structure
// (molstar/useComponents.js). With all of them on the stage, a project of 100 clips and 87 transitions held about 820
// representations (270 surfaces) and took 9 minutes to open; with a structure of a million atoms each of those copies
// held its own coordinates and bonds, and a video export ran out of memory ("Array buffer allocation failed"). Now the
// stage holds the item at the cursor, the one before it and the two after it (prepared before the cursor gets there);
// the others are drawn when the cursor comes near them (structure/stageWindowSync.js). Labels and measurements are
// cheap and stay on the stage. Only for projects that big (savingNeeded below).

export const WINDOW_BEFORE = 1
export const WINDOW_AFTER = 2

// The window is the "memory saving mode", used only when the project needs it (stageWindowSync.js): more
// representations than SAVING_REPRESENTATIONS in all its clips, transitions and fades (100 clips with 87 transitions:
// about 800), or more atoms than SAVING_ATOM_COPIES counted over every copy of the structure the items draw in (one per
// clip and fade, two per transition: 6 clips of the million atoms of MD-A00C4Z are already 18 million). Otherwise every
// item stays on the stage, as it always did, and nothing is ever prepared.
export const SAVING_REPRESENTATIONS = 200
export const SAVING_ATOM_COPIES = 5e6

// the copies of the structure the items `items` (itemSpans) draw in: one per clip and fade, two per transition
export const structureCopies = (items) => items.reduce((n, item) => n + (item.kind === 'transition' ? 2 : 1), 0)

// whether a project of `representations` representations, `atoms` atoms and the items `items` needs the window
export const savingNeeded = ({ representations, atoms, items }) =>
    representations > SAVING_REPRESENTATIONS || atoms * structureCopies(items) > SAVING_ATOM_COPIES

// The items of the clips' row in time order, { id, kind, number, start, end } (ms), from the storage:
// `representations` (structureStorage getAllRepresentations) and `stored` (getStoredRepresentationsList, their
// keyframes). As commands/context.js timelineItems (the numbers the assistant and the timeline's tooltips use), without
// what this does not need.
export const itemSpans = (representations, stored) => {
    const keyframes = new Map((stored || []).map(item => [item.id, item.keyframes]))
    const items = (representations || [])
        .map(entry => {
            const kfs = keyframes.get(entry.id)
            if(!kfs || kfs.length !== 2) return null
            const kind = entry.type === 'clip' ? 'clip' : (entry.init && entry.end ? 'transition' : 'fade')
            return { id: entry.id, kind, start: kfs[0].val, end: kfs[1].val }
        })
        .filter(Boolean)
        .sort((a, b) => a.start - b.start)
    const counts = {}
    items.forEach(item => { item.number = counts[item.kind] = (counts[item.kind] || 0) + 1 })
    return items
}

// The index of the item at `time`: the one it is in; between two items, the next one; after the last, the last.
// -1 when there is none.
export const itemIndexAt = (items, time) => {
    if(!items.length) return -1
    const inside = items.findIndex(item => time >= item.start && time <= item.end)
    if(inside >= 0) return inside
    const next = items.findIndex(item => item.start > time)
    return next >= 0 ? next : items.length - 1
}

// the ids of the items to have on the stage with the cursor at `time`
export const windowIds = (items, time, { before = WINDOW_BEFORE, after = WINDOW_AFTER } = {}) => {
    const at = itemIndexAt(items, time)
    if(at < 0) return new Set()
    return new Set(items.slice(Math.max(0, at - before), at + after + 1).map(item => item.id))
}

export const sameIds = (a, b) => !!a && !!b && a.size === b.size && [...a].every(id => b.has(id))

// What moving the window from `drawn` to `ids` does: the items leaving (their representations removed, with their
// own models) -- those drawn, and any other with a live representation outside the window (drawn by an edit away from
// the cursor) -- and the representations to draw of the items entering -- those with no live node (`live`: the ids
// drawn or being drawn) -- as { name, style, props, parentId } from the stage index (structure/stageDiff.js
// indexStage). The items staying are not touched: an edit made meanwhile (the controls, a command) is theirs.
export const planWindowMove = (index, drawn, ids, live) => {
    const withLive = [...index.reprs].filter(([name]) => live.has(name)).map(([, r]) => r.parentId)
    const leaving = [...new Set([...drawn, ...withLive])].filter(id => !ids.has(id))
    const entering = [...ids].filter(id => !drawn.has(id))
    const entered = new Set(entering)
    const create = []
    for(const [name, r] of index.reprs) {
        if(entered.has(r.parentId) && !live.has(name)) create.push({ name, style: r.style, props: r.props, parentId: r.parentId })
    }
    return { leaving, entering, create }
}
