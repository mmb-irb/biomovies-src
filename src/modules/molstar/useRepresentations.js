import { PluginCommands } from 'molstar/lib/mol-plugin/commands'
import { Color } from 'molstar/lib/mol-util/color'
import { createStructureRepresentationParams } from 'molstar/lib/mol-plugin-state/helpers/structure-representation-params'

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
//
// Real bug found by the user's own manual testing: the "Element" scheme
// (COLOR_SCHEME_BY_ID's own 'element' -> 'element-symbol' below) showed
// carbon atoms colored by chain (green/orange/...) instead of the expected
// neutral grey. Root cause: Molstar's own 'element-symbol' theme
// (mol-theme/color/element-symbol.js) special-cases carbon through a
// separate `carbonColor` sub-theme, defaulting to 'chain-id' when not given
// explicit params -- every other element already comes from the theme's own
// built-in per-element table (N blue, O red, S yellow, ...), only carbon
// was following chain color instead of that same table's own grey (Jmol's
// convention, 0x909090). Overriding `carbonColor` to the theme's own
// 'element-symbol' sub-option (not a separate hardcoded grey) reuses that
// exact built-in value instead of guessing a new constant.
export const resolveColorTheme = (color) => {
    if(color?.startsWith('#')) return { name: 'uniform', params: { value: Color.fromHexStyle(color) } }
    if(color === 'element-symbol') return { name: color, params: { carbonColor: { name: 'element-symbol', params: {} } } }
    return { name: color, params: {} }
}

// Phase 7c-ii-d: biomovies' own persisted colorScheme.id values (globals.js's
// 12-entry list, NGL-style names) -> the matching Molstar color theme *name*, i.e.
// the layer one below resolveColorTheme -- callers translate a biomovies scheme id
// to a Molstar name here first, then feed that name into resolveColorTheme/
// drawNewRepresentation/setRepresentationColor exactly as any other theme name.
// `uniform` isn't listed -- it's handled by resolveColorTheme's own hex-literal path
// instead (biomovies pairs colorScheme:'uniform' with a separate hex `color` field,
// same convention as the NGL side).
//
// 10 of the other 11 have a confirmed 1:1 match, verified by reading each candidate
// Molstar theme's own description (node_modules/molstar/lib/mol-theme/color/*.js) to
// confirm real semantic equivalence rather than guessing from the name alone -- e.g.
// 'atom-id' colors by `label_atom_id` (the atom *name*, like "CA"/"N"), a different
// concept from NGL's "atomindex" (a raw sequential atom serial number), so it's
// deliberately NOT mapped to atomindex despite the superficially similar name.
//
// Phase 7c-iii-a: found the real match for 'atomindex' while following up on the
// user's own manual testing -- `element-index`'s own description ("Gives every
// element (atom or coarse sphere/gaussian) a unique color based on the position
// (index) of the element in the list of elements in the structure",
// node_modules/molstar/lib/mol-theme/color/element-index.js) is exactly NGL's
// "atomindex" concept (a rainbow gradient keyed by raw sequential atom position),
// unlike 'atom-id' above. `random` still has no equivalent anywhere in Molstar's
// built-in color-theme registry (confirmed again this pass by grepping every file
// under mol-theme/color/ for "random") -- left unmapped, matching
// MOLSTAR_TYPE_BY_REPR/KEYWORD_TO_QUERY's own established discipline elsewhere in
// this migration. DynamicRepresentation.vue's own color dropdown filters 'random'
// out of its options while the Molstar backend is active, rather than letting the
// user pick an option this function would just throw on.
const COLOR_SCHEME_BY_ID = {
    atomindex: 'element-index',
    bfactor: 'uncertainty', // theme's own description explicitly names B-factor as one of its data sources
    chainid: 'chain-id',
    chainindex: 'unit-index',
    element: 'element-symbol',
    hydrophobicity: 'hydrophobicity',
    modelindex: 'model-index',
    residueindex: 'sequence-id',
    resname: 'residue-name',
    sstruc: 'secondary-structure'
}

