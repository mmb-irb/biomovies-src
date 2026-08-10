import { Matrix4 } from 'three'
import { TrajectoryFromModelAndCoordinates } from 'molstar/lib/mol-plugin-state/transforms/model'
import globals from '@/globals'
import drawRepresentation from '@/modules/molstar/drawRepresentation'
import { resolveColorSchemeName } from '@/modules/molstar/useRepresentations'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'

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

    const { drawNewRepresentation } = drawRepresentation()
    const { storeNewRepresentation } = structureStorage()
    const { setProperty } = structureSettings()

    // `isProject` (Phase 7c-i-a) mirrors ngl/useComponents.js's own branch: opening a
    // real, existing project (persisted representations) isn't implemented here yet
    // (that's real, separate work -- full parity needs every clip's every
    // representation replayed, not attempted this pass), so that case still falls
    // back to Molstar's own auto "default" preset, same as every prior phase's
    // /molstar-spike testing already relied on. A *new* file (isProject !== 'true',
    // the case Main.vue's dev-only backend flag actually needs -- see the
    // molstar-migration plan) instead draws exactly the one representation real
    // Viewport.vue's own new-project branch draws, with biomovies' own init defaults,
    // registered under the same bootstrap id structureStorage.js's module-level
    // state already reserves for it (globals.representations.first_repr_id, Phase
    // 7b-ii-c-5) -- so it's immediately a real, editable, ref-tracked representation
    // instead of an untracked preset no persisted id points to.
    const loadFileToStage = async (plugin, content, ext, isProject) => {
        const format = FORMAT_BY_EXTENSION[ext] || 'pdb'
        const rawData = await plugin.builders.data.rawData({ data: content, label: ext })
        const trajectory = await plugin.builders.structure.parseTrajectory(rawData, format)

        let structureRef
        if(isProject === 'true') {
            await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default')
            structureRef = plugin.managers.structure.hierarchy.current.structures[0]?.cell.transform.ref
        } else {
            const model = await plugin.builders.structure.createModel(trajectory)
            const structure = await plugin.builders.structure.createStructure(model.ref)
            structureRef = structure.ref
            const initSettings = globals.representations.initSettings
            // initSettings.colorScheme.id ('sstruc') is biomovies' own scheme id, not
            // a Molstar theme name -- needs the Phase 7c-ii-d mapping first, same as
            // any other named scheme (the 'uniform' case bypasses it entirely, same
            // as everywhere else this pattern appears).
            const color = initSettings.colorScheme.id === 'uniform'
                ? initSettings.color
                : resolveColorSchemeName(initSettings.colorScheme.id)
            // globals.representations.initRepresentation.style is 'licorice' --
            // one of the 6 representation types with no confirmed Molstar mapping
            // yet (drawRepresentation.js's MOLSTAR_TYPE_BY_REPR, Phase 2), which
            // would make resolveMolstarType throw here. Substituting 'ball+stick'
            // (the closest confirmed type, per Phase 2's own note that licorice is
            // plausibly a ball-and-stick variant with a small sphere-to-cylinder
            // ratio -- unverified, not attempted here) is a deliberate, documented
            // stopgap so the bootstrap representation exists and is editable at all;
            // real licorice-equivalent fidelity remains Phase 2's own deferred item.
            await drawNewRepresentation(
                plugin,
                structureRef,
                'ball+stick',
                { color },
                null,
                globals.representations.first_repr_id
            )

            // Real Viewport.vue's own new-project branch also seeds
            // structureStorage.js's *separate* keyframe-tracking array
            // (storedRepresentations, keyed by clip id) via storeNewRepresentation --
            // structureStorage.js's own bootstrap module state only covers
            // representations.value, not this array, so skipping this call is why
            // Controls.vue's own getRowKeyframes(first_name) threw "Cannot read
            // properties of undefined (reading 'keyframes')" during this
            // checkpoint's own manual testing: nothing had populated a matching
            // entry for the bootstrap clip.
            //
            // The orientation value stored here (real Viewport.vue's own equivalent
            // is `stage.viewerControls.getOrientation()`, an NGL matrix) is a
            // placeholder identity Matrix4, not a real Molstar-camera-derived one --
            // structureStorage.js's keyframes are still NGL-matrix-shaped everywhere
            // (interpolation, playback) until Phase 7f/7h's real camera-format
            // cutover, and this bootstrap moment has no user-customized orientation
            // to preserve yet anyway (matches NGL's own freshly-reset default at
            // this exact point). setProperty('initOrientation', ...) mirrors the
            // same real-Viewport.vue call for the same reason -- structureSettings.js
            // consumers (e.g. useProjectMigration.js's hasNglCameraOrientation) read
            // this property and shouldn't find it simply absent.
            const kfsTime = [globals.representations.kf_min, globals.representations.kf_gap]
            storeNewRepresentation(globals.representations.first_name, new Matrix4(), kfsTime)
            setProperty('initOrientation', new Matrix4())
        }
        plugin.managers.camera.reset()

        return structureRef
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
