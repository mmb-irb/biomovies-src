// mirrors src/modules/structure/useMeasurements.js's shape, but each function takes/
// returns refs directly -- same ref-based identity pattern as Phase 2's
// drawRepresentation.js. addDistance/addAngle/addLabel all take raw
// StructureElement.Loci (from click-picks), confirmed in
// node_modules/molstar/lib/mol-plugin-state/manager/structure/measurement.js.
export default function useMeasurements() {

    const createDistance = async (plugin, lociA, lociB, options) => {
        const result = await plugin.managers.structure.measurement.addDistance(lociA, lociB, options)
        if(!result) throw new Error('Failed to create distance measurement')
        return result.representation.ref
    }

    const createAngle = async (plugin, lociA, lociB, lociC, options) => {
        const result = await plugin.managers.structure.measurement.addAngle(lociA, lociB, lociC, options)
        if(!result) throw new Error('Failed to create angle measurement')
        return result.representation.ref
    }

    const createLabel = async (plugin, loci, options) => {
        const result = await plugin.managers.structure.measurement.addLabel(loci, options)
        if(!result) throw new Error('Failed to create label')
        return result.representation.ref
    }

    // no dedicated remove() exists on StructureMeasurementManager -- removal is the
    // same generic state-tree delete used for representations (see
    // useRepresentations.js's removeRepresentation, which this could reuse directly).
    const removeMeasurement = async (plugin, ref) => {
        const update = plugin.build()
        update.delete(ref)
        await update.commit()
    }

    return {
        createDistance,
        createAngle,
        createLabel,
        removeMeasurement
    }

}
