// The model of a trajectory frame on the stage, between frames too (roadmap item 49, smooth trajectories). Mol* 5.6
// declares an 'interpolate' frame type (mol-model/structure/trajectory.d.ts) but no trajectory does it, and its
// ModelFromTrajectory rounds the frame it is given. This transform does what ModelFromTrajectory does for a whole frame
// (the trajectory's own model, the same object) and, for a frame with a fraction (10.25: a smoothed clip,
// timeline/trajectoryFrames.js fitFramePosition), the model of the frame before it with each atom `fraction` of the
// way to the next frame's place (timeline/frameBlend.js). Every model of biomovies is made with it
// (molstar/useComponents.js createFrameModel), so that a clip's `modelIndex` can be a fraction; nothing else changes
// (the frame numbers and counts the app shows stay whole).
import { StateTransformer } from 'molstar/lib/mol-state'
import { PluginStateObject as SO } from 'molstar/lib/mol-plugin-state/objects'
import { ParamDefinition as PD } from 'molstar/lib/mol-util/param-definition'
import { Task } from 'molstar/lib/mol-task'
import { CustomProperties } from 'molstar/lib/mol-model/custom-property'
import { UUID } from 'molstar/lib/mol-util/uuid'
import { framePart, blendCoordinates } from '@/modules/timeline/frameBlend'

const Transform = StateTransformer.builderFactory('biomovies')

// The model of frame `index` with its atoms `fraction` of the way to frame `next`'s: its topology shared (the static
// data: bonds from the file, indices), its coordinates new (an id of their own, so that Mol* does not take the bonds it
// computed for other coordinates), its coordinate-dependent caches empty (the centre, the radii: the dynamic data), as
// Mol* makes the models of a trajectory (mol-model/structure/model/model.js _trajectoryFromModelAndCoordinates).
const blendedModel = (model, next, fraction) => {
    const a = model.atomicConformation
    const b = next.atomicConformation
    const atomicConformation = {
        ...a,
        id: UUID.create22(),
        x: blendCoordinates(a.x, b.x, fraction),
        y: blendCoordinates(a.y, b.y, fraction),
        z: blendCoordinates(a.z, b.z, fraction)
    }
    const dynamic = Object.create(null)
    // its place in the trajectory (Model.TrajectoryInfo): the frame before it
    for(const key of Object.keys(model._dynamicPropertyData || {})) if(/trajectory/i.test(key)) dynamic[key] = model._dynamicPropertyData[key]
    return {
        ...model,
        id: UUID.create22(),
        atomicConformation,
        customProperties: new CustomProperties(),
        _staticPropertyData: Object.assign(Object.create(null), model._staticPropertyData),
        _dynamicPropertyData: dynamic
    }
}

export const FrameModelFromTrajectory = Transform({
    name: 'frame-model-from-trajectory',
    display: { name: 'Molecular Model', description: 'The model of a trajectory frame, or of a place between two frames.' },
    from: SO.Molecule.Trajectory,
    to: SO.Molecule.Model,
    // 0-based; a fraction: between two frames
    params: { modelIndex: PD.Numeric(0, { min: 0 }, { description: 'Frame (0-based); a fraction places the atoms between two frames' }) }
})({
    isApplicable: a => a.data.frameCount > 0,
    apply({ a, params }) {
        return Task.create('Model from Trajectory', async (ctx) => {
            const count = a.data.frameCount
            const { index, fraction } = framePart(params.modelIndex, count)
            const model = await Task.resolveInContext(a.data.getFrameAtIndex(index), ctx)
            const description = count === 1 ? undefined : `of ${count}`
            if(!fraction) return new SO.Molecule.Model(model, { label: `Model ${index + 1}`, description })
            const next = await Task.resolveInContext(a.data.getFrameAtIndex(index + 1), ctx)
            return new SO.Molecule.Model(blendedModel(model, next, fraction), { label: `Model ${index + 1 + fraction}`, description })
        })
    },
    dispose({ b }) {
        b?.data.customProperties.dispose()
    }
})
