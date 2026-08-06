import { PluginCommands } from 'molstar/lib/mol-plugin/commands'

// mirrors src/modules/ngl/useRepresentations.js's shape, but every function takes the
// representation's own ref directly -- no name-string/regex lookup anywhere.
export default function useRepresentations() {

    const removeRepresentation = async (plugin, ref) => {
        const update = plugin.build()
        update.delete(ref)
        await update.commit()
    }

    const setRepresentationColor = async (plugin, ref, colorThemeName) => {
        // .update() with a plain object REPLACES the whole params object (type/
        // sizeTheme included) rather than merging -- confirmed in
        // node_modules/molstar/lib/mol-state/state/builder.js's update(): only the
        // callback/mutate-the-draft form actually merges with the existing params.
        // Passing a plain object here wiped out `type`, so the representation kept
        // existing in the state tree but had nothing left to render.
        const update = plugin.build()
        update.to(ref).update((old) => { old.colorTheme = { name: colorThemeName, params: {} } })
        await update.commit()
    }

    // `alpha` (0 = fully transparent, 1 = fully opaque) is a common param shared by
    // every representation's geometry -- confirmed in
    // node_modules/molstar/lib/mol-geo/geometry/base.js. An earlier draft of this
    // function instead applied a Transparency overlay transform, which only accepts
    // structure-representation parents and threw "No suitable parent found" when
    // pointed at a measurement's representation (a Shape.Representation3D, not a
    // Molecule.Structure.Representation3D) -- caught during Phase 4 verification.
    // Setting `alpha` directly works uniformly for representations AND measurements.
    const setRepresentationOpacity = async (plugin, ref, value) => {
        const update = plugin.build()
        update.to(ref).update((old) => { old.alpha = value })
        await update.commit()
    }

    const toggleRepresentationVisibility = (plugin, ref) => {
        return PluginCommands.State.ToggleVisibility(plugin, { state: plugin.state.data, ref })
    }

    return {
        removeRepresentation,
        setRepresentationColor,
        setRepresentationOpacity,
        toggleRepresentationVisibility
    }

}
