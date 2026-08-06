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

export default function drawRepresentation() {

    // mirrors src/modules/ngl/drawRepresentation.js's drawNewRepresentation shape,
    // but returns the created representation's ref -- that ref IS the new identity,
    // replacing NGL's regex-parsed name-string lookup entirely. `selectionRef`
    // (a component ref built via useSelections.js's createComponentFromSelection) is
    // optional -- when given, the representation attaches there instead of the raw
    // structure ref, restricting it to that sub-selection (Phase 3).
    const drawNewRepresentation = async (plugin, structureRef, mol_repr, props = {}, selectionRef = null) => {
        const molstarType = MOLSTAR_TYPE_BY_REPR[mol_repr]
        if(!molstarType) {
            throw new Error(`"${mol_repr}" has no confirmed Molstar equivalent yet (see molstar-migration plan, Phase 2)`)
        }

        const selector = await plugin.builders.structure.representation.addRepresentation(selectionRef || structureRef, {
            type: molstarType,
            color: props.color
        })
        if(!selector) throw new Error(`Failed to create representation "${mol_repr}"`)
        return selector.ref
    }

    return { drawNewRepresentation }

}
