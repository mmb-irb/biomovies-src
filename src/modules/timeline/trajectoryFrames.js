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

// The frame (1-based) a clip shows at `time`: fitFrameAt while its trajectory plays ("fit" mode, `playing`), else the
// first frame of its range. The timeline (useTimeline.js clipFrameAt) and the frameSelection command (the frame a
// keyframe shows, commands/cameraCommands.js).
export const clipFrame = (settingsFit, { playing, clipStart, time }) => playing ? fitFrameAt(settingsFit, clipStart, time) : (settingsFit.range[0] || 1)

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
