import { PluginCommands } from 'molstar/lib/mol-plugin/commands'
import { Color } from 'molstar/lib/mol-util/color'
import { createStructureRepresentationParams } from 'molstar/lib/mol-plugin-state/helpers/structure-representation-params'
import { StateSelection, StateTransform } from 'molstar/lib/mol-state'
import { MeasurementGroupTag } from 'molstar/lib/mol-plugin-state/manager/structure/measurement'
import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder'
import { Structure, StructureElement } from 'molstar/lib/mol-model/structure'
import { SizeTheme } from 'molstar/lib/mol-theme/size'
import { InteractionsRepresentationProvider } from 'molstar/lib/mol-model-props/computed/representations/interactions'
import { InteractionTypeColorThemeProvider } from 'molstar/lib/mol-model-props/computed/themes/interaction-type'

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
    plddt: 'plddt-confidence', // molstar/plddt.js: registered on the stage, offered when the structure takes it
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
// Module-level, NOT inside the factory below: every module that calls useRepresentations() gets its
// own instance, and the toggle (one instance) and the timeline's visibility sweeps (others) must see
// the same state. See syncInteractionsVisibility.
const interactionNodes = new Map()   // owner ref -> { targetRef, nciRef }
const interactionsOn = new Set()     // owner refs whose "Show interactions" is switched on
// owner ref -> the last queued toggle/remove for it. setInteractionsVisible awaits real state commits,
// and several callers fire it for the same owner at once (the switch, the selection-change refresh, a
// clone, a transition copy): two overlapping runs both found no overlay yet and each created one, leaving
// a duplicate that nothing tracks or hides. Runs for one owner are chained instead.
const interactionsQueue = new Map()
// the "Show interactions" component of a representation is tagged with this + the representation's ref
const SURROUNDINGS_TAG_PREFIX = 'biomovies-interactions-surroundings-'

