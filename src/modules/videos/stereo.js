// Stereoscopic (3D) videos (roadmap item 11). Pure: Mol*'s linear algebra only, no Vue, no stage, so it can be checked on
// its own (node).
//
// Each frame is rendered twice by the export's image pass (useExport.js), once per eye, and the two images are put
// together in one of the usual 3D layouts:
// - side by side, half width: each eye squeezed to half the width of a normal frame (3D TVs, VR headsets);
// - side by side, full width: each eye at full size, the frame twice as wide;
// - top and bottom, half height: each eye squeezed to half the height;
// - anaglyph: both eyes mixed into one image for red / cyan glasses (any screen).
// The squeezed layouts render each eye directly at its squeezed size, with the projection of the full frame (the
// "anamorphic" squeeze), so they cost no more than a normal frame; side by side full width and anaglyph cost two.
//
// Mol*'s own stereo camera (mol-canvas3d/camera/stereo.js) is not used: its default eye separation (0.062) is far too
// small for structures tens of Å across, it moves the eyes along the world's x axis rather than the camera's, and its
// side by side image gives each eye a narrower view instead of the whole frame squeezed. The eyes here are worked out
// from the camera of each frame:
// - the screen plane (no parallax) is at the camera's target, moved towards or away from the camera by `screenPlane`
//   (-1 to 1, a fraction of the scene radius): what is in front of it comes out of the screen, what is behind goes in;
// - perspective: the eyes are `depth` × STEREO_RATIO × (distance to the screen plane) apart, along the camera's right
//   axis, with an off-axis frustum each (no toe-in, so no vertical parallax), as three.js / Mol* do;
// - orthographic: moving the eyes gives no parallax, so the view turns by ± half of `depth` × STEREO_RATIO radians about
//   the vertical axis through the centre of the screen plane.
import { Mat4, Vec3 } from 'molstar/lib/mol-math/linear-algebra'

export const STEREO_LAYOUTS = [
    { id: 'off', label: 'Off', suffix: '' },
    { id: 'sbs-half', label: 'Side by side, half width (3D TVs, VR headsets)', suffix: '_3D-SBS-half' },
    { id: 'sbs-full', label: 'Side by side, full width (frame twice as wide)', suffix: '_3D-SBS-full' },
    { id: 'tb-half', label: 'Top and bottom, half height', suffix: '_3D-TB-half' },
    { id: 'anaglyph', label: 'Anaglyph (red / cyan glasses)', suffix: '_3D-anaglyph' }
]

// eye separation per unit of distance to the screen plane, at depth 1: about 1 % of the frame width of parallax for a
// structure that fills the view (more or less, with the depth setting)
export const STEREO_RATIO = 1 / 20
export const STEREO_DEFAULTS = { layout: 'off', depth: 1, screenPlane: 0 }
export const DEPTH_RANGE = { min: 0.25, max: 2.5, step: 0.05 }
export const SCREEN_PLANE_RANGE = { min: -1, max: 1, step: 0.05 }

export const isStereo = (stereo) => !!stereo && !!stereo.layout && stereo.layout !== 'off'

// the output frame and the eyes for a layout, from the normal frame size W x H (even numbers):
// { width, height } of the output, { width, height } of each eye's render, where each eye goes, `squeeze` (how the
// output scales a normal frame in x and y, for the captions) and `aspectFactor` (the projection of the full frame on the
// eye's render: its aspect over the frame's)
export const stereoGeometry = (layout, W, H) => {
    const half = (v) => Math.floor(v / 2)
    switch(layout) {
        case 'sbs-half': return { width: W, height: H, eye: { width: half(W), height: H }, at: { left: [0, 0], right: [half(W), 0] }, squeeze: [0.5, 1], aspectFactor: 0.5 }
        case 'sbs-full': return { width: 2 * W, height: H, eye: { width: W, height: H }, at: { left: [0, 0], right: [W, 0] }, squeeze: [1, 1], aspectFactor: 1 }
        case 'tb-half': return { width: W, height: H, eye: { width: W, height: half(H) }, at: { left: [0, 0], right: [0, half(H)] }, squeeze: [1, 0.5], aspectFactor: 2 }
        case 'anaglyph': return { width: W, height: H, eye: { width: W, height: H }, at: null, squeeze: [1, 1], aspectFactor: 1 }
        default: return { width: W, height: H, eye: { width: W, height: H }, at: null, squeeze: [1, 1], aspectFactor: 1 }
    }
}

