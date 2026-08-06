import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder'
import { StructureSelectionQuery, StructureSelectionQueries } from 'molstar/lib/mol-plugin-state/helpers/structure-selection-query'

// Only the 14 biomovies selection keywords (globals.js) with a confirmed 1:1 match in
// Molstar's built-in StructureSelectionQueries registry. The other 16 (mostly
// amino-acid property classes NGL bakes in as macros -- hydrophobic/polar/acidic/etc.)
// have no standalone built-in match and are deliberately left unmapped rather than
// guessed (see the molstar-migration plan, Phase 3).
const KEYWORD_TO_QUERY = {
    All: StructureSelectionQueries.all,
    Backbone: StructureSelectionQueries.backbone,
    'Side Chain': StructureSelectionQueries.sidechain,
    'Side Chain Attached': StructureSelectionQueries.sidechainWithTrace,
    Protein: StructureSelectionQueries.protein,
    Nucleic: StructureSelectionQueries.nucleic,
    Water: StructureSelectionQueries.water,
    Ion: StructureSelectionQueries.ion,
    Ligand: StructureSelectionQueries.ligand,
    'Saccharide / Sugar': StructureSelectionQueries.branched,
    Polymer: StructureSelectionQueries.polymer,
    Helix: StructureSelectionQueries.helix,
    Sheet: StructureSelectionQueries.beta,
    Ring: StructureSelectionQueries.ring
}

export default function useSelections() {

    const getKeywordSelection = (keyword) => {
        const query = KEYWORD_TO_QUERY[keyword]
        if(!query) throw new Error(`"${keyword}" has no confirmed Molstar equivalent yet (see molstar-migration plan, Phase 3)`)
        return query
    }

    // custom-query proof, built the same way Molstar's own built-ins are (see
    // node_modules/molstar/lib/mol-plugin-state/helpers/structure-selection-query.js).
    // 'auth_asym_id'/'auth_seq_id' are the PDB-file chain letter and residue number --
    // the "author" numbering NGL/users actually mean by "chain A" / "residue 19" ('label_*'
    // is the mmCIF-normalized equivalent and can differ, especially for multi-entity
    // structures). Confirmed valid property keys via node_modules/molstar/lib/mol-script/
    // language/symbol-table/structure-query.js (there is no 'chainId' key -- that was a
    // wrong guess, caught during Phase 3 verification: MS.ammp('chainId') throws
    // "_ammp[p] is not a function").
    const createAtomGroupSelection = ({ chain, residue } = {}) => {
        const tests = {}
        if(chain !== undefined) tests['chain-test'] = MS.core.rel.eq([MS.ammp('auth_asym_id'), chain])
        if(residue !== undefined) tests['residue-test'] = MS.core.rel.eq([MS.ammp('auth_seq_id'), Number(residue)])

        return StructureSelectionQuery(`Chain ${chain ?? '*'} / Residue ${residue ?? '*'}`, MS.struct.modifier.union([
            MS.struct.generator.atomGroups(tests)
        ]))
    }

    const createComponentFromSelection = async (plugin, structureRef, query, key) => {
        const component = await plugin.builders.structure.tryCreateComponentFromSelection(structureRef, query, key)
        // 0-atom selections (e.g. a chain/residue that doesn't exist in this
        // structure) resolve successfully but produce an empty component -- surface
        // that plainly instead of leaving it to fail confusingly downstream.
        if(!component) throw new Error(`Selection "${query.label}" matched 0 atoms in this structure`)
        return component.ref
    }

    return {
        getKeywordSelection,
        createAtomGroupSelection,
        createComponentFromSelection
    }

}
