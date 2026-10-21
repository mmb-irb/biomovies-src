// Trajectories that keep playing through a transition (roadmap item 19, A and B, decided with the user 2026-10-20).
// Pure: no Vue, no Molstar, no storage, so it can be checked on its own (node).
//
// A transition between two clips that both play their trajectories used to show a fixed frame on each side (the last
// frame of the clip before, the first of the clip after) and cross-fade them: the trajectory stopped for the
// transition. Now both sides show the same frame, going from the frame the first clip ends on (fA) to the frame the
// second starts on (fB), worked out from the ranges every time (so it follows any change of them; the app never changes
// a range by itself):
// - the speed of a clip is step / timeout trajectory frames per timeline step (fitFrameAt), negative in reverse;
// - from fA to fB there are `span` timeline steps (from the last keyframe of the first clip to the first of the second);
// - at the clips' speeds, with the speed going gradually from the first clip's to the second's (a linear ramp), that
//   span covers `expected` = span × (sA + sB) / 2 frames;
// - kind 'ramp': the ramp's shape, scaled to the frames really there (exactly the ramp when they match); 'even': the
//   frames spread evenly (the clips go in opposite directions); 'still': fA = fB, nothing moves (as before);
//   'backwards': the second clip starts at a frame behind the one the first ends on (both full ranges: 99 then 1) --
//   playing the frames back through the transition would rewind the trajectory, so each side keeps its own frame and
//   they cross-fade, as before (decided by the user 2026-10-21: the look kept, with the warning below).
// B: a clear mismatch (mismatch: 'stop', 'slow' (under half), 'fast' (over twice), or 'backwards': the trajectory
// starts again) is marked on the timeline (timelineLook.js) and explained with one-click fixes when they fit in the
// trajectory (a notice and TrajectoryWindow.vue): start the second clip at fA + expected, or end the first at
// fB - expected (99 then 1: 126 and -26, none fits; 50 then 30: 77 and 3). Transitions too short to show it (under 2
// frames expected) are never flagged.
import globals from '@/globals'

export const clipSpeed = (settingsFit) => (settingsFit.bounce ? -1 : 1) * (settingsFit.step || 1) / (settingsFit.timeout || 1)

const MIN_EXPECTED = 2
const SLOW = 0.5
const FAST = 2

// t: { fA, fB, sA, sB, aEnd, bStart } (frames 1-based, times in ms)
export const planTransition = (t, step = globals.timeline.step) => {
    const span = Math.max(1, (t.bStart - t.aEnd) / step)
    const distance = t.fB - t.fA
    const exact = span * (t.sA + t.sB) / 2
    let kind
    if(distance === 0) kind = 'still'
    else if(exact !== 0 && Math.sign(distance) !== Math.sign(exact)) kind = 'backwards'
    else if(exact !== 0 && t.sA * t.sB > 0) kind = 'ramp'
    else kind = 'even'

    let mismatch = null
    const ratio = exact !== 0 ? distance / exact : null
    if(Math.abs(exact) >= MIN_EXPECTED) {
        if(kind === 'still') mismatch = 'stop'
        else if(kind === 'backwards') mismatch = 'backwards'
        else if(ratio !== null && ratio < SLOW) mismatch = 'slow'
        else if(ratio !== null && ratio > FAST) mismatch = 'fast'
    }

    const lo = Math.min(t.fA, t.fB)
    const hi = Math.max(t.fA, t.fB)
    // the frame (1-based) both sides show at `time`; null: each side keeps its own frame ('backwards')
    const frameAt = (time) => {
        if(kind === 'backwards') return null
        if(kind === 'still') return t.fA
        const u = Math.min(Math.max((time - t.aEnd) / step, 0), span)
        const f = kind === 'ramp'
            ? t.fA + distance * (t.sA * u + (t.sB - t.sA) * u * u / (2 * span)) / exact
            : t.fA + distance * u / span
        return Math.min(hi, Math.max(lo, Math.round(f)))
    }

    return { kind, mismatch, ratio, expected: Math.round(exact), span, frameAt }
}

// the range of a clip with its first played frame moved to `frame` (its range start, or its end when it plays in
// reverse); null when that is not a valid range
export const rangeWithStart = (settingsFit, frame) => {
    const [r0, r1] = settingsFit.range
    const count = settingsFit.frameCount || r1
    if(!Number.isInteger(frame)) return null
    if(settingsFit.bounce) return frame >= r0 && frame <= count ? [r0, frame] : null
    return frame >= 1 && frame <= r1 ? [frame, r1] : null
}

// the same with its last played frame
export const rangeWithEnd = (settingsFit, frame) => {
    const [r0, r1] = settingsFit.range
    const count = settingsFit.frameCount || r1
    if(!Number.isInteger(frame)) return null
    if(settingsFit.bounce) return frame >= 1 && frame <= r1 ? [frame, r1] : null
    return frame >= r0 && frame <= count ? [r0, frame] : null
}

// the last frame a clip's range plays (its end, or its start in reverse)
export const lastFrameOfRange = (settingsFit) => settingsFit.bounce ? settingsFit.range[0] : settingsFit.range[1]

// the one-click fixes of a mismatch (t as for planTransition, with settingsA / settingsB): the new range of the second
// clip (it starts at fA + expected), of the first (it ends at fB - expected; only when it reaches the end of its range:
// a clip cut short by its length would not end there), or null when it is out of the trajectory
export const transitionFixes = (t, plan) => {
    const startB = t.fA + plan.expected
    const endA = t.fB - plan.expected
    const aReachesItsEnd = t.fA === lastFrameOfRange(t.settingsA)
    return {
        startB: { frame: startB, range: rangeWithStart(t.settingsB, startB) },
        endA: { frame: endA, range: aReachesItsEnd ? rangeWithEnd(t.settingsA, endA) : null }
    }
}
