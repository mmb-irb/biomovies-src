import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder'
import { StructureSelectionQuery, StructureSelectionQueries } from 'molstar/lib/mol-plugin-state/helpers/structure-selection-query'
import { QueryContext, StructureSelection } from 'molstar/lib/mol-model/structure'

// Only the 14 biomovies selection keywords (globals.js) with a confirmed 1:1 match in
// Molstar's built-in StructureSelectionQueries registry. The other 16 (mostly
// amino-acid property classes NGL bakes in as macros -- hydrophobic/polar/acidic/etc.)
// have no standalone built-in match and are deliberately left unmapped rather than
// guessed (see the molstar-migration plan, Phase 3).
//
// Phase 7c-iii-b: re-keyed from the biomovies display *name* ('Water', 'All', ...) to
// its persisted *id* ('water', '*', ...) -- the real UI (DynamicRepresentation.vue's
// selection dropdown) threads `.id` through `setSelectionRepresentation`, the same
// way every other polymorphic biomovies-value-to-Molstar-name lookup in this
// migration is keyed (resolveColorSchemeName, MOLSTAR_TYPE_BY_REPR). Only affects
// this table's own keys and any manual DevTools testing typed against it -- the
// underlying StructureSelectionQueries values are unchanged.
const KEYWORD_TO_QUERY = {
    '*': StructureSelectionQueries.all,
    backbone: StructureSelectionQueries.backbone,
    sidechain: StructureSelectionQueries.sidechain,
    sidechainAttached: StructureSelectionQueries.sidechainWithTrace,
    protein: StructureSelectionQueries.protein,
    nucleic: StructureSelectionQueries.nucleic,
    water: StructureSelectionQueries.water,
    ion: StructureSelectionQueries.ion,
    ligand: StructureSelectionQueries.ligand,
    sugar: StructureSelectionQueries.branched,
    polymer: StructureSelectionQueries.polymer,
    helix: StructureSelectionQueries.helix,
    sheet: StructureSelectionQueries.beta,
    ring: StructureSelectionQueries.ring
}

export default function useSelections() {

    const getKeywordSelection = (keywordId) => {
        const query = KEYWORD_TO_QUERY[keywordId]
        if(!query) throw new Error(`"${keywordId}" has no confirmed Molstar equivalent yet (see molstar-migration plan, Phase 3)`)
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

    // Phase 7c-iii-b: found a real, destructive bug behind what Phase 3 assumed was
    // just a missing-error-message gap. Molstar's own tryCreateComponentFromSelection
    // (mol-plugin-state/builder/structure.js's tryCreateComponent) does NOT leave an
    // existing tagged node alone when the new query is empty -- it commits the new
    // (empty) selection onto that node FIRST via applyOrUpdateTagged, THEN deletes
    // the node entirely once it sees `elementCount === 0`. The first time a key is
    // used (Phase 3's own only tested scenario) that's harmless, since nothing
    // existed yet to lose. But re-keying an ALREADY-existing component that a live
    // representation is attached to as a *child* node (7c-iii-b's in-place selection-
    // change path) means that delete cascades to the representation too -- its ref
    // then points at a node that no longer exists, and every later mutation on it
    // (color/opacity/radius/further selection changes) silently no-ops, with no way
    // back through the UI. Confirmed live: picking a keyword that matches nothing in
    // the loaded structure (e.g. Nucleic on a protein-only structure) broke every
    // control for that representation, not just that one selection attempt.
    //
    // Fixed by checking emptiness ourselves first, the same way Molstar's own
    // StructureSelectionQuery.getSelection() evaluates a query internally (compile
    // the expression, run it against a QueryContext over the live structure data),
    // and throwing before ever calling into the Molstar builder -- an empty
    // selection is now REJECTED outright, leaving whatever was already selected
    // (and its representation) completely untouched, rather than destroying it.
    const createComponentFromSelection = async (plugin, structureRef, query, key) => {
        const structureData = plugin.state.data.cells.get(structureRef)?.obj?.data
        if(structureData) {
            const result = query.query(new QueryContext(structureData))
            if(StructureSelection.isEmpty(result)) throw new Error(`Selection "${query.label}" matched 0 atoms in this structure`)
        }
        const component = await plugin.builders.structure.tryCreateComponentFromSelection(structureRef, query, key)
        // structureData unavailable (shouldn't happen for any reachable caller) falls
        // through to Molstar's own post-hoc empty check as a fallback safety net.
        if(!component) throw new Error(`Selection "${query.label}" matched 0 atoms in this structure`)
        return component.ref
    }

    return {
        getKeywordSelection,
        createAtomGroupSelection,
        createComponentFromSelection
    }

}
