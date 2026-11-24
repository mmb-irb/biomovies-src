// A clip's trajectory, in a project with one: whether the clip plays its frames (`status`) and how (its settingsFit:
// `range` [first, last], 1-based; `step` frames every `timeout` timeline steps; `bounce`, from the last frame to the
// first; `smooth`, the atoms between frames while one is held: roadmap item 49). On the stored clip, then on the timeline (the stripes of a clip that plays, timelineLook.js, and the "!" of
// the transitions next to it, worked out when it is drawn) and, unless `moment` is false, on the stage (the frame at the
// cursor). The panel's Play trajectory switch (TrajectoryControls.vue), the trajectory window (TrajectoryWindow.vue) and
// the setTrajectory command (commands/trajectoryCommands.js). History is the caller's.
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useTimeline from '@/modules/timeline/useTimeline'

const SETTINGS = ['range', 'step', 'timeout', 'bounce', 'smooth']

export const changeClipTrajectory = (clip, changes = {}, { moment = true } = {}) => {
    const storage = structureStorage()
    const { timeline } = structureSettings()
    if(changes.status !== undefined) storage.setTrajectoryStatus(clip, changes.status)
    for(const key of SETTINGS) {
        if(changes[key] !== undefined) storage.setTrajectorySettingsPropFit(clip, key, changes[key])
    }
    timeline.object?.redraw()
    if(moment && timeline.object) {
        const { setFrameActions } = useTimeline()
        const t = timeline.object.getTime()
        setFrameActions(storage.checkTimer(t), t)
    }
}
