// The camera commands (commands/cameraCommands.js) worked out on a keyframe's stored camera: an NGL-style matrix
// (molstar/useCameraMigration.js) whose translation is the point looked at, negated, whose rotation takes the world to
// the view, and whose uniform scale is the distance to that point. In the view, the camera sits on -z looking along +z,
// up is +y and the screen's right is -x. No live camera is read, so the same script gives the same cameras. Pure
// (three.js): checked in node.
import { Vector3, Quaternion } from 'three'
import matrixUtils from '@/modules/utils/matrix'
import { NGL_DEFAULT_FOV_DEG } from '@/modules/molstar/useCameraMigration'

const { decomposeMatrix4, composeMatrix4 } = matrixUtils()
const RAD = Math.PI / 180

export const cameraParts = (matrix) => {
    const { translation, rotation, scale } = decomposeMatrix4(matrix)
    return { translation, rotation, distance: scale.z }
}

export const cameraMatrix = ({ translation, rotation, distance }) => composeMatrix4(translation, rotation, new Vector3(distance, distance, distance))

// The turn of an orbit, in the view: positive degrees move the camera to the screen's right ('vertical') or down
// ('horizontal') around the point it looks at, or turn the picture clockwise ('view'). As the Rotations tool does
// (useCameraMigration.js spinSnapshot), the scene turns in the view: the new rotation is turn * rotation; moving the
// camera one way turns the scene the other.
const AXES = { vertical: [0, 1, 0, -1], horizontal: [1, 0, 0, 1], view: [0, 0, 1, 1] }
export const orbitTurn = (axis, degrees) => {
    const [x, y, z, sign] = AXES[axis]
    return new Quaternion().setFromAxisAngle(new Vector3(x, y, z), sign * degrees * RAD)
}

export const orbitCamera = (matrix, axis, degrees) => {
    const parts = cameraParts(matrix)
    return cameraMatrix({ ...parts, rotation: orbitTurn(axis, degrees).multiply(parts.rotation) })
}

// above 1 closer, below 1 further
export const zoomCamera = (matrix, factor) => {
    const parts = cameraParts(matrix)
    return cameraMatrix({ ...parts, distance: parts.distance / factor })
}

// The distance at which a sphere of `radius` fills the frame, as Mol*'s focus works it out (mol-canvas3d/camera.js
// targetDistance) with the stage's field of view, for a frame wider than tall (the videos' 16:9): its height decides.
export const fitDistance = (radius, mode) => {
    const half = NGL_DEFAULT_FOV_DEG * RAD / 2
    const r = Math.max(radius, 0.01)
    return mode === 'orthographic' ? r / Math.tan(half) : r / Math.sin(half)
}

// The camera looking at the centre of `sphere` ({ center: [x, y, z], radius }) from the same direction, at the distance
// that fits it with `margin` Ångströms around it (at least 1 Å of radius, as Mol*'s focus: camera manager minRadius).
export const frameCamera = (matrix, sphere, { margin, mode }) => {
    const parts = cameraParts(matrix)
    const radius = Math.max(sphere.radius + margin, 1)
    return cameraMatrix({ translation: new Vector3(...sphere.center).negate(), rotation: parts.rotation, distance: fitDistance(radius, mode) })
}

// How far (degrees) a clip's camera turns between its keyframes once one of them ('start' or 'end') is turned by
// `turn` (a quaternion, orbitTurn). The clip plays the shortest way between them (a slerp), so what it plays now is
// taken as the shortest and the turn is added to it: above 180 degrees the clip would go the other way round.
// Turning both keyframes leaves it as it is.
export const turnAfter = (startMatrix, endMatrix, turn, keyframe) => {
    const a = cameraParts(startMatrix).rotation
    const b = cameraParts(endMatrix).rotation
    const played = b.clone().multiply(a.clone().invert())
    if(played.w < 0) played.set(-played.x, -played.y, -played.z, -played.w)
    const next = keyframe === 'end' ? turn.clone().multiply(played)
        : keyframe === 'start' ? played.clone().multiply(turn.clone().invert())
        : played
    return 2 * Math.acos(Math.max(-1, Math.min(1, next.w))) / RAD
}
