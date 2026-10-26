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
