import { Vector3, Quaternion, Matrix4 } from 'three'
import matrixUtils from '@/modules/utils/matrix'

// the vertical field of view the stage is drawn with (every stored camera is applied with it, matrixToSnapshot); the
// editor's commands work out the distance that fits atoms in the frame with it (commands/cameraMath.js)
export const NGL_DEFAULT_FOV_DEG = 40

// Note: this module's other functions are documented as one-way-for-now (matrix
// -> snapshot only) because real project save/load under the Molstar backend
// isn't wired yet. snapshotToMatrix below is the one real exception, needed
// because keyframe *orientation* specifically isn't an isolated, Molstar-only
// concern the way a custom selection or a display label is -- Timeline.vue's own
// playback (structureStorage.js's getFrameOrientation/decomposeMatrix4) runs
// unconditionally for every keyframe regardless of which viewport is active, so
// a keyframe saved while the Molstar dev flag is on has to stay something NGL's
// own always-running playback can decompose, not just something Molstar itself
// can read back later.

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

    const { decomposeMatrix4, composeMatrix4 } = matrixUtils()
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

    // The real exception to this module's own one-way (matrix -> snapshot only)
    // posture -- see the file-level comment above for why. Exact inverse of
    // matrixToSnapshot: snapshotToOrientationParams recovers {translation,
    // rotation, distance}, then composeMatrix4 rebuilds a live Matrix4 the same
    // way NGL's own stage.viewerControls.getOrientation() would have produced
    // one -- uniform scale across all three axes, matching matrixToSnapshot's
    // own `distance: scale.z` read (NGL's real orientation matrices only ever
    // carry a uniform scale here, one camera-distance value, not three
    // independent ones, confirmed by decomposeMatrix4's only other real caller,
    // structureStorage.js's getFrameOrientation, which itself only ever reads
    // `.z`). Returns a genuine Matrix4 instance, not a plain object -- exactly
    // what NGL's own saveOrientation call sites already pass into
    // setKeyframeOrientation, so a keyframe saved this way is decompose()-able
    // by structureStorage.js's own getFrameOrientation with no special-casing on
    // its end at all.
    const snapshotToMatrix = (snapshot) => {
        const { translation, rotation, distance } = snapshotToOrientationParams(snapshot)
        return composeMatrix4(translation, rotation, new Vector3(distance, distance, distance))
    }

    // KFActions.vue's own per-axis rotate/translate sliders: faithful ports of
    // NGL's own ViewerControls.prototype.spin/translate (node_modules/ngl/dist/
    // ngl.esm.js:57314-57359), re-derived to operate on the same
    // {translation, rotation, distance} triple this module already decomposes
    // orientations into, instead of NGL's own three.js rotationGroup/
    // translationGroup objects.
    //
    // NGL's spin(axis, angle) pre-transforms `axis` by the CURRENT rotation's
    // own inverse before calling Object3D.rotateOnAxis (a LOCAL-space rotate,
    // post-multiplying the object's quaternion) -- algebraically, rotating a
    // world-space axis into local space first and then post-multiplying is
    // exactly equivalent to pre-multiplying the *un*transformed axis in world
    // space instead (conjugation: R * axisAngle(R⁻¹v, θ) = axisAngle(v, θ) * R
    // for any rotation R). So the net effect is a plain world-space rotation,
    // pre-multiplied onto the current orientation -- reproduced directly here
    // with no need to round-trip through a local-space transform at all.
    const spinSnapshot = (snapshot, axis, angle) => {
        const { translation, rotation, distance } = snapshotToOrientationParams(snapshot)
        const delta = new Quaternion().setFromAxisAngle(new Vector3(...axis), angle)
        const newRotation = delta.multiply(rotation)
        return orientationParamsToSnapshot({ translation, rotation: newRotation, distance }, { fov: snapshot.fov, mode: snapshot.mode })
    }

    // NGL's translate(vector) adds `vector` directly to translationGroup's own
    // position with no basis transform -- a plain world-space add, mirrored
    // the same way here onto the decomposed `translation`.
    const translateSnapshot = (snapshot, vector) => {
        const { translation, rotation, distance } = snapshotToOrientationParams(snapshot)
        const newTranslation = translation.clone().add(new Vector3(...vector))
        return orientationParamsToSnapshot({ translation: newTranslation, rotation, distance }, { fov: snapshot.fov, mode: snapshot.mode })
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
        snapshotToMatrix,
        orientationParamsToSnapshot,
        snapshotToOrientationParams,
        interpolateSnapshots,
        spinSnapshot,
        translateSnapshot
    }

}
