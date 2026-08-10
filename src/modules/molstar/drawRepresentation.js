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
        const selector = await plugin.builders.structure.representation.addRepresentation(selectionRef || structureRef, {
            type: molstarType,
            color,
            colorParams
        })
        if(!selector) throw new Error(`Failed to create representation "${mol_repr}"`)
        if(id) registerRef(id, selector.ref)
        return selector.ref
    }

    return { drawNewRepresentation }

}