export default function useRepresentations() {

    const removeRepresentation = async (plugin, ref) => {
        const update = plugin.build()
        update.delete(ref)
        await update.commit()
    }

    // Safety net for LEAKED live nodes -- ones no registered id points to, so nothing
    // else (visibility sweeps, per-tick fades, deleteAllRepresentations' walk over the
    // ref registry) can ever find them again. The way they arise was a real bug (undo/redo
    // redraws overlapping, see useStructureHistory.js's redrawLoop): a node created after
    // the registry was cleared just stays on screen and never goes away. That cause is
    // fixed, but a leak is silent and cumulative (each one also slows every later frame), so
    // the teardown that precedes every full redraw ends by deleting whatever is STILL there.
    //
    // Only meaningful right after every tracked node has been deleted and before the
    // redraw recreates them -- at that moment anything left is an orphan by definition.
    // The two places this app's nodes live: (1) everything hanging off the structure --
    // selection components with their representations, and the "Show interactions"
    // siblings; (2) the children of Molstar's own "Measurements" group at the ROOT of the
    // tree (distances, angles and labels are NOT under the structure; see
    // mol-plugin-state/manager/structure/measurement.js's getGroup). The structure node
    // itself, the model above it and the Measurements group are left alone (the manager
    // re-finds the group by tag and re-creates it if it is missing). Returns how many
    // nodes were deleted, so a caller can make a leak visible instead of silent.
    const removeUntrackedNodes = async (plugin, structureRef) => {
        const tree = plugin.state.data.tree
        const orphans = []

        if(structureRef && tree.transforms.has(structureRef)) {
            tree.children.get(structureRef)?.forEach(ref => orphans.push(ref))
        }

        // the own model + structure of every clip / transition side (molstar/useComponents.js, tagged 'biomovies-owner';
        // by tag, not an import: useComponents already imports this file): what hangs off their structures is counted
        // like the above; the chains themselves are deleted too (recreated on demand), not counted
        const ownerModels = []
        tree.transforms.forEach((transform, ref) => {
            const tags = transform.tags || []
            if(tags.some(tag => tag.startsWith('biomovies-owner-model-'))) ownerModels.push(ref)
            else if(tags.some(tag => tag.startsWith('biomovies-owner-structure-'))) tree.children.get(ref)?.forEach(child => orphans.push(child))
        })

        const groupRef = StateSelection.findTagInSubtree(tree, StateTransform.RootRef, MeasurementGroupTag)
        if(groupRef) tree.children.get(groupRef)?.forEach(ref => orphans.push(ref))

        if(!orphans.length && !ownerModels.length) return 0
        const update = plugin.build()
        orphans.forEach(ref => update.delete(ref))
        ownerModels.forEach(ref => update.delete(ref))
        await update.commit()
        return orphans.length
    }

    // The same safety net for a redraw that keeps what did not change (structure/stageDiff.js): only what no tracked
    // node needs is deleted. Kept: the tracked nodes (`trackedRefs`, the registry's refs), their parents (the selection
    // component of a representation, the selection node of a measurement / label) and the "Show interactions"
    // components of tracked representations (tagged with their owner's ref, setInteractionsVisibleNow); the own model
    // + structure of the owners in `ownerKeys` (molstar/useComponents.js). The chains of the other owners (a clip or a
    // transition no longer there) are deleted with whatever hangs off them, not counted.
    const removeOrphanNodes = async (plugin, structureRef, trackedRefs, ownerKeys) => {
        const tree = plugin.state.data.tree
        const keep = new Set()
        trackedRefs.forEach(ref => {
            const transform = tree.transforms.get(ref)
            if(!transform) return
            keep.add(ref)
            keep.add(transform.parent)
        })
        const isOverlayOfTracked = (ref) => (tree.transforms.get(ref)?.tags || [])
            .some(tag => tag.startsWith(SURROUNDINGS_TAG_PREFIX) && trackedRefs.has(tag.slice(SURROUNDINGS_TAG_PREFIX.length)))
        const orphans = []
        const sweepChildren = (parentRef) => tree.children.get(parentRef)?.forEach(ref => {
            if(!keep.has(ref) && !isOverlayOfTracked(ref)) orphans.push(ref)
        })

        if(structureRef && tree.transforms.has(structureRef)) sweepChildren(structureRef)

        const deadOwners = []
        tree.transforms.forEach((transform, ref) => {
            const tags = transform.tags || []
            const modelTag = tags.find(tag => tag.startsWith('biomovies-owner-model-'))
            if(modelTag) {
                if(!ownerKeys.has(modelTag.slice('biomovies-owner-model-'.length))) deadOwners.push(ref)
                return
            }
            const structureTag = tags.find(tag => tag.startsWith('biomovies-owner-structure-'))
            if(structureTag && ownerKeys.has(structureTag.slice('biomovies-owner-structure-'.length))) sweepChildren(ref)
        })

        const groupRef = StateSelection.findTagInSubtree(tree, StateTransform.RootRef, MeasurementGroupTag)
        if(groupRef) sweepChildren(groupRef)

        if(!orphans.length && !deadOwners.length) return 0
        const update = plugin.build()
        orphans.forEach(ref => update.delete(ref))
        deadOwners.forEach(ref => update.delete(ref))
        await update.commit()
        return orphans.length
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

    // Per-tick transition-crossfade alpha, deliberately NOT the same mechanism as
    // setRepresentationOpacity above.
    //
    // Real bug found by the user's own manual testing (a real HD export of a
    // membrane project, plus live playback and cursor-dragging): the FIRST frame
    // of a transition intermittently rendered with the previous tick's -- or the
    // node's own un-faded -- alpha, one frame before snapping to the correct
    // value. Root-caused by reading Molstar's own source rather than guessing:
    // within one timeline tick, useTimeline.js's setFrameActions writes
    // visibility BEFORE opacity, and the two writes have completely different
    // latencies. setRepresentationVisibility is `plugin.state.data.updateCellState`,
    // which fires `events.cell.stateUpdated` SYNCHRONOUSLY (mol-state/state.js
    // `~line 88`, a plain rx Subject.next) straight into Molstar's own
    // UpdateRepresentationVisibility behavior -> `canvas3d.syncVisibility()` ->
    // `requestDraw()` (mol-plugin/behavior/static/representation.js). Opacity, by
    // contrast, went through `plugin.build().to(ref).update(...).commit()` -- a
    // real state-tree transaction run as a Molstar Task, which yields to the
    // event loop. So the unhide always won the race by at least one animation
    // frame, and whether a frame actually got drawn in that window is exactly why
    // this reproduced only "sometimes". HD export made it systematic:
    // waitForMolstarRender resolves on `didDraw`, and the draw it waited for was
    // the visibility one, before the alpha commit had landed.
    //
    // `alphaFactor` is Molstar's own per-representation alpha MULTIPLIER, held on
    // the live Representation object's state rather than in the state tree
    // (mol-repr/representation.js's own Representation.State/createState). It is
    // fully wired through both halves of the renderer -- Scene's opaque-vs-
    // transparent classification (mol-gl/scene.js's calculateOpacityAverage/
    // calculateTransparencyMin/calculateHasOpaque all read
    // `alpha * state.alphaFactor`) and the per-object uniform alpha the shaders
    // actually get (mol-gl/renderer.js, same clamped product) -- and every
    // representation kind this app registers a ref for forwards it to its visuals:
    // structure representations via units-representation.js/complex-representation.js's
    // own setState, and measurements' and labels' Shape representations via
    // mol-repr/shape/representation.js's. So this is a complete, first-class
    // substitute for the state-tree `alpha` write for fade purposes, not a
    // partial one.
    //
    // Being a plain field write plus `canvas3d.update`, it is fully SYNCHRONOUS --
    // it lands in the same event-loop turn as the visibility write it races, so
    // the window that caused the bug no longer exists. It also removes one whole
    // state-tree commit per faded entity per frame, which every transition frame
    // in the editor and in HD export was paying.
    //
    // `keepSphere = true` matters: the alternative recomputes the scene's bounding
    // sphere, and this app is already deliberately careful about anything that can
    // hand Molstar's own render loop an excuse to auto-reset the camera (see
    // useStage.js's `camera.manualReset` note). Alpha never changes geometry
    // bounds, so keeping the existing sphere is both correct and cheaper.
    //
    // This multiplies with the node's own persisted `type.params.alpha`, which is
    // exactly the composition the callers want: a clip representation's clone is
    // created with `alpha` set to its own persisted opacity
    // (commonRepresentations.js's cloneRepresentation), kept in sync by
    // setOpacityRepresentation, while measurements and labels are created with no
    // alpha at all (i.e. 1). So passing the transition's own 0-1 fade factor here
    // reproduces the previous `o.opacity * opacity[type]` product for
    // representations and the bare `opacity[type]` for measurements/labels,
    // without this per-tick path ever overwriting persisted state.
    //
    // `factor` is snapped to exactly 0 or 1 when it is within 1e-6 of them. Real bug
    // found by the user (blink-structure.biomovies): with an EVEN number of frames the
    // ball+stick vanished on the middle frame, and never with an odd number. A stage
    // boundary of the transition schedule (0.62 / 1.24) is not exact in floating point and
    // landed just under 0.5, so at exactly t = 0.5 the factor came out as
    // 0.99999999999999978 -- `!== 1` in JavaScript, so Molstar's `checkOpaque` (needs
    // `alpha === 1`) puts the object in the TRANSPARENT pass, but the shader's `uAlpha`
    // is a 32-bit float where that value IS exactly 1.0, and the dpoit write shader
    // discards any fragment with `preFogAlpha == 1.0` (`dpoit-write.glsl.js`). Neither
    // pass drew it: a whole representation missing for one frame. Any factor that close
    // to 1 is indistinguishable from 1 on screen, so it is made exactly 1 (opaque pass).
    // Near 0 the same rounding would leave an invisible object in the transparent pass,
    // using up depth-peeling budget for nothing (Molstar skips only alpha === 0 exactly).
    const setRepresentationAlphaFactor = (plugin, ref, factor) => {
        const repr = plugin.state.data.cells.get(ref)?.obj?.data?.repr
        if(!repr) return false
        const snapped = factor >= 1 - 1e-6 ? 1 : (factor <= 1e-6 ? 0 : factor)
        repr.setState({ alphaFactor: snapped })
        // the "Show interactions" overlay of this representation fades with it (it used to sit at full
        // opacity until the transition's last frame, then vanish): same factor, same snapping
        applyOverlayAlpha(plugin, interactionNodes.get(ref), snapped)
        plugin.canvas3d?.update(repr, true)
        return true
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
    // Builds the replacement params OUTSIDE the builder's own producer, and hands
    // `.update()` a plain object rather than a callback.
    //
    // Real (harmless but noisy) console warning reported by the user after
    // switching representation style repeatedly: "The return value does not
    // contain any draft, please use 'rawReturn()' to wrap the return value to
    // improve performance." That comes from mutative, which is what Molstar 5.x
    // routes its `produce` through (mol-util/produce.js wraps `create` from
    // mutative; the message itself is mutative.esm.js `~line 1335`). A producer
    // recipe is expected either to MUTATE the draft and return nothing, or to
    // return a new value built from the draft -- and this one did neither
    // usefully: `createStructureRepresentationParams` copies the draft's values
    // into a completely fresh object (createParamsProvider's own
    // `Object.assign(colorDefaultParams, props.colorParams)`), so what came back
    // contained no draft at all and mutative had to scan it to find that out.
    // Purely a performance advisory, never a correctness problem, which is why it
    // only ever showed up as console noise.
    //
    // Every other `.update((old) => ...)` in this module mutates the draft and
    // returns undefined, i.e. already the correct form -- this was the only one
    // returning a fresh object. Fixed by not running a producer at all: read the
    // current params from `plugin.state.data.tree.transforms`, which is the exact
    // same source builder.js's own producer reads
    // (`this.state.tree.transforms.get(this.ref).params`), build the new params
    // from those, and pass them as a plain object.
    //
    // Passing a plain object makes `.update()` REPLACE the whole params object
    // instead of merging it (builder.js's update(): only the callback form calls
    // `produce`) -- normally the trap documented on setRepresentationColor above,
    // but a full replacement is exactly right here and is precisely what this
    // function already did. `createStructureRepresentationParams` returns the
    // complete `{type, colorTheme, sizeTheme}` shape a StructureRepresentation3D
    // takes (createParamsProvider's own return), so nothing is dropped.
    // `extras`: what the style needs besides its type (molstar/drawRepresentation.js styleParams: licorice's sizes)
    const setRepresentationType = async (plugin, ref, structureRef, molstarType, extras = {}) => {
        const structureData = plugin.state.data.cells.get(structureRef)?.obj?.data
        const oldParams = plugin.state.data.tree.transforms.get(ref)?.params
        const update = plugin.build()
        update.to(ref).update(createStructureRepresentationParams(plugin, structureData, {
            type: molstarType,
            typeParams: { ...extras.typeParams, alpha: oldParams?.type?.params?.alpha },
            color: oldParams?.colorTheme?.name,
            colorParams: oldParams?.colorTheme?.params,
            size: extras.size,
            sizeParams: extras.sizeParams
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
        syncInteractionsVisibility(plugin, ref, visible)
    }

    // The "Show interactions" overlay (setInteractionsVisible below) is a separate set of state
    // nodes that no id in the entity registry points to, so the timeline's visibility sweeps and
    // every other visibility write -- all by id -- never reached it: leave the clip, or add another
    // clip, and the interactions stayed on screen (user report, 03.png/04.png). The overlay now
    // follows its OWNER: whenever the owner's visibility is written, the overlay's is written too,
    // shown only when the owner is visible AND the toggle is on. Keyed by the owner's ref; O(1) per
    // call (this runs for every id on every timeline tick), no tree search.
    const syncInteractionsVisibility = (plugin, ownerRef, ownerVisible) => {
        const nodes = interactionNodes.get(ownerRef)
        if(!nodes) return
        const show = ownerVisible && interactionsOn.has(ownerRef)
        for(const ref of [nodes.targetRef, nodes.nciRef]) {
            if(ref && plugin.state.data.cells.has(ref)) plugin.state.data.updateCellState(ref, { isHidden: !show })
        }
    }

    // New feature (user-requested): a per-representation "Show interactions"
    // toggle. Molstar's own default click-to-focus behavior (disabled
    // app-wide, per the user's own earlier request -- see useStage.js's
    // disableNativeFocusLoci) draws a ball+stick "target"+"surroundings"
    // representation plus a dashed-cylinder "interactions" overlay
    // (non-covalent contacts -- hydrogen bonds, ionic, hydrophobic,
    // pi-stacking, halogen bonds, metal coordination) for whatever gets
    // focused, always ball+stick regardless of the structure's own real
    // representation style. Reused here almost verbatim -- the params below
    // are copied from Molstar's own mol-plugin/behavior/dynamic/selection/
    // structure-focus-representation.js defaults, so this looks exactly like
    // Molstar's own native version would have -- but wired as an explicit,
    // per-representation, opt-in toggle instead of an automatic side effect
    // of clicking.
    //
    // Real bug found by the user's own manual testing, round 1: a single
    // selected residue showed its own bare ball+stick with no bonds at all;
    // several selected residues showed an unrelated, unexplained cartoon
    // ribbon on top of everything. Root-caused by comparing against
    // structure-focus-representation.js's own reference code line by line --
    // its `nciParams` passes `size: SizeTheme.BuiltIn.uniform` (the actual
    // SizeTheme PROVIDER OBJECT), not the bare string `'uniform'` this first
    // draft used. `createStructureRepresentationParams` branches on whether
    // ANY of type/color/size is a plain string: `type`/`color` here are
    // already raw provider objects (intentionally, to bypass the registry
    // entirely), but the stray string `'uniform'` for `size` still tripped
    // that check, routing the WHOLE call through the string-keyed resolution
    // path instead -- which then tried `registry.get(InteractionsRepresentationProvider)`
    // (a registry lookup keyed by NAME, given an object), found nothing, and
    // silently fell back to `registry.default.provider` -- Molstar's
    // structure representation registry's own default, 'cartoon'. A single
    // residue's own cartoon has too little backbone continuity to render
    // anything visible (matching "shows nothing"); several residues' worth
    // does (matching the mystery ribbon). Fixed by using the actual
    // `SizeTheme.BuiltIn.uniform` object, matching type/color's own already-
    // correct object form.
    //
    // Real gap found by the user's own manual testing, round 2 (screenshot
    // comparison against Molstar's own native behavior): a bare single-
    // residue selection has nothing else in the same structure passed to the
    // interactions computation to bond WITH, so nothing could ever be found
    // regardless of the bug above -- Molstar's own native version always
    // expands the target to a `radius` (default, and used here, 5 Å)
    // neighborhood of surrounding atoms first (`includeSurroundings`, which
    // already includes the target's own atoms in its result -- confirmed
    // earlier in this file's own createDistanceBasedSelection comment -- so
    // no separate union with the target is needed). Reused here as ONE
    // combined target+surroundings selection (not Molstar's own separate
    // target-only/surroundings-only pair) -- the reference screenshot shows
    // no visual distinction between the two, and one combined selection is
    // simpler than keeping two in sync.
    //
    // This combined selection is a NEW component, a sibling of the
    // representation's own selection component (both children of the same
    // structure root) -- NOT the same node the primary representation
    // attaches to (an earlier draft's own mistake: reusing that node directly
    // has no room to expand beyond exactly what's already selected). Tagged
    // *per representation* (`ref`, already unique) since `applyOrUpdateTagged`
    // only searches DIRECT CHILDREN of whatever node it's called on
    // (confirmed by reading its own implementation, mol-state/state/builder.js)
    // -- every representation's own combined selection is a direct child of
    // the SAME shared structure root, so a fixed, non-unique tag would have
    // one representation's own toggle silently reuse (and overwrite) a
    // different representation's own selection. The target/nci
    // representations themselves stay under a FIXED tag each -- safe without
    // per-representation scoping, since they're children of the already-
    // per-representation-unique combined selection instead.
    //
    // Removing the representation still cascades to all of this: deleting
    // the primary representation deletes its OWN selection component
    // (commonRepresentations.js's own deleteRepresentation), but this
    // combined selection is a SEPARATE sibling node under the structure root
    // and needs its own explicit cleanup -- see setInteractionsVisible's own
    // removal path, wired into deleteRepresentation there.
    const INTERACTIONS_TARGET_TAG = 'biomovies-interactions-target'
    const INTERACTIONS_NCI_TAG = 'biomovies-interactions-nci'
    const INTERACTIONS_EXPAND_RADIUS = 5

    const setInteractionsVisible = (plugin, ref, visible) => {
        const previous = interactionsQueue.get(ref) || Promise.resolve()
        const next = previous.catch(() => {}).then(() => setInteractionsVisibleNow(plugin, ref, visible))
        interactionsQueue.set(ref, next)
        next.catch(() => {}).then(() => { if(interactionsQueue.get(ref) === next) interactionsQueue.delete(ref) })
        return next
    }

    const setInteractionsVisibleNow = async (plugin, ref, visible) => {
        const selectionRef = plugin.state.data.cells.get(ref)?.transform?.parent
        const structureRef = plugin.state.data.cells.get(selectionRef)?.transform?.parent
        if(!selectionRef || !structureRef) return

        const surrKey = `${SURROUNDINGS_TAG_PREFIX}${ref}`

        // Real bug found by the user's own re-test: turning this OFF then
        // back ON (or changing the representation's own selection while
        // already on -- see setInteractionsRepresentation's own comment,
        // representations/useRepresentations.js, for the selection-change
        // half of this fix) kept showing whatever the FIRST-ever computation
        // happened to be -- the surroundings query was only ever built once,
        // on first creation, and never refreshed afterward, even though
        // the tagged component gets reused (correctly, after the tag-prefix
        // fix above) every time. Hiding doesn't need a fresh query -- it's
        // handled as its own branch, no recomputation, just toggling the
        // existing target/nci refs (if any) off. Showing ALWAYS rebuilds the
        // query fresh from the representation's own CURRENT selection data
        // and updates the existing tagged component in place
        // (`tryCreateComponentFromExpression`'s own `applyOrUpdateTagged`
        // handles find-and-update vs create transparently either way).
        if(!visible) {
            interactionsOn.delete(ref)
            const surrRef = StateSelection.findTagInSubtree(plugin.state.data.tree, structureRef, surrKey)
            if(!surrRef) return
            const targetRef = StateSelection.findTagInSubtree(plugin.state.data.tree, surrRef, INTERACTIONS_TARGET_TAG)
            const nciRef = StateSelection.findTagInSubtree(plugin.state.data.tree, surrRef, INTERACTIONS_NCI_TAG)
            if(targetRef) setRepresentationVisibility(plugin, targetRef, false)
            if(nciRef) setRepresentationVisibility(plugin, nciRef, false)
            return
        }

        const targetData = plugin.state.data.cells.get(selectionRef)?.obj?.data
        const structureData = plugin.state.data.cells.get(structureRef)?.obj?.data
        if(!targetData || !structureData) return

        // Real bug found by the user's own re-test (interactions rendered a
        // plausible-looking but COMPLETELY WRONG cluster of residues, nowhere
        // near the actually-selected one), root-caused by reading Molstar's
        // own source rather than guessing again. `StructureElement.Bundle`
        // identifies atoms as `(unit id, UNIT-LOCAL element index)` pairs --
        // confirmed by reading Bundle.fromLoci/toExpression
        // (mol-model/structure/structure/element/bundle.js): those indices
        // are positions into `unit.elements`, NOT global atom ids. A
        // selection component's own substructure keeps its parent's unit
        // *ids* but has a much smaller `elements` array, so unit-local index
        // N there means a totally different atom than index N in the parent
        // structure. This built the bundle from the substructure's own loci
        // and then evaluated the resulting expression against the PARENT
        // structure (`tryCreateComponentFromExpression(structureRef, ...)`
        // below) -- reading the right indices out of the wrong array, hence
        // a real, contiguous, entirely unrelated set of residues.
        // `StructureElement.Loci.remap` is exactly the missing translation
        // step (it re-resolves each unit by id in the target structure and
        // maps indices across via `OrderedSet.indexedIntersect` on the two
        // `elements` arrays) -- and it's precisely what Molstar's own native
        // focus behavior does for this same reason
        // (`StructureElement.Loci.remap(sourceLoci, parent.obj.data)`,
        // mol-plugin/behavior/dynamic/selection/structure-focus-representation.js's
        // own `focus()`), which this whole feature is a re-implementation of.
        // `extendToWholeResidues` mirrors that same reference code's own next
        // line, so a partial-residue selection (e.g. a single-atom custom
        // selection like "10:A.C2") still shows its whole residue in
        // ball+stick the way the user's own reference screenshot does.
        const targetLoci = StructureElement.Loci.extendToWholeResidues(
            StructureElement.Loci.remap(Structure.toStructureElementLoci(targetData), structureData)
        )
        const targetExpression = StructureElement.Bundle.toExpression(
            StructureElement.Bundle.fromLoci(targetLoci)
        )
        const surroundingsExpression = MS.struct.modifier.includeSurroundings({
            0: targetExpression,
            radius: INTERACTIONS_EXPAND_RADIUS,
            'as-whole-residues': true
        })
        // `surrKey` is passed as an explicit extra tag (not just Molstar's
        // own internal, differently-prefixed `key`) so this file's own
        // lookups can find the exact same node next time without needing to
        // hardcode/guess Molstar's own internal `structure-component-`
        // prefixing convention (a real bug found by the user's own re-test
        // previously, see this function's git history/plan log entry).
        const surrComponent = await plugin.builders.structure.tryCreateComponentFromExpression(structureRef, surroundingsExpression, surrKey, { tags: [surrKey] })
        const surrRef = surrComponent?.ref
        if(!surrRef) return

        let targetRef = StateSelection.findTagInSubtree(plugin.state.data.tree, surrRef, INTERACTIONS_TARGET_TAG)
        let nciRef = StateSelection.findTagInSubtree(plugin.state.data.tree, surrRef, INTERACTIONS_NCI_TAG)

        if(!targetRef) {
            const target = await plugin.builders.structure.representation.addRepresentation(surrRef, {
                type: 'ball-and-stick',
                size: 'physical',
                typeParams: { sizeFactor: 0.22, sizeAspectRatio: 0.73, adjustCylinderLength: true, xrayShaded: true, aromaticBonds: false, multipleBonds: 'off', excludeTypes: ['hydrogen-bond', 'metal-coordination'] }
            }, { tag: INTERACTIONS_TARGET_TAG })
            targetRef = target?.ref
        }
        if(!nciRef) {
            const nci = await plugin.builders.structure.representation.addRepresentation(surrRef, {
                type: InteractionsRepresentationProvider,
                color: InteractionTypeColorThemeProvider,
                size: SizeTheme.BuiltIn.uniform
            }, { tag: INTERACTIONS_NCI_TAG })
            nciRef = nci?.ref
        }

        // register the overlay under its owner, then show it unless the owner itself is hidden
        // right now (e.g. the playhead is outside this clip): from here on the owner's visibility
        // writes drive it too (syncInteractionsVisibility)
        interactionNodes.set(ref, { targetRef, nciRef })
        interactionsOn.add(ref)
        // start at the owner's CURRENT factor (a transition copy may already be mid-fade)
        const ownerFactor = plugin.state.data.cells.get(ref)?.obj?.data?.repr?.state?.alphaFactor
        if(ownerFactor !== undefined) applyOverlayAlpha(plugin, interactionNodes.get(ref), ownerFactor)
        const ownerHidden = plugin.state.data.cells.get(ref)?.state?.isHidden === true
        if(targetRef) updateOverlayVisibility(plugin, targetRef, !ownerHidden)
        if(nciRef) updateOverlayVisibility(plugin, nciRef, !ownerHidden)
    }

    const updateOverlayVisibility = (plugin, ref, visible) => {
        plugin.state.data.updateCellState(ref, { isHidden: !visible })
    }

    // The overlay's two representations take the same per-representation `alphaFactor` the transition
    // schedule writes to the owner (see setRepresentationAlphaFactor for why it is a plain synchronous
    // field write), so interactions fade in/out with the representation they belong to. Both are
    // x-ray / dashed-line geometry that is always in the transparent pass, so the factor just scales
    // their alpha; 0 excludes them from that pass entirely.
    // DevTools diagnostic only (window.__debugTransitions, transitionControls.js): what the overlay of
    // `ref` currently looks like, or null when it has none registered.
    const getInteractionOverlay = (plugin, ref) => {
        const nodes = interactionNodes.get(ref)
        if(!nodes) return null
        const describe = (overlayRef) => {
            const cell = overlayRef && plugin.state.data.cells.get(overlayRef)
            return cell ? `${cell.state?.isHidden ? 'hidden' : 'shown'}/${cell.obj?.data?.repr?.state?.alphaFactor}` : 'missing'
        }
        return { on: interactionsOn.has(ref), target: describe(nodes.targetRef), nci: describe(nodes.nciRef) }
    }

    const applyOverlayAlpha = (plugin, nodes, factor) => {
        if(!nodes) return
        for(const overlayRef of [nodes.targetRef, nodes.nciRef]) {
            const overlayRepr = overlayRef && plugin.state.data.cells.get(overlayRef)?.obj?.data?.repr
            if(!overlayRepr) continue
            overlayRepr.setState({ alphaFactor: factor })
            plugin.canvas3d?.update(overlayRepr, true)
        }
    }

    // Companion to setInteractionsVisible above -- the combined surroundings
    // selection it creates is a SEPARATE sibling node under the structure
    // root, not a child of the representation's own selection component, so
    // removing a representation doesn't cascade to it automatically the way
    // it does for the representation's own primary selection/repr subtree.
    // Wired into commonRepresentations.js's own deleteRepresentation.
    const removeInteractionsRepresentation = async (plugin, ref) => {
        // let any toggle still in flight for this owner finish first, or it could create the overlay
        // right after this removed it
        await (interactionsQueue.get(ref) || Promise.resolve()).catch(() => {})
        const selectionRef = plugin.state.data.cells.get(ref)?.transform?.parent
        const structureRef = plugin.state.data.cells.get(selectionRef)?.transform?.parent
        if(!structureRef) return
        const surrKey = `${SURROUNDINGS_TAG_PREFIX}${ref}`
        interactionNodes.delete(ref)
        interactionsOn.delete(ref)
        const surrRef = StateSelection.findTagInSubtree(plugin.state.data.tree, structureRef, surrKey)
        if(!surrRef) return
        await removeRepresentation(plugin, surrRef)
    }

    return {
        removeRepresentation,
        removeUntrackedNodes,
        removeOrphanNodes,
        setRepresentationColor,
        setRepresentationOpacity,
        setRepresentationAlphaFactor,
        getInteractionOverlay,
        setRepresentationRadius,
        setRepresentationType,
        setRepresentationVisibility,
        toggleRepresentationVisibility,
        setInteractionsVisible,
        removeInteractionsRepresentation
    }

}
