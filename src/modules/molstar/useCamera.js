import { Vec3 } from 'molstar/lib/mol-math/linear-algebra'

// mirrors the spirit of NGL-side camera helpers, but works with Molstar's plain,
// JSON-serializable Camera.Snapshot ({position, target, up, fov, ...}) instead of a
// 4x4 matrix -- see the molstar-migration plan, Phase 5.
export default function useCamera() {

    const getCameraSnapshot = (plugin) => {
        return plugin.canvas3d.camera.getSnapshot()
    }

    const setCameraSnapshot = (plugin, snapshot, durationMs = 0) => {
        plugin.canvas3d.requestCameraReset({ snapshot, durationMs })
    }

    // linear interpolation of position/target/up only -- simpler than
    // structureStorage.js's real decompose-matrix lerp/slerp, sufficient to prove the
    // mechanism. Large-angle rotations may look different from a proper slerp.
    const interpolateSnapshots = (a, b, t) => {
        return {
            position: Vec3.lerp(Vec3(), a.position, b.position, t),
            target: Vec3.lerp(Vec3(), a.target, b.target, t),
            up: Vec3.lerp(Vec3(), a.up, b.up, t)
        }
    }

    return {
        getCameraSnapshot,
        setCameraSnapshot,
        interpolateSnapshots
    }

}
