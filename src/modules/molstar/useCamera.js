import useCameraMigration from '@/modules/molstar/useCameraMigration'

// mirrors the spirit of NGL-side camera helpers, but works with Molstar's plain,
// JSON-serializable Camera.Snapshot ({position, target, up, fov, ...}) instead of a
// 4x4 matrix -- see the molstar-migration plan, Phase 5.
export default function useCamera() {

    const { interpolateSnapshots } = useCameraMigration()

    const getCameraSnapshot = (plugin) => {
        return plugin.canvas3d.camera.getSnapshot()
    }

    const setCameraSnapshot = (plugin, snapshot, durationMs = 0) => {
        plugin.canvas3d.requestCameraReset({ snapshot, durationMs })
    }

    return {
        getCameraSnapshot,
        setCameraSnapshot,
        interpolateSnapshots
    }

}
