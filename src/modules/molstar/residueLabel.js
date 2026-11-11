// The text a label made by Alt+Shift+click starts with (molstar/mouseObserver.js): the residue of its atom, "ASP 25 A"
// (its name, its number with its insertion code, its chain), or null when the atom has none of them (the label keeps
// the placeholder, labelsAndMeasurements.js DEFAULT_LABEL_PROPS). Mol* only, so that it is checked in node.
import { StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure'

export const residueLabelText = (loci) => {
    try {
        const loc = StructureElement.Loci.getFirstLocation(loci)
        if(!loc) return null
        const name = StructureProperties.atom.label_comp_id(loc)
        const number = `${StructureProperties.residue.auth_seq_id(loc)}${StructureProperties.residue.pdbx_PDB_ins_code(loc) || ''}`
        const chain = StructureProperties.chain.auth_asym_id(loc)
        return [name, number, chain].filter(part => part !== undefined && `${part}`.trim() !== '').join(' ') || null
    } catch (e) {
        return null
    }
}
