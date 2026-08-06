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

    return {
        loadFileToStage
    }

}
