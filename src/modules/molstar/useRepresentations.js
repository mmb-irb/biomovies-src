import { PluginCommands } from 'molstar/lib/mol-plugin/commands'
import { Color } from 'molstar/lib/mol-util/color'

// Biomovies passes color as a single polymorphic string, mirroring NGL's own
// long-standing convention (ngl/drawRepresentation.js's `color` prop, fed by
// commonRepresentations.js's `(colorScheme.id === 'uniform') ? color : colorScheme.id`)
// -- either a literal hex value ('#rrggbb', biomovies' own uniform color picker) or a
// named color scheme ('sstruc'/'secondary-structure', etc). Molstar has no single-
// string equivalent: a literal value must resolve to its 'uniform' theme with the
// value as a *separate* params field (node_modules/molstar/lib/mol-theme/color/
// uniform.js) -- confirmed real, not hypothetical, during Phase 7c-ii-a manual
// testing (a hex `color` silently fell back to the representation's default theme,
// since it was being looked up as an unrecognized theme *name*, not applied as a
// value). Exported so drawRepresentation.js's creation path can use the same mapping.
export const resolveColorTheme = (color) => (
    color?.startsWith('#')
        ? { name: 'uniform', params: { value: Color.fromHexStyle(color) } }
        : { name: color, params: {} }
)

// mirrors src/modules/ngl/useRepresentations.js's shape, but every function takes the
// representation's own ref directly -- no name-string/regex lookup anywhere.
export default function useRepresentations() {

    const removeRepresentation = async (plugin, ref) => {
        const update = plugin.build()
        update.delete(ref)
        await update.commit()
    }

    const setRepresentationColor = async (plugin, ref, color) => {
        // .update() with a plain object REPLACES the whole params object (type/
        // sizeTheme included) rather than merging -- confirmed in
        // node_modules/molstar/lib/mol-state/state/builder.js's update(): only the
        // callback/mutate-the-draft form actually merges with the existing params.
        // Passing a plain object here wiped out `type`, so the representation kept
        // existing in the state tree but had nothing left to render.
        const update = plugin.build()
        update.to(ref).update((old) => { old.colorTheme = resolveColorTheme(color) })
        await update.commit()
    }

    // `alpha` (0 = fully transparent, 1 = fully opaque) is a common param shared by
    // every representation's geometry -- confirmed in
    // node_modules/molstar/lib/mol-geo/geometry/base.js. An earlier draft of this
    // function instead applied a Transparency overlay transform, which only accepts
    // structure-representation parents and threw "No suitable parent found" when
    // pointed at a measurement's representation (a Shape.Representation3D, not a
    // Molecule.Structure.Representation3D) -- caught during Phase 4 verification.
    //
    // Where `alpha` actually lives differs by transform, though -- caught during
    // Phase 7c-ii-a manual testing (a plain structure representation's opacity
    // silently had no effect). A measurement's transform (StructureSelectionsDistance3D/
    // Angle3D/Label3D, node_modules/molstar/lib/mol-plugin-state/transforms/
    // representation.js) has a FLAT params object -- geometry Common params
    // (including alpha) sit top-level, so `old.alpha = value` really does work there.
    // A plain representation's transform (StructureRepresentation3D) instead has
    // `{type: {name, params}, colorTheme, sizeTheme}` -- only `type.params` is ever
    // read by its own apply()/update() (confirmed by reading both in full), so a
    // top-level `old.alpha` on that shape is just an unread, inert field. `old.type`
    // reliably discriminates the two (only structure representations have it -- no
    // distance/angle/label param set defines a `type` field) without needing to ask
    // the plugin what kind of transform `ref` points to.
    const setRepresentationOpacity = async (plugin, ref, value) => {
        const update = plugin.build()
        update.to(ref).update((old) => {
            if(old.type) old.type.params.alpha = value
            else old.alpha = value
        })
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
