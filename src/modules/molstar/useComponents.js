import { TrajectoryFromModelAndCoordinates } from 'molstar/lib/mol-plugin-state/transforms/model'

// Real Viewport.vue derives `ext` from the file's own extension and hands it straight
// to NGL. Molstar's parseTrajectory wants its own format ids instead, which don't all
// match 1:1 (its 'mmcif' provider handles cif/mmcif/mcif itself) -- confirmed against
// node_modules/molstar/lib/mol-plugin-state/formats/trajectory.js.
const FORMAT_BY_EXTENSION = {
    pdb: 'pdb',
    ent: 'pdb',
    cif: 'mmcif',
    mcif: 'mmcif',
    mmcif: 'mmcif'
}

// real Viewport.vue's own settings.trajectory_equivalences normalizes 'netcdf'/'nc' to
// NGL's 'nc' id -- Molstar's own coordinates registry (coordinates.js) registers the
// same format under 'nctraj' instead.
const COORDINATES_FORMAT_BY_EXTENSION = {
    xtc: 'xtc',
    dcd: 'dcd',
    trr: 'trr',
    netcdf: 'nctraj',
    nc: 'nctraj',
    nctraj: 'nctraj'
}

// Stage interactions -- mirrors src/modules/ngl/useComponents.js's shape
export default function useComponents() {

    const loadFileToStage = async (plugin, content, ext) => {
        const format = FORMAT_BY_EXTENSION[ext] || 'pdb'
        const rawData = await plugin.builders.data.rawData({ data: content, label: ext })
        const trajectory = await plugin.builders.structure.parseTrajectory(rawData, format)
        await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default')
        plugin.managers.camera.reset()

        // structure ref, needed by drawRepresentation.js/useRepresentations.js to
        // attach new representations -- this ref IS the identity Phase 2 builds on.
        const structure = plugin.managers.structure.hierarchy.current.structures[0]
        return structure?.cell.transform.ref
    }

    // separate from loadFileToStage since it needs createModel (exposing model.ref)
    // instead of applyPreset -- see molstar-migration plan, Phase 6, and Molstar's
    // own reference Viewer.loadTrajectory() (node_modules/molstar/lib/apps/viewer/
    // app.js:398-430), which this mirrors almost verbatim.
    const loadTrajectoryToStage = async (plugin, structureContent, structureExt, coordinatesContent, coordinatesExt) => {
        const structureFormat = FORMAT_BY_EXTENSION[structureExt] || 'pdb'
        const structureData = await plugin.builders.data.rawData({ data: structureContent, label: structureExt })
        const structureTrajectory = await plugin.builders.structure.parseTrajectory(structureData, structureFormat)
        const model = await plugin.builders.structure.createModel(structureTrajectory)

        const coordinatesFormat = COORDINATES_FORMAT_BY_EXTENSION[coordinatesExt]
        if(!coordinatesFormat) throw new Error(`"${coordinatesExt}" has no confirmed Molstar coordinates format yet (see molstar-migration plan, Phase 6)`)
        const coordinatesData = await plugin.builders.data.rawData({ data: coordinatesContent, label: coordinatesExt })
        const coordinatesProvider = plugin.dataFormats.get(coordinatesFormat)
        const coords = await coordinatesProvider.parse(plugin, coordinatesData)

        // .commit() called directly on .apply()'s return (not the root builder)
        // yields "a selector to this node" per builder.js's own comment -- matches
        // Molstar's reference Viewer.loadTrajectory() call shape exactly.
        const trajectory = await plugin.build().toRoot().apply(TrajectoryFromModelAndCoordinates, {
            modelRef: model.ref,
            coordinatesRef: coords.ref
        }, { dependsOn: [model.ref, coords.ref] }).commit()

        await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default')
        plugin.managers.camera.reset()

        return trajectory
    }

    return {
        loadFileToStage,
        loadTrajectoryToStage
    }

}
