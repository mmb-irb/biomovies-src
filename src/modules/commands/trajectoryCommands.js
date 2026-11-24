// The editor's command on a clip's trajectory (commands/definitions.js): setTrajectory, through the same function as
// the panel's Play trajectory switch and the trajectory window (timeline/clipTrajectory.js changeClipTrajectory); its
// input is worked out in commands/trajectoryInput.js. `fit` gives the clip the length that plays its frames by ripple,
// as setDuration (everything after it moves; the window's own "Fit the clip to the trajectory" only grows a clip into
// the room there is). The cursor goes to the clip, so that the stage shows it. Every change is in the command's undo
// step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import { changeClipTrajectory } from '@/modules/timeline/clipTrajectory'
import { trajectoryPlayback } from '@/modules/timeline/trajectoryFrames'
import { transitionFixes } from '@/modules/timeline/transitionFrames'
import { seconds } from '@/modules/commands/describeTimeline'
import { trajectoryChanges, playbackNote, transitionNote } from '@/modules/commands/trajectoryInput'
import { ripple, rippleNote } from '@/modules/commands/timelineCommands'
import { CommandError, requireProject, checkStructure, prepareEdit, resolveClip, timelineItems, clearStaleSelection, showClip, refreshMoment } from '@/modules/commands/context'

const settingsApi = structureSettings()
const storage = structureStorage()
const { pushToHistory } = structureHistory()

// the clip's trajectory as describeTimeline gives it
const describedTrajectory = (trajectory) => {
    const fit = trajectory.settingsFit
    return { play: !!trajectory.status, range: [...fit.range], step: fit.step, timeout: fit.timeout, reverse: !!fit.bounce, smooth: !!fit.smooth }
}

// the transitions next to the clip with a clear change of speed in them, told as the trajectory window tells them
const transitionNotes = (clip) => {
    const timeline = timelineItems()
    const clipName = (id) => `clip ${timeline.clips.find(item => item.id === id)?.number}`
    return timeline.transitions
        .filter(item => item.entry.init === clip || item.entry.end === clip)
        .map(item => ({ item, t: storage.getTransitionTrajectory(item.id) }))
        .filter(({ t }) => t?.plan.mismatch)
        .map(({ item, t }) => transitionNote(t, transitionFixes(t, t.plan), { transition: `transition ${item.number}`, from: clipName(t.from), to: clipName(t.to) }))
}

export const TRAJECTORY_HANDLERS = {

    setTrajectory: async (input) => {
        requireProject()
        checkStructure(input.structure)
        if(!settingsApi.getProperty('isTraj')) {
            throw new CommandError('This project has no trajectory: setTrajectory needs one (Project > Load Trajectory).')
        }
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const { changes, status, settings } = trajectoryChanges(input, storage.getTrajectoryClip(clip.id))
        changeClipTrajectory(clip.id, changes, { moment: false })
        let note = {}
        if(input.fit) {
            const { fitMs } = trajectoryPlayback(settings, clip.start, clip.end)
            note = rippleNote(ripple(clip.end, fitMs - (clip.end - clip.start)))
            clearStaleSelection()
        }
        settingsApi.setSaved(false)
        pushToHistory('trajectories', { item_type: 'trajectory', action: 'modify', item_name: clip.id })
        const now = resolveClip(clip.id)
        await showClip(now)
        await refreshMoment()
        const result = {
            clip: now.id,
            number: now.number,
            start: seconds(now.start),
            end: seconds(now.end),
            duration: seconds(now.end - now.start),
            trajectory: describedTrajectory(storage.getTrajectoryClip(now.id)),
            playback: playbackNote(status, settings, trajectoryPlayback(settings, now.start, now.end)),
            ...note
        }
        const transitions = transitionNotes(now.id)
        if(transitions.length) result.transitions = transitions
        return result
    }

}
