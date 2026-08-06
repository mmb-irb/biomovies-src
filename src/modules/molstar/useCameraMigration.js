import { Vector3, Quaternion, Matrix4 } from 'three'
import matrixUtils from '@/modules/utils/matrix'

// Converts between NGL's "orientation matrix" (a Matrix4 whose rotation part is the
// scene's rotation, scale part is the camera distance, and position part is the scene
// translation -- see NGL's ViewerControls.getOrientation/orient, node_modules/ngl/dist/
// ngl.esm.js:57282-57308) and Molstar's plain Camera.Snapshot ({position, target, up},
// node_modules/molstar/lib/mol-canvas3d/camera.d.ts). See the molstar-migration plan,
// Phase 7a.
//
// NGL never moves its camera: it's fixed at (0, 0, cameraZ) looking at the scene origin
// with up (0, 1, 0) (Viewer.prototype._initCamera), and instead rotates/translates the
// *model* (rotationGroup wraps translationGroup wraps modelGroup) to orbit/pan. Molstar
// does the opposite -- the model is fixed and the camera moves -- so converting requires
// inverting NGL's model transform and applying it to NGL's fixed camera pose instead of
// literally reinterpreting the matrix's fields as a camera pose.
export default function useCameraMigration() {

    const { decomposeMatrix4 } = matrixUtils()

    const NGL_DEFAULT_FOV_DEG = 40
    const degToRad = (deg) => deg * Math.PI / 180

    // translation/rotation mirror NGL's decomposed (P, Q); distance is the decomposed
    // scale's z component, i.e. NGL's "camera distance" (see getOrientation's docstring).
    const orientationParamsToSnapshot = ({ translation, rotation, distance }, extra = {}) => {
        const rInv = rotation.clone().invert()

        // NGL's fixed camera, expressed in "scene" space, rotated/translated back into
        // model space by undoing the model's own rotation (rInv) and translation.
        const position = new Vector3(0, 0, -distance).applyQuaternion(rInv).sub(translation)
        const target = new Vector3(0, 0, 0).applyQuaternion(rInv).sub(translation)
        const up = new Vector3(0, 1, 0).applyQuaternion(rInv)

        return {
            position: position.toArray(),
            target: target.toArray(),
            up: up.toArray(),
            fov: extra.fov ?? degToRad(NGL_DEFAULT_FOV_DEG),
            mode: extra.mode ?? 'perspective'
        }
    }

    // Inverse of orientationParamsToSnapshot -- reconstructs the (translation, rotation,
    // distance) triple a Molstar snapshot came from, needed to interpolate two snapshots
    // with the same lerp-translation/slerp-rotation/lerp-distance approach NGL-side
    // interpolation used (structureStorage.js's getFrameOrientation), instead of naively
    // lerping position/target/up independently (which cuts straight-line chords through
    // orbits instead of arcing through them).
    const snapshotToOrientationParams = ({ position, target, up }) => {
        const positionV = new Vector3(...position)
        const targetV = new Vector3(...target)
        const upV = new Vector3(...up)

        const translation = targetV.clone().negate()
        const distance = positionV.distanceTo(targetV)

        // Matrix4.lookAt(eye, target, up) builds a basis whose "back" column is
        // normalize(eye - target) -- passing (target, position, up), i.e. swapped, is
        // what actually reconstructs rInv here: forward's eye0/target0 are fixed points
        // (0,0,-distance)/(0,0,0), so rInv must map canonical -Z to normalize(position -
        // target), not +Z to it, which is what the unswapped call would give (off by a
        // built-in 180deg-about-Y baked into any straight lookAt(eye, target, up) call).
        const rInv = new Matrix4().lookAt(targetV, positionV, upV)
        const rotation = new Quaternion().setFromRotationMatrix(rInv).invert()

        return { translation, rotation, distance }
    }

    // orientation is NGL's stored `{ elements: [16 numbers] }` (or a live Matrix4);
    // decomposeMatrix4 already handles both. extra.mode should come from the project's
    // settings.cameraType ('perspective'/'orthographic' -- same string values Molstar's
    // Camera.Snapshot.mode uses).
    const matrixToSnapshot = (orientation, extra = {}) => {
        const { translation, rotation, scale } = decomposeMatrix4(orientation)
        return orientationParamsToSnapshot({ translation, rotation, distance: scale.z }, extra)
    }

    // Faithful port of structureStorage.js's decompose/lerp+slerp/compose interpolation,
    // re-derived to operate on two Camera.Snapshots instead of two NGL matrices --
    // replaces useCamera.js's Phase 5 naive per-vector lerp.
    const interpolateSnapshots = (a, b, alpha) => {
        const paramsA = snapshotToOrientationParams(a)
        const paramsB = snapshotToOrientationParams(b)

        const translation = paramsA.translation.clone().lerp(paramsB.translation, alpha)
        const rotation = paramsA.rotation.clone().slerp(paramsB.rotation, alpha)
        const distance = paramsA.distance + (paramsB.distance - paramsA.distance) * alpha

        return orientationParamsToSnapshot({ translation, rotation, distance }, {
            fov: a.fov ?? b.fov,
            mode: a.mode ?? b.mode
        })
    }

    return {
        matrixToSnapshot,
        orientationParamsToSnapshot,
        snapshotToOrientationParams,
        interpolateSnapshots
    }

}