export const resolveColorSchemeName = (schemeId) => {
    const molstarName = COLOR_SCHEME_BY_ID[schemeId]
    if(!molstarName) throw new Error(`"${schemeId}" has no confirmed Molstar color theme equivalent yet (see molstar-migration plan, Phase 7c-ii-d)`)
    return molstarName
}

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

    // The "radius" multiplier lives on the representation's *sizeTheme*, not its
    // type params -- confirmed by reading StructureRepresentation3D's params shape
    // (`{type, colorTheme, sizeTheme}`) and each of the 6 confirmed representation
    // types' own defaultSizeTheme (node_modules/molstar/lib/mol-repr/structure/
    // representation/*.js): cartoon/backbone/line default to 'uniform'
    // (mol-theme/size/uniform.js), ball-and-stick/spacefill/molecular-surface
    // default to 'physical' (mol-theme/size/physical.js) -- and the two themes use
    // *different* param key names for the same scale-multiplier concept ('value' vs
    // 'scale'). Only these two are relevant across the currently-mapped types; a
    // theme with neither throws a clear "not yet mapped" error rather than guessing,
    // matching MOLSTAR_TYPE_BY_REPR/KEYWORD_TO_QUERY's own discipline elsewhere.
    const SIZE_PARAM_KEY_BY_THEME = { uniform: 'value', physical: 'scale' }

    const setRepresentationRadius = async (plugin, ref, value) => {
        const update = plugin.build()
        update.to(ref).update((old) => {
            const key = SIZE_PARAM_KEY_BY_THEME[old.sizeTheme.name]
            if(!key) throw new Error(`"${old.sizeTheme.name}" size theme has no confirmed radius param mapping yet (see molstar-migration plan, Phase 7c-ii-c)`)
            old.sizeTheme.params[key] = value
        })
        await update.commit()
    }

    // Changing type.name triggers Molstar's own internal Recreate path -- confirmed
    // by reading StructureRepresentation3D's update() (returns Recreate whenever
    // newParams.type.name !== oldParams.type.name) and the state executor itself
    // (node_modules/molstar/lib/mol-state/state.js): Recreate disposes and re-applies
    // the SAME transform node in place, the ref/identity in the state tree never
    // changes. So this is just another .update() call, no different in kind from
    // setRepresentationColor/Opacity above -- no removing/recreating the node itself
    // needed, and no new registry bookkeeping for callers holding onto `ref`.
    //
    // `structureRef` is whichever ref this representation was originally attached to
    // (the plain structure, or a selection component from useSelections.js) --
    // needed to compute correct defaults for the new type via the same helper
    // drawNewRepresentation's own creation path uses (createStructureRepresentationParams).
    // Switching type resets *sizeTheme* to the new type's own default -- confirmed
    // deliberate: 'value' (uniform, cartoon/backbone/line) and 'scale' (physical,
    // ball-and-stick/spacefill/molecular-surface) are different multipliers over
    // different baselines (a flat unit size vs. per-atom physical radii), so a raw
    // number carried across a type switch wouldn't mean the same thing on the other
    // side. *colorTheme* is different -- a color scheme like 'secondary-structure' or
    // a literal hex value means the same thing regardless of representation type, and
    // carrying it over is what a user actually expects from a style change (caught
    // during Phase 7c-ii-c manual testing: the first draft dropped it, same category
    // of user-visible defect as the opacity/color bugs found earlier in this phase) --
    // so this reads the representation's own current `colorTheme` from the update
    // callback's draft and threads it into the new type's params instead of taking
    // whatever default that type would otherwise get.
    // Phase 7c-iii-a: `alpha` (see setRepresentationOpacity above) sits under
    // `type.params`, same as any other type param -- createStructureRepresentationParams
    // rebuilds that whole object from the new type's own defaults, same reason
    // colorTheme needed explicit threading above. Found while wiring the real
    // opacity/style sliders together for the first time (Controls.vue's opacity
    // slider and its style dropdown were never exercised back-to-back before this
    // checkpoint): switching style silently reset opacity to fully opaque, an
    // unnoticed asymmetry with NGL's own setMolecularRepresentation, which always
    // re-passes the clip's current opacity into the freshly drawn representation.
    // typeParams merges over the new type's own PD defaults (structure-
    // representation-params.js's createParamsProvider), so this only overrides alpha,
    // not any other type-specific param.
    const setRepresentationType = async (plugin, ref, structureRef, molstarType) => {
        const structureData = plugin.state.data.cells.get(structureRef)?.obj?.data
        const update = plugin.build()
        update.to(ref).update((old) => createStructureRepresentationParams(plugin, structureData, {
            type: molstarType,
            typeParams: { alpha: old.type?.params?.alpha },
            color: old.colorTheme?.name,
            colorParams: old.colorTheme?.params
        }))
        await update.commit()
    }

    // Phase 7c-iii-a: explicit set (not toggle) -- DynamicRepresentation.vue's own
    // visibility control (and setRepresentationsVisibility/setLabelsVisibility's
    // clip-wide sweeps) all set a known target boolean, mirroring NGL's own
    // `representation.setVisibility(status)`. No dedicated PluginCommand for this
    // (only ToggleVisibility exists, node_modules/molstar/lib/mol-plugin/commands.js)
    // -- confirmed by reading ToggleVisibility's own subscriber
    // (mol-plugin/behavior/static/state.js) that it's just
    // `state.updateCellState(ref, { isHidden: value })` under the hood, so calling
    // that directly with an explicit value needs no toggle-then-read-back dance.
    const setRepresentationVisibility = (plugin, ref, visible) => {
        plugin.state.data.updateCellState(ref, { isHidden: !visible })
    }

    return {
        removeRepresentation,
        setRepresentationColor,
        setRepresentationOpacity,
        setRepresentationRadius,
        setRepresentationType,
        setRepresentationVisibility,
        toggleRepresentationVisibility
    }

}
