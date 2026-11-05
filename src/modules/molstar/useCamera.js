import useCameraMigration from '@/modules/molstar/useCameraMigration'

// mirrors the spirit of NGL-side camera helpers, but works with Molstar's plain,
// JSON-serializable Camera.Snapshot ({position, target, up, fov, ...}) instead of a
// 4x4 matrix -- see the molstar-migration plan, Phase 5.

// The one snapshot still waiting for something visible to be committed (see
// setCameraSnapshot). Module-level, not per useCamera() call, because every caller
// builds its own instance and "latest wins" has to hold across all of them: a stale
// pose must never be applied over a newer one.
let pendingSubscription = null
let pendingRequest = null

// Whether anything the camera could frame is actually committed AND visible right now.
// Deliberately NOT `canvas3d.boundingSphereVisible.radius`: Canvas3D exposes that (and
// `boundingSphere`) as a plain property evaluated ONCE at creation, i.e. the scene's
// shared, lazily-recomputed Sphere3D object, which is only refreshed when Molstar's own
// internals happen to call the scene getter (a commit, a reset). Reading it from outside
// gives a stale value -- usually 0 -- so a check on it holds camera snapshots back
// forever and the camera stops following the timeline. `getRenderObjects()` walks the
// live scene instead, with exactly the conditions `calculateBoundingSphere` itself uses.
const hasVisibleGeometry = (canvas3d) => canvas3d.getRenderObjects().some(ro =>
    ro.state.visible && ro.values.drawCount.ref.value > 0 && ro.values.boundingSphere.ref.value.radius > 0)

// The snapshot held back, requested now if there is something to frame (true then). The held snapshot waits for a
// draw of the stage, and the export stops the render loop (videos/useExport.js): its first frame, drawn while the
// clips at time 0 were still being added to the stage, kept the camera the stage had before the export.
export const applyPendingCamera = (canvas3d) => {
    if(!pendingSubscription || !hasVisibleGeometry(canvas3d)) return false
    pendingSubscription.unsubscribe()
    pendingSubscription = null
    canvas3d.requestCameraReset(pendingRequest)
    pendingRequest = null
    return true
}

export default function useCamera() {

    const { interpolateSnapshots } = useCameraMigration()

    const getCameraSnapshot = (plugin) => {
        return plugin.canvas3d.camera.getSnapshot()
    }

    const setCameraSnapshot = (plugin, snapshot, durationMs = 0) => {
        const canvas3d = plugin.canvas3d
        pendingSubscription?.unsubscribe()
        pendingSubscription = null
        pendingRequest = null

        // `requestCameraReset` is only a request, resolved on the render loop's next
        // tick, and `resolveCameraReset` (canvas3d.js) applies the snapshot only
        // `if (radius > 0)` of the VISIBLE bounding sphere -- when nothing visible has
        // been committed yet it clears the pending snapshot anyway and silently drops
        // it (see hasVisibleGeometry for why that is not read off Canvas3D directly). That is exactly the situation right after a project opens, while its
        // representations are still being committed, so hold the snapshot back until
        // there is something to frame.
        if(hasVisibleGeometry(canvas3d)) {
            canvas3d.requestCameraReset({ snapshot, durationMs })
            return
        }
        // didDraw is a BehaviorSubject: it calls back synchronously with its current
        // value on subscribe, which the visibility check below simply skips over.
        const sub = canvas3d.didDraw.subscribe(() => {
            if(!hasVisibleGeometry(canvas3d)) return
            sub.unsubscribe()
            if(pendingSubscription === sub) {
                pendingSubscription = null
                pendingRequest = null
            }
            canvas3d.requestCameraReset({ snapshot, durationMs })
        })
        pendingSubscription = sub
        pendingRequest = { snapshot, durationMs }
    }

    // `plugin.managers.camera.focusLoci` (Center in representation, Center atom) frames the camera on
    // a small selection and, through Camera.getFocus, sets `camera.state.radius` to that tiny size --
    // and the radius is what Molstar derives BOTH clip planes and the fog from (camera.js updateClip:
    // near = distance - radius, far = distance + radius, fog relative to the same radius). So after
    // centring on e.g. one residue everything nearer or farther than a few angstroms is clipped or
    // washed out, and stays so until something resets the radius (a camera-snapshot apply, i.e. any
    // timeline tick -- which is why the look depended on whether you toggled something after
    // zooming). Call this once the focus animation has finished (the transition interpolates the
    // radius, so setting it earlier would just be animated back) to show the whole scene again.
    const restoreFullClipping = (plugin) => {
        const camera = plugin.canvas3d?.camera
        if(camera) camera.setState({ radius: camera.state.radiusMax }, 0)
    }

    return {
        getCameraSnapshot,
        setCameraSnapshot,
        restoreFullClipping,
        interpolateSnapshots
    }

}
