// What is under the timeline cursor when it rests: the right panel (Controls.vue) edits the clip there without a
// keyframe selected (roadmap item 17, decided 2026-10-20).
//
// The cursor "rests" when it has not moved for CURSOR_REST_MS and the timeline is not playing: dragging the cursor,
// playing or stepping frame by frame does not rebuild the panel at every step, only where the cursor stops. The item
// is worked out again on every timeline redraw (installCursorItemRefresh), so a clip moved, split, joined, removed or
// brought back by an undo under a cursor that stays still is followed too. The keyframe maps of the storage cannot be
// watched instead: an undo replaces them with plain objects (structureStorage.js setStructureStorage).
import { ref, computed } from 'vue'
import structureStorage from '@/modules/structure/structureStorage'

export const CURSOR_REST_MS = 150

// time where the cursor last rested (null: not yet, or no project)
let restTime = null
// what is there: { id, kind: 'clip' | 'transition' } (fades are transitions), or null on a blank part
const item = ref(null)
// whether the cursor rests now; while it moves (or the timeline plays) `item` is still where it last rested
const resting = ref(false)
let restTimer = null
let storage = null

const itemAt = (time) => {
    storage = storage || structureStorage()
    const moment = storage.checkTimer(time)
    if(moment.type === 'bk' || !moment.representation) return null
    return { id: moment.representation, kind: moment.parentKind }
}

export const refreshCursorItem = () => {
    if(restTime === null) return
    let next = null
    try {
        next = itemAt(restTime)
    } catch (e) {
        next = null
    }
    const curr = item.value
    if(curr?.id === next?.id && curr?.kind === next?.kind) return
    item.value = next
}

// the cursor moved (useTimeline.js onTimeChanged) or the playback stopped: it rests once it has not moved for
// CURSOR_REST_MS, unless `blocked()` then (playing)
export const cursorMoved = (readTime, blocked) => {
    clearTimeout(restTimer)
    resting.value = false
    restTimer = setTimeout(() => {
        if(blocked()) return
        const time = readTime()
        if(typeof time !== 'number' || Number.isNaN(time)) return
        restTime = time
        resting.value = true
        refreshCursorItem()
    }, CURSOR_REST_MS)
}

// the cursor rests now, at `time`: the end of a playback. While it played, what is under the cursor stayed where the
// playback started (the panel and the trajectory window show a message meanwhile); waiting CURSOR_REST_MS after the end
// showed that clip again for a moment (its panel, its trajectory settings) before the one at the end replaced it.
export const restCursorAt = (time) => {
    clearTimeout(restTimer)
    if(typeof time !== 'number' || Number.isNaN(time)) return
    restTime = time
    resting.value = true
    refreshCursorItem()
}

// the timeline is gone (project closed)
export const resetCursorRest = () => {
    clearTimeout(restTimer)
    restTime = null
    resting.value = false
    item.value = null
}

// counts the timeline's redraws: what is computed from the keyframe times (TrajectoryWindow.vue: the clip's length)
// depends on it, the stored times not being reactive (see above)
export const timelineRevision = ref(0)

export const cursorItem = computed(() => item.value)
// the stage takes clicks for the clip under the cursor only while it rests (timeline/stageInteraction.js)
export const cursorResting = computed(() => resting.value)
// the clip under the resting cursor, or null (a transition, a fade, a blank part)
export const cursorClip = computed(() => item.value?.kind === 'clip' ? item.value.id : null)

// animation-timeline-js redraws after every change of the timeline (and while the cursor moves). `_redrawInternal` is
// an instance property (an arrow function), wrapped here as timelineLook.js does.
export const installCursorItemRefresh = (timelineObject) => {
    const originalRedraw = timelineObject._redrawInternal
    if(typeof originalRedraw !== 'function') return
    timelineObject._redrawInternal = function() {
        const result = originalRedraw.apply(this, arguments)
        refreshCursorItem()
        timelineRevision.value++
        return result
    }
}
