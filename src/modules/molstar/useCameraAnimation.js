import { PluginStateAnimation } from 'molstar/lib/mol-plugin-state/animation/model'
import { ParamDefinition as PD } from 'molstar/lib/mol-util/param-definition'
import useCamera from '@/modules/molstar/useCamera'

const { interpolateSnapshots } = useCamera()

// modeled directly on Molstar's own built-in camera-spin animation
// (node_modules/molstar/lib/mol-plugin-state/animation/built-in/camera-spin.js) --
// same {name, display, params, initialState, getDuration, apply} shape, but
// interpolates between two keyframe snapshots instead of spinning.
export const KeyframedCameraAnimation = PluginStateAnimation.create({
    name: 'biomovies.keyframed-camera',
    display: { name: 'Keyframed Camera' },
    params: () => ({
        durationInMs: PD.Numeric(2000, { min: 100, max: 60000, step: 100 }),
        snapshotA: PD.Value(null, { isHidden: true }),
        snapshotB: PD.Value(null, { isHidden: true })
    }),
    initialState: () => ({}),
    getDuration: p => ({ kind: 'fixed', durationMs: p.durationInMs }),
    async apply(state, t, ctx) {
        const { snapshotA, snapshotB } = ctx.params
        const phase = t.animation ? t.animation.currentFrame / t.animation.frameCount : 0
        const snapshot = interpolateSnapshots(snapshotA, snapshotB, phase)
        ctx.plugin.canvas3d?.requestCameraReset({ snapshot, durationMs: 0 })
        if(phase >= 1) return { kind: 'finished' }
        return { kind: 'next', state }
    }
})

export default function useCameraAnimation() {

    // plugin.managers.animation.register() is already idempotent by name (logs and
    // no-ops if called twice -- confirmed in
    // node_modules/molstar/lib/mol-plugin-state/manager/animation.js), so no extra
    // guard needed here.
    const registerCameraAnimation = (plugin) => {
        plugin.managers.animation.register(KeyframedCameraAnimation)
    }

    return {
        registerCameraAnimation
    }

}
