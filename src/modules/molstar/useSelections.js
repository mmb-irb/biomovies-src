import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder'
import { StructureSelectionQuery, StructureSelectionQueries } from 'molstar/lib/mol-plugin-state/helpers/structure-selection-query'
import { QueryContext, StructureSelection, StructureElement, StructureProperties, Unit } from 'molstar/lib/mol-model/structure'
import { OrderedSet } from 'molstar/lib/mol-data/int'
import globals from '@/globals'
import { blankChainOf } from '@/modules/structure/blankChains'

// A selection that is not valid or matches no atoms. Its message names what was asked, as the user wrote or chose it
// (the project's rule), so it can be shown as it is; errors of any other kind are not selection errors.
export class SelectionError extends Error {
    constructor(message) {
        super(message)
        this.name = 'SelectionError'
    }
}

// the syntax of a custom selection, said in the errors (the panel's tooltip says the same, DynamicRepresentation.vue)
const CUSTOM_SYNTAX = 'Use a residue (10, -5, 52A:H), a range (10-20, -7--6), a chain (:A), residues in a chain (10-20:A), one atom (10:A.C2) or a keyword, in one chain too (ligand, water:A); separate terms with commas and start with "not" to invert the selection.'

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
    // membrane lipids: Mol* knows them by their residue names (POPC, DPPC, CHL...: mol-model/structure/model/types/lipids.js)
    lipid: StructureSelectionQueries.lipid,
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
    // `insCode`: one residue's insertion code (52A: 52 and A), else any
    const createAtomGroupSelection = ({ chain, residue, residueRange, insCode } = {}) => {
        const tests = {}
        if(chain !== undefined) tests['chain-test'] = MS.core.rel.eq([MS.ammp('auth_asym_id'), chain])
        if(residueRange !== undefined) {
            tests['residue-test'] = MS.core.rel.inRange([MS.ammp('auth_seq_id'), Number(residueRange[0]), Number(residueRange[1])])
        } else if(residue !== undefined) {
            const number = MS.core.rel.eq([MS.ammp('auth_seq_id'), Number(residue)])
            tests['residue-test'] = insCode ? MS.core.logic.and([number, MS.core.rel.eq([MS.ammp('pdbx_PDB_ins_code'), insCode])]) : number
        }

        const residueLabel = residueRange ? `${residueRange[0]}-${residueRange[1]}` : (residue ?? '*')
        return StructureSelectionQuery(`Chain ${chain ?? '*'} / Residue ${residueLabel}`, MS.struct.modifier.union([
            MS.struct.generator.atomGroups(tests)
        ]))
    }

    // User-requested grammar extension (this used to be a deliberately narrow
    // subset -- a single residue number/range with an optional chain -- decided
    // with the user at the time). Now also supports:
    // - a leading 'not' negating the WHOLE selection (every other term
    //   combined), not per-term -- "not :M" reads as "everything except chain
    //   M", matching the user's own example, via `exceptBy` against
    //   `StructureSelectionQueries.all` (the same "*"/all-atoms query
    //   'all' resolves to elsewhere in this file).
    // - comma-separated terms, unioned together (Molstar's own
    //   `struct.combinator.merge`, the same idiom Molstar's own built-in
    //   PyMOL/VMD/Jmol selection transpilers use for their own OR operator --
    //   confirmed by reading mol-script/transpilers/*/operators.js) -- each
    //   term is independently one of the shapes below.
    // - one atom within one residue/chain ('10:A.C2'), on top of the
    //   pre-existing residue/range/chain-only term shape.
    // Residue numbers can be negative (a nucleosome's DNA, -73 to 73: "-7--6" is -7 to -6), and one residue can carry
    // its insertion code ("52A:H"; roadmap item 26, the sequence strip writes them).
    const RANGE_CHAIN_PATTERN = /^(?:(-?\d+)([A-Za-z]?)(?:-(-?\d+))?)?(?::(\w+))?$/
    // A keyword among the terms, alone ("ligand, 25:A") or limited to one chain ("water:A": the waters of chain A;
    // roadmap item 26).
    const KEYWORD_TERM_PATTERN = /^([A-Za-z*]+)(?::(\w+))?$/
    const KEYWORD_IDS = Object.fromEntries(Object.keys(KEYWORD_TO_QUERY).map(id => [id.toLowerCase(), id]))
    // Atom name only excludes ',' (a term separator) and '.' (this pattern's
    // own field separator) -- otherwise deliberately permissive, real atom
    // names use characters like "'" and "*" (e.g. "C1'", "O5*").
    const ATOM_TERM_PATTERN = /^(-?\d+):(\w+)\.([^.,]+)$/

    // One atom, identified the same way parseAtomSelector's own
    // createAtomSelectorQuery does -- `label_atom_id`, not `auth_atom_id`,
    // matching that established, already-confirmed-correct fix (see its own
    // comment above for why) -- but with no model-index test: that parser's
    // own selector strings are measurement-specific (exactly one atom,
    // produced from a live pick, always disambiguated by model), while this
    // one is a representation's own custom selection over the current model.
    const createAtomNameSelection = ({ chain, residue, atomName }) => (
        StructureSelectionQuery(`Chain ${chain} / Residue ${residue} / Atom ${atomName}`, MS.struct.modifier.union([
            MS.struct.generator.atomGroups({
                'chain-test': MS.core.rel.eq([MS.ammp('auth_asym_id'), chain]),
                'residue-test': MS.core.rel.eq([MS.ammp('auth_seq_id'), Number(residue)]),
                'atom-test': MS.core.rel.eq([MS.ammp('label_atom_id'), atomName])
            })
        ]))
    )

    // a keyword's atoms, those of one chain when it is given
    const createKeywordSelection = (keyword, chain) => {
        const query = KEYWORD_TO_QUERY[keyword]
        if(chain === undefined) return query
        return StructureSelectionQuery(`${query.label} / Chain ${chain}`, MS.struct.modifier.intersectBy({
            0: query.expression,
            by: MS.struct.generator.atomGroups({ 'chain-test': MS.core.rel.eq([MS.ammp('auth_asym_id'), chain]) })
        }))
    }

    const parseSelectionTerm = (term) => {
        const atomMatch = term.match(ATOM_TERM_PATTERN)
        if(atomMatch) {
            const [, residue, chain, atomName] = atomMatch
            return createAtomNameSelection({ chain, residue, atomName })
        }
        const keywordMatch = term.match(KEYWORD_TERM_PATTERN)
        const keyword = keywordMatch && KEYWORD_IDS[keywordMatch[1].toLowerCase()]
        if(keyword) return createKeywordSelection(keyword, keywordMatch[2])
        const match = term.match(RANGE_CHAIN_PATTERN)
        if(!match || (match[1] === undefined && match[4] === undefined) || (match[2] && match[3] !== undefined)) {
            throw new SelectionError(`"${term}" is not a valid selection. ${CUSTOM_SYNTAX}`)
        }
        const [, resiStart, insCode, resiEnd, chain] = match
        if(resiStart === undefined) return createAtomGroupSelection({ chain })
        if(resiEnd === undefined) return createAtomGroupSelection({ chain, residue: resiStart, insCode: insCode || undefined })
        return createAtomGroupSelection({ chain, residueRange: [resiStart, resiEnd] })
    }

    const NOT_PREFIX_PATTERN = /^not\s+/i

    const parseCustomSelection = (text) => {
        const trimmed = (text || '').trim()
        // Real bug found by the user's own manual testing: clearing the custom-
        // selection text box (down to empty, or just whitespace) threw "not a
        // supported custom selection" instead of showing the whole structure --
        // matches every other "no selection yet" state elsewhere (a brand-new
        // representation's own default, the '*' keyword) rather than treating
        // an empty box as an error.
        if(!trimmed) return getKeywordSelection('*')
        const negated = NOT_PREFIX_PATTERN.test(trimmed)
        const body = trimmed.replace(NOT_PREFIX_PATTERN, '')
        const terms = body.split(',').map(t => t.trim()).filter(t => t.length > 0)
        if(!terms.length) {
            throw new SelectionError(`"${trimmed}" is not a valid selection. ${CUSTOM_SYNTAX}`)
        }
        const queries = terms.map(parseSelectionTerm)
        const merged = queries.length === 1 ? queries[0] : StructureSelectionQuery(
            body,
            MS.struct.combinator.merge(queries.map(q => MS.struct.modifier.union([q.expression])))
        )
        if(!negated) return merged
        // Mol*'s "all" is every atom on its own (Singletons): subtracted from, it was 79 000 subtractions, one per atom
        // (2.7 s on a membrane; with a trajectory again at every frame: the editor almost hung, 2026-11-06). As one
        // structure (union), one subtraction: 3 ms.
        return StructureSelectionQuery(`Not ${body}`, MS.struct.modifier.exceptBy({
            0: MS.struct.modifier.union([StructureSelectionQueries.all.expression]),
            by: merged.expression
        }))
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
            if(StructureSelection.isEmpty(result)) throw new SelectionError(`Selection "${query.label}" matched 0 atoms in this structure`)
        }
        const component = await plugin.builders.structure.tryCreateComponentFromSelection(structureRef, query, key)
        // structureData unavailable (shouldn't happen for any reachable caller) falls
        // through to Molstar's own post-hoc empty check as a fallback safety net.
        if(!component) throw new SelectionError(`Selection "${query.label}" matched 0 atoms in this structure`)
        return component.ref
    }

    // Phase 7i: the real parser this migration had deferred since Phase 3 --
    // every other measurement/label fix so far worked by reading a Loci back
    // off an already-live Molstar node (cloning), which doesn't apply when
    // redrawing from scratch (project reopen, undo/redo) with nothing drawn
    // yet. NGL's own persisted single-atom selector (structure/useLabels.js's
    // createLabel, structure/useMeasurements.js's createDistance/createAngle,
    // built in ngl/mouseObserver.js as `${resnum}:${chain}.${atomname}/${model}`,
    // confirmed by reading every producer of this string) is a much narrower
    // grammar than NGL's own full selection language -- exactly one atom, no
    // boolean combinators -- so this is deliberately its own small parser, not
    // an extension of parseCustomSelection above (a different grammar for a
    // different purpose, residue/range selections for whole representations).
    // `chain` can be the literal string "unnamed" -- ngl/mouseObserver.js's own
    // chainImpostor substitutes that for a genuinely empty chain id at pick
    // time (NGL has no chain concept for such atoms, but this string format
    // needs a non-empty placeholder) -- mapped back to '' here, the real
    // auth_asym_id value an unnamed-chain atom actually has.
    //
    // Residue number allows an optional leading '-' -- a real gap found while
    // closing out this parser's own deliberately-narrow scope: NGL's own
    // producer (mouseObserver.js) interpolates `pickingProxy.atom.resno`
    // (a plain signed int) into this string with no guard, and real PDB files
    // occasionally do have negative residue numbers (engineered constructs,
    // pro-peptide numbering). Model index deliberately stays unsigned --
    // nothing produces a negative one.
    // A structure shown with several copies (a biological assembly; roadmap item 21, option B): `@operator` names the
    // copy the atom is on ("145:A.SG/0@ASM_2", Mol*'s operator names); a selector without it (saved before, or on a
    // structure with one copy) takes the first copy (it used to take every copy: a label drawn midway between them).
    const ATOM_SELECTOR_PATTERN = /^(-?\d+):([^.]+)\.([^/]+)\/(\d+)(?:@(\S+))?$/

    const parseAtomSelector = (selector) => {
        const match = (selector || '').match(ATOM_SELECTOR_PATTERN)
        if(!match) throw new Error(`"${selector}" is not a supported atom selector (see molstar-migration plan, Phase 7i)`)
        const [, residue, chain, atomName, model, operator] = match
        // saved on a chain with no name (" " as Mol* read a PDB's blank column, or "unnamed"): the letter it was given
        // since (structure/blankChains.js); still blank when the file's chains were not renamed
        const blank = chain === 'unnamed' || !chain.trim()
        const named = blank ? blankChainOf(Number(residue)) : null
        return { residue: Number(residue), chain: named || (blank ? (chain === 'unnamed' ? '' : chain) : chain), atomName, model: Number(model), operator: operator || null }
    }

    // Phase 7i follow-up: `auth_atom_id` (this pass's own first draft) turned
    // out to be a real, confirmed-live bug too, found by the user's own manual
    // testing -- consistently 0 atoms matched for every real measurement/label
    // tested, always on an atom named "O" specifically (every test case they
    // tried). Root-caused by grepping every REAL, shipped Molstar built-in
    // query that matches a specific atom name by string equality
    // (structure-selection-query.js's own protein/nucleic/backbone/disulfide/
    // salt-bridge definitions, e.g. `core.rel.eq([ammp('label_atom_id'), 'CA'])`,
    // `'N'`, `'P'`) -- every single one uses `label_atom_id`, NONE uses
    // `auth_atom_id`, for this exact purpose. `auth_atom_id` (the raw,
    // author-provided PDB text) can retain PDB-specific formatting quirks
    // `label_atom_id` (the cleaned, mmCIF-normalized name Molstar's own
    // built-ins consistently rely on) does not -- switched to match that
    // established, working precedent instead of the untested guess.
    //
    // Model-index re-added (proactive follow-up, closing the gap the comment
    // above used to leave open): dropped for one diagnostic pass while the
    // real `auth_atom_id`/`label_atom_id` bug above was being isolated, on
    // the reasoning that two unverified query pieces at once would make that
    // bug harder to pin down. Now that `label_atom_id` is confirmed correct
    // by the user's own re-test, safe to bring back -- using `MS.acp`, not
    // `MS.ammp` (this migration's own already-confirmed fix elsewhere in this
    // file: `modelIndex` lives under `structure-query.js`'s `atomProperty.core`
    // section, reached via `MS.acp`, not the `atomProperty.macromolecular`
    // section `MS.ammp` reaches -- the exact bug that produced
    // `_ammp[p] is not a function` the first time `modelIndex` was added).
    //
    // A second, real, confirmed-live bug in that re-add, found by the user's
    // own manual testing (every single measurement/label on a real project
    // reopen started throwing "matched 0 atoms" again): despite its name,
    // `MS.acp('modelIndex')` is NOT zero-based -- confirmed by reading its
    // runtime implementation (mol-script/runtime/query/table.js maps it to
    // `StructureProperties.unit.model_index`, which mol-model/structure/
    // structure/properties.js defines as the exact same raw field as
    // `model_num`, `l.unit.model.modelNum` -- the 1-based mmCIF/PDB model
    // number, not a true zero-based index despite the property's own name).
    // `parseAtomSelector`'s own `model` field is zero-based, matching NGL's
    // own `/model` selector-string convention (confirmed via NGL's own mmCIF
    // import subtracting 1 from the raw model attribute before ever building
    // a selection string) -- so comparing it directly against
    // `modelIndex`/`model_num` was off by exactly one for every single-model
    // file (`model_num` is 1, the persisted selector's `model` is 0, `1 == 0`
    // never matches), not just a genuinely multi-model edge case. Fixed by
    // comparing against `model + 1` instead.
    //
    // The model is no longer matched at all (2026-10-15). Every structure of this app is built from ONE model (the
    // first model of the file, or one frame of the trajectory), so the model part never selects anything -- but for a
    // trajectory `model_num` is the FRAME (Molstar numbers the frames of TrajectoryFromModelAndCoordinates as models),
    // so a measurement/label picked on frame 87 was saved as `.../87` and matched 0 atoms whenever the structure was on
    // another frame (e.g. on reopening the project, at frame 0). Saved selectors keep their `/model` part (still
    // parsed); mouseObserver.js now writes 0 there.
    const createAtomSelectorQuery = (selector) => {
        const { residue, chain, atomName, operator } = parseAtomSelector(selector)
        const atom = MS.core.rel.eq([MS.ammp('label_atom_id'), atomName])
        return StructureSelectionQuery(`Atom ${selector}`, MS.struct.modifier.union([
            MS.struct.generator.atomGroups({
                'chain-test': MS.core.rel.eq([MS.ammp('auth_asym_id'), chain]),
                'residue-test': MS.core.rel.eq([MS.ammp('auth_seq_id'), residue]),
                'atom-test': operator ? MS.core.logic.and([atom, MS.core.rel.eq([MS.acp('operatorName'), operator])]) : atom
            })
        ]))
    }

    // Resolves straight to a Loci (not a component ref, unlike
    // createComponentFromSelection above) -- addDistance/addAngle/addLabel
    // (molstar/useMeasurements.js) take a live Loci directly, the same shape a
    // real click-pick already produces. Reuses the exact evaluate-then-check-
    // emptiness idiom createComponentFromSelection already established
    // (StructureSelectionQuery.query() + QueryContext, StructureSelection.isEmpty)
    // rather than a second way of running a query, then converts via
    // StructureSelection.toLociWithSourceUnits -- the same conversion
    // Bundle.fromLoci's own serializeLoci uses in reverse (confirmed by reading
    // mol-model/structure/structure/element/bundle.js), so the result is exactly
    // as usable as a real pick's own loci to every caller downstream.
    const getLociForAtomSelector = (plugin, structureRef, selector) => {
        const structureData = plugin.state.data.cells.get(structureRef)?.obj?.data
        if(!structureData) throw new Error(`No structure data found for ref "${structureRef}"`)
        const query = createAtomSelectorQuery(selector)
        const result = query.query(new QueryContext(structureData))
        if(StructureSelection.isEmpty(result)) throw new SelectionError(`Atom selector "${selector}" matched 0 atoms in this structure`)
        const loci = StructureSelection.toLociWithSourceUnits(result)
        // one atom: of several copies, the first
        if(StructureElement.Loci.size(loci) <= 1) return loci
        const first = loci.elements[0]
        return StructureElement.Loci(loci.structure, [{ unit: first.unit, indices: OrderedSet.ofSingleton(OrderedSet.start(first.indices)) }])
    }

    // Real bug found by the user's own manual testing: a custom residue/chain
    // selection ("10-22", ":A", ...) survived a project save but came back
    // invisible on reopen (and stayed "dead" afterward -- changing its style
    // did nothing, only re-saving with a *different* selection and reopening
    // again brought it back), throwing `getKeywordSelection`'s own "has no
    // confirmed Molstar equivalent yet" error. Root cause:
    // `useRepresentations.js`'s own live "change selection" path
    // (setSelectionRepresentation) already tries `getKeywordSelection` first
    // and falls back to `parseCustomSelection` for anything not in the keyword
    // table -- that's the working path the user described ("working properly
    // when it's created"). `commonRepresentations.js`'s `cloneRepresentation`
    // (the reopen-a-saved-project / clone-a-clip path) called
    // `getKeywordSelection` directly, with no such fallback, so it threw for
    // every custom selection and the representation never got (re)created at
    // all. Lifted the resolution logic here, the shared base both files
    // already import through, so there's one canonical "try the keyword table,
    // fall back to the free-text parser" resolver instead of two copies that
    // can (and just did) diverge.
    const resolveSelectionQuery = (text) => {
        try {
            return getKeywordSelection(text)
        } catch (e) {
            return parseCustomSelection(text)
        }
    }

    // A representation's selection as stored and drawn (structure/stageDiff.js reprSelection): a keyword id ('*',
    // 'ligand', ...), custom text ('10-20:A', ...) or, for a distance-based selection, the descriptor
    // { distBased: true, base: <custom text>, distance: <Å>, wholeRes } (DynamicRepresentation.vue). The live change
    // (useRepresentations.js setSelectionRepresentation) and the redraw from storage (commonRepresentations.js
    // cloneRepresentation: reopening, undo / redo, cloned clips, transitions) both resolve through here. The redraw used
    // to hand the descriptor to the text parser, which failed on it: a distance-based selection disappeared every time.
    const isDistanceSelection = (selection) => !!selection && typeof selection === 'object' && !!selection.distBased
    const resolveRepresentationSelection = (selection) => isDistanceSelection(selection)
        ? createDistanceBasedSelection(resolveSelectionQuery(selection.base), selection.distance, selection.wholeRes)
        : resolveSelectionQuery(selection)

    // the chains of a structure as a custom selection names them (auth_asym_id), in order
    const chainIds = (structure) => {
        const ids = []
        const location = StructureElement.Location.create(structure)
        for(const unit of structure.units) {
            if(!Unit.isAtomic(unit)) continue
            location.unit = unit
            location.element = unit.elements[0]
            const id = StructureProperties.chain.auth_asym_id(location)
            if(!ids.includes(id)) ids.push(id)
        }
        return ids
    }

    // Checks a selection (any shape resolveRepresentationSelection takes) against a structure before it is stored or
    // drawn. Throws a SelectionError naming what was asked when it is not valid or matches no atoms (the project's rule:
    // a keyword by its name in the panel, custom text as typed, with the structure's chains); otherwise returns the
    // number of atoms it matches (null when there is no structure to count them in).
    const checkSelection = (plugin, structureRef, selection) => {
        const structure = plugin?.state?.data?.cells?.get(structureRef)?.obj?.data
        const count = (query) => structure ? StructureSelection.unionStructure(query.query(new QueryContext(structure))).elementCount : null
        const noAtoms = (asked) => {
            const keyword = KEYWORD_TO_QUERY[asked] ? globals.selection.find(item => item.id === asked) : null
            if(keyword) return new SelectionError(`No atoms match "${keyword.name}" in this structure.`)
            const chains = chainIds(structure).map(id => id || '(no name)')
            return new SelectionError(`No atoms match "${(asked || '').trim()}" in this structure. Its chains: ${chains.join(', ')}.`)
        }
        // each term of a custom text matches atoms: "water:Z, 25:A" drew 25:A and said nothing of water:Z
        const checkTerms = (text) => {
            const trimmed = (text || '').trim()
            if(!structure || !trimmed || KEYWORD_TO_QUERY[trimmed]) return
            const terms = trimmed.replace(NOT_PREFIX_PATTERN, '').split(',').map(t => t.trim()).filter(t => t.length > 0)
            if(terms.length < 2) return
            const empty = terms.find(term => count(parseSelectionTerm(term)) === 0)
            if(empty === undefined) return
            const chains = chainIds(structure).map(id => id || '(no name)')
            throw new SelectionError(`No atoms match "${empty}" (in "${trimmed}") in this structure. Its chains: ${chains.join(', ')}.`)
        }
        if(isDistanceSelection(selection)) {
            const base = resolveSelectionQuery(selection.base)
            if(count(base) === 0) throw noAtoms(selection.base)
            checkTerms(selection.base)
            const atoms = count(createDistanceBasedSelection(base, selection.distance, selection.wholeRes))
            if(atoms === 0) throw new SelectionError(`No atoms are within ${selection.distance} Å of "${(selection.base || '').trim() || 'All'}" in this structure.`)
            return atoms
        }
        const atoms = count(resolveSelectionQuery(selection))
        if(atoms === 0) throw noAtoms(selection)
        checkTerms(selection)
        return atoms
    }

    return {
        getKeywordSelection,
        createAtomGroupSelection,
        parseCustomSelection,
        resolveSelectionQuery,
        resolveRepresentationSelection,
        checkSelection,
        createDistanceBasedSelection,
        createComponentFromSelection,
        getLociForAtomSelector
    }

}
