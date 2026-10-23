// Ripple editing of the timeline (the editor's commands, roadmap item 9, decided 2026-10-23): making room on the
// timeline moves everything after the change later, and taking time out moves it earlier, descriptions included, as
// dragging those items by hand would. Pure (times in ms on the timeline's step), so it is checked in node;
// structure/structureStorage.js applies it (shiftTimeline).
//
// The change is a warp of time around a `point`:
// - `delta` > 0 opens `delta` ms at `point`: every time from `point` on moves `delta` later;
// - `delta` < 0 takes out the `-delta` ms before `point`, [point + delta, point): every time from `point` on moves
//   `-delta` earlier, and a time inside the span taken out goes to its start.
// Clips, transitions and fades are never inside a span taken out (the callers take out empty time, or time an item they
// shorten or remove had). A description can be: it is cut to what is left of it, and removed when less than two steps
// are left (the shortest a description can be); two that the cut makes meet keep a step between them, as the timeline
// keeps items apart.

export const STEP = 40
export const MIN_ITEM = 2 * STEP

export const warpTime = (t, point, delta) => {
    if(delta >= 0) return t >= point ? t + delta : t
    if(t >= point) return t + delta
    if(t > point + delta) return point + delta
    return t
}

// `descriptions`: [{ id, start, end }] (ms), apart as on the timeline. Returns the new times of those kept,
// [{ id, start, end }] in time order, and the ids of those removed. Two descriptions only meet when the span taken out
// ends one and starts the next: the one that lost its start to it gives way (it starts a step after the other), else
// the one that lost its end (it ends a step before the next).
export const planDescriptionsWarp = (descriptions, point, delta) => {
    const cutStart = (item) => delta < 0 && item.start > point + delta && item.start < point
    const warped = descriptions
        .map(item => ({ id: item.id, start: warpTime(item.start, point, delta), end: warpTime(item.end, point, delta), cut: cutStart(item) }))
        .sort((a, b) => a.start - b.start)
    const removed = []
    const kept = warped.filter(item => {
        if(item.end - item.start >= MIN_ITEM) return true
        removed.push(item.id)
        return false
    })
    for(let i = 0; i < kept.length - 1;) {
        const item = kept[i]
        const next = kept[i + 1]
        if(item.end <= next.start - STEP) {
            i++
            continue
        }
        if(next.cut) {
            next.start = item.end + STEP
            if(next.end - next.start < MIN_ITEM) {
                removed.push(next.id)
                kept.splice(i + 1, 1)
            }
        } else {
            item.end = next.start - STEP
            if(item.end - item.start < MIN_ITEM) {
                removed.push(item.id)
                kept.splice(i, 1)
                if(i > 0) i--
            }
        }
    }
    return { kept: kept.map(({ id, start, end }) => ({ id, start, end })), removed }
}

// a duration in seconds on the timeline's step, in ms
export const toSteps = (seconds) => Math.round(seconds * 1000 / STEP) * STEP
