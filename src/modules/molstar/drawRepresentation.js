import useEntityRefs from '@/modules/molstar/useEntityRefs'
import { resolveColorTheme } from '@/modules/molstar/useRepresentations'

// Only the 6 biomovies representation types with a confirmed 1:1 Molstar registry
// equivalent are mapped here (see node_modules/molstar/lib/mol-repr/structure/
// registry.js). base/licorice/hyperball/ribbon/rope/trace/tube have no confirmed
// equivalent yet -- deliberately left unmapped rather than guessed (see the
// molstar-migration plan, Phase 2).
const MOLSTAR_TYPE_BY_REPR = {
    cartoon: 'cartoon',
    'ball+stick': 'ball-and-stick',
    licorice: 'ball-and-stick',
    backbone: 'backbone',
    line: 'line',
    spacefill: 'spacefill',
    surface: 'molecular-surface'
}

// Exported so callers that need to change an existing representation's type (Phase
// 7c-ii-c's setRepresentationType in useRepresentations.js) can resolve the same
// biomovies-name -> Molstar-name mapping drawNewRepresentation uses at creation time,
// without useRepresentations.js needing to import this file (which already imports
// useRepresentations.js for resolveColorTheme -- importing back would cycle).
export const resolveMolstarType = (mol_repr) => {
    const molstarType = MOLSTAR_TYPE_BY_REPR[mol_repr]
    if(!molstarType) {
        throw new Error(`"${mol_repr}" has no confirmed Molstar equivalent yet (see molstar-migration plan, Phase 2)`)
    }
    return molstarType
}

// The Mol* settings a style needs besides its type. Licorice is Mol*'s ball-and-stick with every atom the same size
// (the uniform size theme: ball+stick's are each element's own van der Waals radius) and sticks as thick as the atoms
// (sizeAspectRatio 1), one stick per bond (no double / aromatic bonds drawn): smooth tubes with round joints. Its
// radius LICORICE_RADIUS Å at the Radius slider's default (the slider scales the size theme's `value`, 1 at its
// default: molstar/useRepresentations.js setRepresentationRadius).
export const LICORICE_RADIUS = 0.25
const STYLE_PARAMS = {
    licorice: {
        typeParams: { sizeFactor: LICORICE_RADIUS, sizeAspectRatio: 1, multipleBonds: 'off', aromaticBonds: false },
        size: 'uniform',
        sizeParams: { value: 1 }
    }
}
export const styleParams = (mol_repr) => STYLE_PARAMS[mol_repr] || {}

export default function drawRepresentation() {

    const { registerRef } = useEntityRefs()

    // mirrors src/modules/ngl/drawRepresentation.js's drawNewRepresentation shape,
    // but returns the created representation's ref -- that ref IS the new identity,
    // replacing NGL's regex-parsed name-string lookup entirely. `selectionRef`
    // (a component ref built via useSelections.js's createComponentFromSelection) is
    // optional -- when given, the representation attaches there instead of the raw
    // structure ref, restricting it to that sub-selection (Phase 3). `id` (Phase
    // 7c-ii-a) is the persisted structureStorage.js id this representation belongs
    // to, when the caller has one -- when given, self-registers into useEntityRefs.js
    // the same way ngl/drawRepresentation.js's own drawNewRepresentation does,
    // one hook point covering every representation created through this dispatcher.
    // Optional and defaulted last so every existing debug-harness call site (which
    // holds refs locally, not persisted ids) is unaffected.
    const drawNewRepresentation = async (plugin, structureRef, mol_repr, props = {}, selectionRef = null, id = null) => {
        const molstarType = resolveMolstarType(mol_repr)

        // addRepresentation's builder takes color as a bare theme-name string plus a
        // *separate* colorParams object (createStructureRepresentationParams's
        // createParamsByName, node_modules/molstar/lib/mol-plugin-state/helpers/
        // structure-representation-params.js) -- a different shape than
        // setRepresentationColor's {name, params} mutation-update shape, so
        // resolveColorTheme's result gets destructured into the two fields here.
        const { name: color, params: colorParams } = resolveColorTheme(props.color)
        // `props.hidden`: created hidden, never drawn on screen before the timeline shows it (structure/stageWindow.js)
        const { typeParams, size, sizeParams } = styleParams(mol_repr)
        const selector = await plugin.builders.structure.representation.addRepresentation(selectionRef || structureRef, {
            type: molstarType,
            typeParams,
            color,
            colorParams,
            size,
            sizeParams
        }, props.hidden ? { initialState: { isHidden: true } } : undefined)
        if(!selector) throw new Error(`Failed to create representation "${mol_repr}"`)
        if(id) registerRef(id, selector.ref)
        return selector.ref
    }

    // mirrors ngl/commonRepresentations.js's cloneRepresentation -- but where NGL's
    // "clone" just means "draw a new representation with the same style/props",
    // reconstructed from *persisted* settings, this reads the source representation's
    // exact current live params (type/colorTheme/sizeTheme, including anything
    // setRepresentationRadius/Color/Type already changed -- see useRepresentations.js)
    // straight off its own state-tree cell and re-applies them verbatim onto a new
    // node. That needs the raw StructureRepresentation3D transform, not the
    // addRepresentation builder helper drawNewRepresentation uses above --
    // addRepresentation's own `props` shape (a bare type NAME string or a theme
    // provider object, resolved through createStructureRepresentationParams) is not
    // the same shape as the tree's own already-resolved `{type: {name, params}, ...}`
    // params object, confirmed by reading createParamsProvider in full: passing the
    // tree shape into it would be treated as if `type`/`color` were provider objects
    // and fail. No biomovies-name resolution needed here at all -- the source
    // representation is already Molstar-shaped by construction.
    //
    // Deliberately does NOT statically `import { StructureRepresentation3D } from
    // 'molstar/lib/mol-plugin-state/transforms/representation'` -- confirmed via the
    // user's own manual testing that this import breaks `electron:serve` specifically
    // (Vite's dev-mode dependency pre-bundling hits a circular-import evaluation-order
    // bug inside Molstar's own module graph -- `ModelSymmetry.Provider` reads as
    // `undefined` at chunk-eval time, deep in mol-model-formats/structure/mmcif.js --
    // while the production Rollup build, which every prior checkpoint's own
    // verification used, is unaffected). Every existing state-tree cell already holds
    // a live reference to its own transformer instance (`Transform.create`,
    // node_modules/molstar/lib/mol-state/transform.js, sets `.transformer` directly
    // on the node it builds) -- reading it off the source cell at runtime gets the
    // exact same object a static import would have, with no import of this
    // particular file needed at all.
    const cloneRepresentation = async (plugin, sourceRef, structureRef, selectionRef = null, id = null) => {
        const sourceCell = plugin.state.data.cells.get(sourceRef)
        const sourceParams = sourceCell?.transform?.params
        const transformer = sourceCell?.transform?.transformer
        if(!sourceParams || !transformer) throw new Error(`Cannot clone: source representation "${sourceRef}" not found`)
        const update = plugin.build()
        const built = update.to(selectionRef || structureRef).apply(transformer, sourceParams)
        await update.commit()
        if(id) registerRef(id, built.ref)
        return built.ref
    }

    return { drawNewRepresentation, cloneRepresentation }

}
