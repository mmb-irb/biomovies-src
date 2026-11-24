import globals from '@/globals'

// Trajectory frame (1-based) a clip shows at `time` in "fit" mode (the timeline drives the frames), from its settingsFit
// and the time of its first keyframe -- frameFit's own formula (useTimeline.js), pure (frameFit's `direction` cancels
// out of it). Used by the timeline (useTimeline.js clipFrameAt) and by Split clip (useRepresentations.js splitClip).
export const fitFrameAt = (settingsFit, clipStart, time) => {
    const step_fit = settingsFit.step
    const timeout_fit = settingsFit.timeout
    const new_fr = Math.max(0, time / globals.timeline.step - clipStart / globals.timeline.step)
    let frame = new_fr * step_fit + settingsFit.range[0] * timeout_fit
    frame = Math.round(frame / timeout_fit) < settingsFit.range[1] ? Math.round(frame / timeout_fit) : settingsFit.range[1]
    if(timeout_fit > 1 && step_fit > 1) frame = frame - frame % step_fit + 1
    if(settingsFit.bounce) frame = settingsFit.range[1] + (settingsFit.range[1] - (frame + (settingsFit.range[1] - settingsFit.range[0])))
    return frame
}

// Where a smoothed clip is in its trajectory at `time` (roadmap item 49): fitFrameAt's frame, but with its fraction
// kept (10.25: a quarter of the way from frame 10 to 11, the atoms placed in between: molstar/smoothModel.js), not
// rounded nor held on the step's frames. Clamped to the range; in reverse, from its last frame to its first.
export const fitFramePosition = (settingsFit, clipStart, time) => {
    const [first, last] = settingsFit.range
    const step = settingsFit.step || 1
    const timeout = settingsFit.timeout || 1
    const elapsed = Math.max(0, time / globals.timeline.step - clipStart / globals.timeline.step)
    const position = Math.min(last, first + elapsed * step / timeout)
    return settingsFit.bounce ? first + last - position : position
}

// The frame (1-based) a clip shows at `time`: fitFrameAt while its trajectory plays ("fit" mode, `playing`), else the
// first frame of its range; `smooth` (its settingsFit.smooth, roadmap item 49): fitFramePosition, a fraction. The
// timeline (useTimeline.js clipFrameAt) and the frameSelection command (the frame a keyframe shows,
// commands/cameraCommands.js: a whole frame).
export const clipFrame = (settingsFit, { playing, clipStart, time, smooth = false }) => {
    if(!playing) return settingsFit.range[0] || 1
    return smooth ? fitFramePosition(settingsFit, clipStart, time) : fitFrameAt(settingsFit, clipStart, time)
}

// The time (ms, on the timeline's step) a clip's settings take to go through its range: `step` frames every `timeout`
// timeline steps (fitFrameAt).
export const trajectoryNeedMs = (settingsFit) => {
    const [first, last] = settingsFit.range
    return globals.timeline.step * Math.round(((last - first) * (settingsFit.timeout || 1)) / (settingsFit.step || 1))
}

// How a clip from `clipStart` to `clipEnd` (ms) plays its range with these settings: the `first` and `last` frames it
// plays (the other way round in reverse), its `speed` (frames per second), `needMs` (trajectoryNeedMs) and `fitMs`, the
// length that plays the range exactly (two steps at least, a clip's shortest); `state` 'fits' (its length is that),
// 'holds' (it reaches its last frame early and stays on it for `restMs`) or 'short' (it ends at `endFrame`, `shortMs`
// before its last frame). The trajectory window (TrajectoryWindow.vue) and the setTrajectory command.
export const trajectoryPlayback = (settingsFit, clipStart, clipEnd) => {
    const step = globals.timeline.step
    const [r0, r1] = settingsFit.range
    const clipMs = clipEnd - clipStart
    const needMs = trajectoryNeedMs(settingsFit)
    const playback = {
        first: settingsFit.bounce ? r1 : r0,
        last: settingsFit.bounce ? r0 : r1,
        speed: Math.round((1000 / step) * ((settingsFit.step || 1) / (settingsFit.timeout || 1)) * 10) / 10,
        clipMs,
        needMs,
        fitMs: Math.max(needMs, step * 2)
    }
    if(Math.abs(clipMs - playback.fitMs) < step) return { ...playback, state: 'fits' }
    if(clipMs > needMs) return { ...playback, state: 'holds', restMs: clipMs - needMs }
    return { ...playback, state: 'short', endFrame: fitFrameAt(settingsFit, clipStart, clipEnd), shortMs: needMs - clipMs }
}

// What of its range a clip from `clipStart` to `clipEnd` shows (trajectoryPlayback): `shown` [from, to] (from <= to),
// the frames it goes through, the whole range unless it is 'short'; `hold` [from, to] or null, when it 'holds': the
// frames it would go on to at its speed while it stays on its last one (past the range's end, or before its start in
// reverse; cut at the trajectory's ends, a single frame there when none is left); `count`, how many frames it shows (one every `step`); `positionOf(frame)`, a
// frame's place among them (1 to count). The timeline's frame counter (Timeline.vue) and the trajectory window's line.
export const clipFrameCoverage = (settingsFit, clipStart, clipEnd) => {
    const playback = trajectoryPlayback(settingsFit, clipStart, clipEnd)
    const [r0, r1] = settingsFit.range
    const step = settingsFit.step || 1
    const total = settingsFit.frameCount || r1
    const bounce = !!settingsFit.bounce
    let shown = [r0, r1]
    if(playback.state === 'short') shown = bounce ? [Math.min(r1, playback.endFrame), r1] : [r0, Math.max(r0, playback.endFrame)]
    let hold = null
    if(playback.state === 'holds') {
        const frames = Math.round((playback.restMs / globals.timeline.step) * (step / (settingsFit.timeout || 1)))
        if(frames > 0) {
            hold = bounce ? [Math.max(1, r0 - frames), r0 - 1] : [r1 + 1, Math.min(total, r1 + frames)]
            // no frame left past the range (it ends at the trajectory's end): a mark at that end
            if(hold[0] > hold[1]) hold = bounce ? [1, 1] : [total, total]
        }
    }
    const count = Math.floor((shown[1] - shown[0]) / step) + 1
    const start = bounce ? shown[1] : shown[0]
    const positionOf = (frame) => Math.max(1, Math.min(count, Math.round(Math.abs(frame - start) / step) + 1))
    return { state: playback.state, shown, hold, count, positionOf }
}
