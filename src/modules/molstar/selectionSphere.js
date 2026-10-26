// The sphere around some atoms, for the frameSelection command (commands/cameraCommands.js): its centre and radius,
// worked out with the helper of Mol*'s own boundaries (mol-math/geometry/boundary-helper.js), as its focus on a selection
// does. On a trajectory, the atoms where they are in a given frame (the one a keyframe shows), so that the same script
// frames the same atoms whatever frame the stage shows meanwhile; else where they are.
import { QueryContext, StructureSelection, Unit } from 'molstar/lib/mol-model/structure'
import { BoundaryHelper } from 'molstar/lib/mol-math/geometry/boundary-helper'
import { Vec3 } from 'molstar/lib/mol-math/linear-algebra'
import { Task } from 'molstar/lib/mol-task'
import useSelections from '@/modules/molstar/useSelections'

// `selection`: a keyword id or custom text (useSelections.js checkSelection, which throws a SelectionError naming it when
// it matches no atoms); `trajectory` (a Mol* Trajectory) and `frame` (0-based), or null. { center: [x, y, z], radius,
// atoms }
export const selectionSphere = async (plugin, structureRef, selection, { trajectory = null, frame = null } = {}) => {
    const { checkSelection, resolveRepresentationSelection } = useSelections()
    const atoms = checkSelection(plugin, structureRef, selection)
    const structure = plugin.state.data.cells.get(structureRef)?.obj?.data
    if(!structure) throw new Error('The structure is not loaded yet.')
    const selected = StructureSelection.unionStructure(resolveRepresentationSelection(selection).query(new QueryContext(structure)))

    // the frame's coordinates, indexed as the structure's atoms (the same topology)
    let conformation = null
    if(trajectory && frame !== null) {
        const index = Math.max(0, Math.min(frame, trajectory.frameCount - 1))
        const model = await Task.resolveInContext(trajectory.getFrameAtIndex(index))
        conformation = model.atomicConformation
    }
    const p = Vec3()
    const position = (unit, element) => {
        if(!conformation) return unit.conformation.position(element, p)
        Vec3.set(p, conformation.x[element], conformation.y[element], conformation.z[element])
        if(!unit.conformation.operator.isIdentity) Vec3.transformMat4(p, p, unit.conformation.operator.matrix)
        return p
    }
    const eachPosition = (fn) => {
        for(const unit of selected.units) {
            if(!Unit.isAtomic(unit)) continue
            const { elements } = unit
            for(let i = 0; i < elements.length; i++) fn(position(unit, elements[i]))
        }
    }

    const helper = new BoundaryHelper('98')
    helper.reset()
    eachPosition(q => helper.includePosition(q))
    helper.finishedIncludeStep()
    eachPosition(q => helper.radiusPosition(q))
    const sphere = helper.getSphere()
    return { center: [sphere.center[0], sphere.center[1], sphere.center[2]], radius: sphere.radius, atoms }
}
