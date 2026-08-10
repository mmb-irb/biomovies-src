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
    // `residueRange` (Phase 7d, [min, max]) uses core.rel.inRange instead of eq --
    // takes priority over `residue` if both are somehow given (callers only ever
    // pass one or the other).
    const createAtomGroupSelection = ({ chain, residue, residueRange } = {}) => {
        const tests = {}
        if(chain !== undefined) tests['chain-test'] = MS.core.rel.eq([MS.ammp('auth_asym_id'), chain])
        if(residueRange !== undefined) {
            tests['residue-test'] = MS.core.rel.inRange([MS.ammp('auth_seq_id'), Number(residueRange[0]), Number(residueRange[1])])
        } else if(residue !== undefined) {
            tests['residue-test'] = MS.core.rel.eq([MS.ammp('auth_seq_id'), Number(residue)])
        }

        const residueLabel = residueRange ? `${residueRange[0]}-${residueRange[1]}` : (residue ?? '*')
        return StructureSelectionQuery(`Chain ${chain ?? '*'} / Residue ${residueLabel}`, MS.struct.modifier.union([
            MS.struct.generator.atomGroups(tests)
        ]))
    }

    // Phase 7d: the common subset of NGL's custom-selection grammar -- a residue
    // number or range, optionally restricted to one chain: '15', '15:A', '10-20',
    // '10-20:A', ':A' (chain only). Deliberately narrow, decided with the user
    // before starting -- NGL's full grammar also supports atom names, insertion
    // codes, and boolean AND/OR/NOT combinators, a much larger parser/compiler this
    // pass doesn't attempt. Anything outside this subset throws a clear "not
    // supported" error naming the accepted syntax, same discipline as
    // getKeywordSelection's own unmapped-keyword error, rather than silently
    // misinterpreting it.
    const RANGE_CHAIN_PATTERN = /^(?:(\d+)(?:-(\d+))?)?(?::(\w+))?$/

    const parseCustomSelection = (text) => {
        const trimmed = (text || '').trim()
        const match = trimmed.match(RANGE_CHAIN_PATTERN)
        if(!match || (match[1] === undefined && match[3] === undefined)) {
            throw new Error(`"${text}" is not a supported custom selection yet -- only a residue number/range with an optional chain is supported (e.g. "10-20:A"), see the molstar-migration plan, Phase 7d`)
        }
        const [, resiStart, resiEnd, chain] = match
        if(resiStart === undefined) return createAtomGroupSelection({ chain })
        if(resiEnd === undefined) return createAtomGroupSelection({ chain, residue: resiStart })
        return createAtomGroupSelection({ chain, residueRange: [resiStart, resiEnd] })
    }

    // Phase 7d: mirrors ngl/useStage.js's own distanceBasedSelection -- everything
    // within `radius` (Angstroms) of `baseQuery`, minus `baseQuery` itself (the
    // "pocket", not the seed), optionally expanded to whole residues. Built from
    // Molstar's own canonical idiom for exactly this, not derived by guesswork --
    // confirmed by reading structure-selection-query.js's own built-in
    // `surroundings`/`surroundingAtoms` queries (`exceptBy({0: includeSurroundings(
    // {0: query, radius, 'as-whole-residues'}), by: query})` verbatim), which also
    // settles a question this pass initially worried about (whether whole-residue
    // expansion should happen before or after subtracting the seed): Molstar's own
    // team puts it *inside* includeSurroundings, so that's the real, intended
    // ordering, not a shortcut. `includeSurroundings` itself does include the seed
    // atoms in its raw result (confirmed by reading its runtime implementation in
    // mol-model/structure/query/queries/modifiers.js -- each seed atom is trivially
    // "within radius" of itself), which is exactly why the exceptBy subtraction is
    // needed at all.
    const createDistanceBasedSelection = (baseQuery, radius, wholeRes) => {
        const expression = MS.struct.modifier.exceptBy({
            0: MS.struct.modifier.includeSurroundings({
                0: baseQuery.expression,
                radius: Number(radius),
                'as-whole-residues': !!wholeRes
            }),
            by: baseQuery.expression
        })
        return StructureSelectionQuery(`${baseQuery.label} (within ${radius}Å)`, expression)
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
        parseCustomSelection,
        createDistanceBasedSelection,
        createComponentFromSelection
    }

}
