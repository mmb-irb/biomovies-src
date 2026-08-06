import { KeyframedCameraAnimation } from '@/modules/molstar/useCameraAnimation'

// mirrors src/modules/videos/useRecorder.js's shape, but drives Molstar's own
// animation-manager + animation-loop mechanism the same way the built-in mp4-export
// extension does (node_modules/molstar/lib/extensions/mp4-export/encoder.js's
// encodeMp4Animation: plugin.managers.animation.play(...) then loop.tick() per frame)
// -- proves the real animation-driving mechanism, not just the interpolation math.
// Frame capture uses the plugin-provided getImageDataUri() convenience instead of
// hand-rolling ImagePass.getImageData()'s RuntimeContext plumbing -- see the
// molstar-migration plan, Phase 5, for why that's an acceptable simplification here.
export default function useRecorder() {

    const captureKeyframedFrames = async (plugin, snapshotA, snapshotB, frameCount, durationInMs = 2000) => {
        const loop = plugin.animationLoop
        const dt = durationInMs / frameCount

        loop.stop()
        loop.resetTime(0)

        await plugin.managers.animation.play(KeyframedCameraAnimation, { durationInMs, snapshotA, snapshotB })

        const frames = []
        try {
            for(let i = 0; i <= frameCount; i++) {
                await loop.tick(i * dt, { isSynchronous: true, animation: { currentFrame: i, frameCount }, manualDraw: true, updateControls: true })
                frames.push(await plugin.helpers.viewportScreenshot.getImageDataUri())
            }
        } finally {
            await plugin.managers.animation.stop()
        }

        return frames
    }

    return {
        captureKeyframedFrames
    }

}
