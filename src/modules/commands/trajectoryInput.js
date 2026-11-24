// The setTrajectory command's input (commands/definitions.js) in the storage's terms (a clip's trajectory: its status
// and settingsFit, timeline/clipTrajectory.js), and what its result says of how the clip plays its frames and of the
// transitions next to it. What cannot be is a CommandError naming it. Pure: checked in node.
import { CommandError } from '@/modules/commands/errors'
import { trajectoryNeedMs } from '@/modules/timeline/trajectoryFrames'

const GIVEN = ['play', 'range', 'step', 'timeout', 'reverse', 'smooth', 'fit', 'maxDuration']
const MAX_STEP = 500
const SETTINGS = ['range', 'step', 'timeout', 'bounce', 'smooth']

const secs = (v) => Math.round(v / 10) / 100
const frames = (n) => `${n} frame${n === 1 ? '' : 's'}`

// What `input` changes of a clip's `trajectory` ({ status, settingsFit }): `changes` as changeClipTrajectory takes them
// (status, range, step, timeout, bounce, smooth), whether the clip plays after them (`status`) and its settings after them.
export const trajectoryChanges = (input, trajectory) => {
    if(!GIVEN.some(key => input[key] !== undefined)) {
        throw new CommandError(`Nothing to change: give at least one of ${GIVEN.join(', ')}.`)
    }
    const current = trajectory.settingsFit
    const count = current.frameCount
    const changes = {}
    if(input.play !== undefined) changes.status = input.play
    if(input.range !== undefined) {
        const [first, last] = input.range
        if(first > count || last > count) {
            throw new CommandError(`The trajectory has ${count} frames: "range" ${JSON.stringify(input.range)} goes past frame ${count}.`)
        }
        if(first > last) {
            throw new CommandError(`"range" is [first, last], the first frame not after the last: to play from frame ${first} back to ${last}, give [${last}, ${first}] and "reverse": true.`)
        }
        changes.range = [first, last]
    }
    if(input.step !== undefined) changes.step = input.step
    if(input.timeout !== undefined) changes.timeout = input.timeout
    if(input.maxDuration !== undefined) changes.step = stepWithin(input, changes, current)
    if(input.reverse !== undefined) changes.bounce = input.reverse
    // the atoms between frames while a frame is held (roadmap item 49)
    if(input.smooth !== undefined) changes.smooth = input.smooth
    const status = changes.status !== undefined ? changes.status : !!trajectory.status
    if(input.fit && !status) {
        throw new CommandError('"fit" gives the clip the length that plays its frames, but the clip does not play its trajectory: give "play": true too.')
    }
    const settings = { ...current }
    for(const key of SETTINGS) if(changes[key] !== undefined) settings[key] = changes[key]
    return { changes, status, settings }
}

// maxDuration (seconds): the smallest step that plays the range (the one given, else the clip's) in at most that long,
// at the timeout given or the clip's (a template's trajectory clip, of about the same length on any trajectory)
const stepWithin = (input, changes, current) => {
    if(input.step !== undefined) throw new CommandError('"step" and "maxDuration" both set the step: give one of them.')
    const range = changes.range || current.range
    const timeout = changes.timeout || current.timeout || 1
    const ms = input.maxDuration * 1000
    for(let step = 1; step <= MAX_STEP; step++) {
        if(trajectoryNeedMs({ range, timeout, step }) <= ms) return step
    }
    throw new CommandError(`Frames ${range[0]} to ${range[1]} cannot be played in ${input.maxDuration} s, even ${MAX_STEP} at a time: give a longer "maxDuration" or a shorter "range".`)
}

// how the clip plays its frames, from timeline/trajectoryFrames.js trajectoryPlayback (as the trajectory window says it)
export const playbackNote = (status, settings, playback) => {
    if(!status) return `It does not play its trajectory: it shows frame ${settings.range[0]} all along.`
    const speed = `${playback.speed} frames per second`
    const fit = `"fit": true makes the clip ${secs(playback.fitMs)} s long`
    if(playback.state === 'fits') return `It plays frames ${playback.first} to ${playback.last} in ${secs(playback.clipMs)} s, ${speed}.`
    if(playback.state === 'holds') return `It reaches frame ${playback.last} after ${secs(playback.needMs)} s (${speed}) and stays on it for the last ${secs(playback.restMs)} s; ${fit}.`
    return `It ends at frame ${playback.endFrame}: it needs ${secs(playback.shortMs)} s more to reach frame ${playback.last} (${speed}); ${fit}, or a larger "step" plays faster.`
}

// A transition between two clips playing their trajectories with a clear change of speed in it (`t`, `t.plan`:
// structureStorage getTransitionTrajectory, timeline/transitionFrames.js planTransition), as the trajectory window
// tells it, with its fixes (transitionFrames.js transitionFixes) as ranges; `names` of the transition and of its clips
// ("transition 1", "clip 1", "clip 2").
export const transitionNote = (t, fixes, names) => {
    const { plan } = t
    const ms = t.bStart - t.aEnd
    let text
    if(plan.mismatch === 'backwards') {
        text = `${names.to} starts at frame ${t.fB}, before the frame ${names.from} ends on (${t.fA}): the trajectory starts again, and the transition cross-fades the two frames instead of playing.`
    } else if(plan.mismatch === 'stop') {
        text = `both clips meet at frame ${t.fA}: the trajectory stands still for ${secs(ms)} s, where at the clips' speed it would go through about ${frames(Math.abs(plan.expected))}.`
    } else {
        text = `the trajectory goes ${plan.mismatch === 'slow' ? 'slower' : 'faster'} than in the clips: ${frames(Math.abs(t.fB - t.fA))} in ${secs(ms)} s, where at the clips' speed it would go through about ${Math.abs(plan.expected)}.`
    }
    const options = []
    if(fixes.startB.range) options.push(`"range" ${JSON.stringify(fixes.startB.range)} on ${names.to}`)
    if(fixes.endA.range) options.push(`"range" ${JSON.stringify(fixes.endA.range)} on ${names.from}`)
    return `${names.transition} (${names.from} to ${names.to}): ${text}${options.length ? ` To keep the clips' speed: ${options.join(', or ')}.` : ''}`
}
