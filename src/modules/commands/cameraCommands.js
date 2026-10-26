// The editor's camera commands (commands/definitions.js): frameSelection, orbit and zoom. Each works out new cameras
// for a clip's keyframes from the stored ones (commands/cameraMath.js: no live camera is read, so the same script gives
// the same cameras), stores them as the editor does when a keyframe's camera is moved (structureStorage.js
// setKeyframeOrientation: the transition or fade joined to that keyframe follows), and shows the keyframe changed (the
// cursor goes to it). Every change is in the command's undo step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
// static, as commands.js's structureSummary: Mol* is in the main chunk anyway
import { selectionSphere } from '@/modules/molstar/selectionSphere'
import { clipFrame } from '@/modules/timeline/trajectoryFrames'
import { cameraMove } from '@/modules/commands/describeTimeline'
import { orbitCamera, orbitTurn, zoomCamera, frameCamera, turnAfter } from '@/modules/commands/cameraMath'
import { askedSelection } from '@/modules/commands/representationInput'
import { CommandError, requireProject, checkStructure, prepareEdit, resolveClip, getMolstar, showKeyframe } from '@/modules/commands/context'

const settingsApi = structureSettings()
const storage = structureStorage()
const { pushToHistory } = structureHistory()

// the keyframes a command's `keyframe` names: 0 the first, 1 the last
const KEYFRAMES = { start: [0], end: [1], both: [0, 1] }

// a clip's two stored keyframes ({ id, val, orientation }), first and last
const clipKeyframes = (clip) => storage.getStoredRepresentationsList().find(item => item.id === clip.id).keyframes

// The trajectory frame (0-based) a keyframe of a clip shows at `time` (useTimeline.js clipFrameAt)
const keyframeFrame = (clip, time) => {
    const fit = storage.getTrajectoryClip(clip.id)?.settingsFit
    if(!fit) return 0
    const playing = !!settingsApi.getProperty('fitFrames') && !!storage.getTrajectoryStatus(clip.id)
    return clipFrame(fit, { playing, clipStart: clip.start, time }) - 1
}

// Stores new cameras for keyframes of a clip ([index, matrix]), shows the last keyframe changed (the first one when
// both are), and returns how the clip's camera moves now (as describeTimeline says it)
const setCameras = async (clip, cameras) => {
    const keyframes = clipKeyframes(clip)
    cameras.forEach(([i, matrix]) => storage.setKeyframeOrientation(keyframes[i].id, matrix))
    settingsApi.setSaved(false)
    pushToHistory('stage', { item_type: 'orientation', action: 'modify' })
    await showKeyframe(clip, cameras.length === 1 && cameras[0][0] === 1 ? 'end' : 'start')
    const now = clipKeyframes(clip)
    return cameraMove(now[0].orientation, now[1].orientation)
}

const round = (value) => Math.round(value * 10) / 10

export const CAMERA_HANDLERS = {

    frameSelection: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const keyframe = input.keyframe || 'both'
        const selection = askedSelection(input.selection === undefined ? '*' : input.selection)
        const margin = input.margin === undefined ? 4 : input.margin
        const m = await getMolstar()
        const plugin = m.getStage()
        const structureRef = m.getCurrentStructureRef()
        // on a trajectory, the atoms where they are in the frame each keyframe shows
        const trajectory = settingsApi.getProperty('isTraj') ? m.getCurrentTrajectory(plugin) : null
        const keyframes = clipKeyframes(clip)
        const mode = settingsApi.getProperty('cameraType')
        // every camera worked out (and the selection checked) before any is stored
        const cameras = []
        let sphere
        for(const i of KEYFRAMES[keyframe]) {
            sphere = await selectionSphere(plugin, structureRef, selection, { trajectory, frame: trajectory ? keyframeFrame(clip, keyframes[i].val) : null })
            cameras.push([i, frameCamera(keyframes[i].orientation, sphere, { margin, mode })])
        }
        const camera = await setCameras(clip, cameras)
        return { clip: clip.number, keyframe, atoms: sphere.atoms, radius: round(sphere.radius), camera }
    },

    orbit: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const keyframe = input.keyframe || 'end'
        const axis = input.axis || 'vertical'
        const keyframes = clipKeyframes(clip)
        const turn = turnAfter(keyframes[0].orientation, keyframes[1].orientation, orbitTurn(axis, input.degrees), keyframe)
        if(turn > 179.9) {
            throw new CommandError(`Clip ${clip.number} would turn ${round(turn)} degrees between its first and last keyframe: a clip turns less than 180 degrees (the camera takes the shortest way). Turn the rest in another clip, e.g. a copy after it (addClip with copy).`)
        }
        const camera = await setCameras(clip, KEYFRAMES[keyframe].map(i => [i, orbitCamera(keyframes[i].orientation, axis, input.degrees)]))
        return { clip: clip.number, keyframe, camera }
    },

    zoom: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const keyframe = input.keyframe || 'end'
        const keyframes = clipKeyframes(clip)
        const camera = await setCameras(clip, KEYFRAMES[keyframe].map(i => [i, zoomCamera(keyframes[i].orientation, input.factor)]))
        return { clip: clip.number, keyframe, camera }
    }

}