const tmpT1 = Mat4()
const tmpR = Mat4()
const tmpT2 = Mat4()
const tmpM = Mat4()
const yAxis = Vec3.create(0, 1, 0)

// Turns a Mol* camera that has just been updated for the frame (Camera.update: view, projection) into one eye's camera.
// `eye`: 'left' | 'right'; `depth`, `screenPlane` as above; `aspectFactor` from stereoGeometry.
export const applyEye = (camera, { eye, depth = STEREO_DEFAULTS.depth, screenPlane = STEREO_DEFAULTS.screenPlane, aspectFactor = 1 }) => {
    const sign = eye === 'left' ? -1 : 1
    const view = camera.view
    const projection = camera.projection
    if(aspectFactor !== 1) projection[0] *= aspectFactor
    const distance = Vec3.distance(camera.state.position, camera.state.target)
    const radius = camera.state.radius > 0 ? camera.state.radius : distance / 2
    // distance from the camera to the screen plane, kept just beyond the near plane
    const screen = Math.max(distance + screenPlane * radius * 0.8, (camera.near || 0) * 1.05, 1e-3)
    if(camera.state.mode === 'orthographic') {
        const angle = -sign * depth * STEREO_RATIO / 2
        Mat4.fromTranslation(tmpT1, Vec3.create(0, 0, -screen))
        Mat4.fromRotation(tmpR, angle, yAxis)
        Mat4.fromTranslation(tmpT2, Vec3.create(0, 0, screen))
        Mat4.mul(tmpM, tmpT1, tmpR)
        Mat4.mul(tmpM, tmpM, tmpT2)
        Mat4.mul(view, tmpM, view)
    } else {
        const separation = depth * STEREO_RATIO * screen
        // the eye `sign` × separation / 2 along the camera's right axis: the scene moves the other way in view space
        view[12] -= sign * separation / 2
        // off-axis frustum: the centre of the screen plane stays in the middle of the image for both eyes
        projection[8] -= sign * projection[0] * separation / (2 * screen)
        camera.isAsymmetricProjection = true
    }
    Mat4.mul(camera.projectionView, projection, view)
    Mat4.invert(camera.inverseProjectionView, camera.projectionView)
    // what Camera.update compares with next time: the next update sees a change and rebuilds every matrix
    if(camera.prevView) Mat4.copy(camera.prevView, view)
    if(camera.prevProjection) Mat4.copy(camera.prevProjection, projection)
    return camera
}

// back to a normal camera after the eyes (the image pass keeps its camera between frames and exports)
export const resetEye = (camera) => {
    camera.isAsymmetricProjection = false
    if(camera.prevView) Mat4.setZero(camera.prevView)
    if(camera.prevProjection) Mat4.setZero(camera.prevProjection)
}

// Dubois' least-squares red / cyan matrices (E. Dubois, "A projection method to generate anaglyph stereo images", 2001;
// the rows give red, green and blue of the result from the left and the right eye's red, green and blue)
const DUBOIS_LEFT = [
    0.456, 0.500, 0.176,
    -0.040, -0.038, -0.016,
    -0.015, -0.021, -0.005
]
const DUBOIS_RIGHT = [
    -0.043, -0.088, -0.002,
    0.378, 0.734, -0.018,
    -0.072, -0.113, 1.226
]

const byte = (v) => v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v)

// mixes two RGBA images of the same size (Uint8Array / Uint8ClampedArray) into `out` (alpha opaque)
export const anaglyph = (left, right, out) => {
    const L = DUBOIS_LEFT
    const R = DUBOIS_RIGHT
    for(let i = 0; i < out.length; i += 4) {
        const lr = left[i], lg = left[i + 1], lb = left[i + 2]
        const rr = right[i], rg = right[i + 1], rb = right[i + 2]
        out[i] = byte(L[0] * lr + L[1] * lg + L[2] * lb + R[0] * rr + R[1] * rg + R[2] * rb)
        out[i + 1] = byte(L[3] * lr + L[4] * lg + L[5] * lb + R[3] * rr + R[4] * rg + R[5] * rb)
        out[i + 2] = byte(L[6] * lr + L[7] * lg + L[8] * lb + R[6] * rr + R[7] * rg + R[8] * rb)
        out[i + 3] = 255
    }
    return out
}
