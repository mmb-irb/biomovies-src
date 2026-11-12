// What a structure holds, for the describeStructure command (modules/commands, roadmap item 9): its chains (what they
// are, their residue numbers, helices and strands), ligands, ions and water, its size, and how many atoms each
// selection keyword of the representation panel matches. Every chain and ligand comes with a selection the panel's
// custom text takes (useSelections.js parseCustomSelection): residue numbers and chain names as in the file
// (auth_seq_id, auth_asym_id). Reads a Mol* Structure only, so it is checked in node on a structure file.
import { StructureElement, StructureProperties as SP, Unit, StructureSelection, QueryContext } from 'molstar/lib/mol-model/structure'
import { Segmentation } from 'molstar/lib/mol-data/int'
import { SecondaryStructureType } from 'molstar/lib/mol-model/structure/model/types'
import { IonNames } from 'molstar/lib/mol-model/structure/model/types/ions'
import { SecondaryStructureProvider } from 'molstar/lib/mol-model-props/computed/secondary-structure'
import { MmcifFormat } from 'molstar/lib/mol-model-formats/structure/mmcif'
import { SyncRuntimeContext } from 'molstar/lib/mol-task/execution/synchronous'
import useSelections from '@/modules/molstar/useSelections'
import { plddtUnavailable } from '@/modules/molstar/plddt'
import { SELECTION_KEYWORDS } from '@/modules/commands/definitions'

// beyond these, a list says how many more there are (the summary goes to the assistant, whose context is not endless)
const MAX_LIGANDS = 100
const MAX_ION_SELECTIONS = 20
// a coarse-grained model (SIRAH: ~5 beads a residue; Martini: 2-4): Mol* knows none of its residues, so it sees no
// protein or nucleic acid, and its residues would be listed as ligands. A chain of at least this many residues, of at
// most this many atoms each on average, with no polymer anywhere, is taken as a coarse-grained chain
const CG_MIN_RESIDUES = 20
const CG_MAX_ATOMS_PER_RESIDUE = 8

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits

// sorted residue numbers as ranges: [1, 2, 3, 7, 8] -> [[1, 3], [7, 8]]
const toRanges = (numbers) => {
    const sorted = [...new Set(numbers)].sort((a, b) => a - b)
    const ranges = []
    for(const n of sorted) {
        const last = ranges[ranges.length - 1]
        if(last && n === last[1] + 1) last[1] = n
        else ranges.push([n, n])
    }
    return ranges
}
// a range as custom selection text, in a chain when it has a name ("10-20:A", "7:A", "10-20")
const rangeSelection = ([first, last], chain) => `${first === last ? first : `${first}-${last}`}${chain ? `:${chain}` : ''}`

// what a polymer is, from its entity's subtype
const polymerType = (subtype) => {
    if(/polypeptide/i.test(subtype)) return 'protein'
    if(/hybrid/i.test(subtype)) return 'DNA/RNA hybrid'
    if(/polydeoxyribonucleotide/i.test(subtype)) return 'DNA'
    if(/polyribonucleotide/i.test(subtype)) return 'RNA'
    return subtype || 'polymer'
}

const entityDescription = (location) => {
    const description = SP.entity.pdbx_description(location)
    const text = Array.isArray(description) ? description.join(', ') : String(description || '')
    return text.trim() || null
}

// The title of an mmCIF file (every structure downloaded by code), else the keywords of a PDB file's HEADER (Mol* keeps
// those, not the TITLE records).
const structureTitle = (structure) => {
    const model = structure.models[0]
    if(!model || !MmcifFormat.is(model.sourceData)) return null
    const db = model.sourceData.data.db
    const title = (db.struct.title.value(0) || '').trim()
    if(title) return title
    const keywords = (db.struct_keywords.pdbx_keywords.value(0) || '').trim()
    return keywords || null
}

// whether two residues of a unit (their ranges of unit indices) are bonded: the residues of one ligand molecule
const bonded = (bonds, [aStart, aEnd], [bStart, bEnd]) => {
    for(let i = bStart; i < bEnd; i++) {
        for(let k = bonds.offset[i]; k < bonds.offset[i + 1]; k++) {
            const j = bonds.b[k]
            if(j >= aStart && j < aEnd) return true
        }
    }
    return false
}

// the secondary structure (from the file when it has one, else computed by DSSP: Mol*'s 'auto'), attached to the
// structure as the cartoons do
const attachSecondaryStructure = async (structure, assetManager) => {
    try {
        await SecondaryStructureProvider.attach({ runtime: SyncRuntimeContext, assetManager }, structure)
        return true
    } catch (e) {
        console.warn(`describeStructure: no secondary structure (${e.message})`)
        return false
    }
}

// how many atoms a keyword of the selection list matches (also a script command's "needs", commands/runner.js)
export const keywordAtomCount = (structure, keyword) => {
    const { resolveSelectionQuery } = useSelections()
    return StructureSelection.unionStructure(resolveSelectionQuery(keyword).query(new QueryContext(structure))).elementCount
}

// how many atoms each keyword of the selection list matches (only those that match some)
const keywordCounts = (structure) => {
    const counts = {}
    for(const keyword of SELECTION_KEYWORDS) {
        try {
            const atoms = keywordAtomCount(structure, keyword)
            if(atoms > 0) counts[keyword] = atoms
        } catch (e) {
            console.warn(`describeStructure: keyword ${keyword}: ${e.message}`)
        }
    }
    return counts
}

// `extra`: what the structure itself does not say (the project's name for it, the trajectory's frames), and Mol*'s
// asset manager for the secondary structure (none in node)
// the chains shown more than once (a biological assembly's copies, each under its own operator): [{ chain, copies }]
export const structureCopies = (structure) => {
    const operators = new Map()
    const location = StructureElement.Location.create(structure)
    for(const unit of structure.units) {
        if(!Unit.isAtomic(unit)) continue
        location.unit = unit
        location.element = unit.elements[0]
        if(SP.entity.type(location) === 'water') continue
        const chain = SP.chain.auth_asym_id(location)
        if(!operators.has(chain)) operators.set(chain, new Set())
        operators.get(chain).add(unit.conformation.operator.name)
    }
    return [...operators].filter(([, names]) => names.size > 1).map(([chain, names]) => ({ chain, copies: names.size }))
}

export const summarizeStructure = async (structure, { name = null, frames = null, assetManager } = {}) => {
    const hasSecondaryStructure = await attachSecondaryStructure(structure, assetManager)
    const chains = new Map()
    const ligands = []
    // the residues that are not a polymer's, by chain: a coarse-grained chain's when there is no polymer (see above)
    const others = new Map()
    const ions = new Map()
    let water = 0
    let residueCount = 0
    const location = StructureElement.Location.create(structure)
    for(const unit of structure.units) {
        if(!Unit.isAtomic(unit)) continue
        location.unit = unit
        const { elements, model } = unit
        const bonds = unit.bonds
        // the ligand the residue before belongs to, while it can go on (a ligand of several residues: a peptide-like
        // inhibitor, a glycan)
        let open = null
        const residues = Segmentation.transientSegments(model.atomicHierarchy.residueAtomSegments, elements)
        while(residues.hasNext) {
            const segment = residues.move()
            location.element = elements[segment.start]
            residueCount++
            const chain = SP.chain.auth_asym_id(location)
            const residue = SP.residue.auth_seq_id(location)
            const atoms = segment.end - segment.start
            const type = SP.entity.type(location)
            const span = [segment.start, segment.end]
            const previous = open
            open = null
            if(type === 'water') {
                water++
                continue
            }
            if(type === 'polymer') {
                const key = `${chain}|${SP.entity.id(location)}`
                let entry = chains.get(key)
                if(!entry) {
                    entry = { chain, type: polymerType(SP.entity.subtype(location)), entity: entityDescription(location), residues: [], atoms: 0, helices: [], strands: [] }
                    chains.set(key, entry)
                }
                entry.residues.push(residue)
                entry.atoms += atoms
                if(hasSecondaryStructure) {
                    const flags = SP.residue.secondary_structure_type(location)
                    if(SecondaryStructureType.is(flags, SecondaryStructureType.Flag.Helix)) entry.helices.push(residue)
                    else if(SecondaryStructureType.is(flags, SecondaryStructureType.Flag.Beta)) entry.strands.push(residue)
                }
                continue
            }
            // non-polymer, branched (carbohydrates), macrolide
            const name = SP.atom.auth_comp_id(location)
            if(IonNames.has(name) && atoms === 1) {
                const ion = ions.get(name) || { name, count: 0, selections: [] }
                ion.count++
                if(ion.selections.length < MAX_ION_SELECTIONS) ion.selections.push(rangeSelection([residue, residue], chain))
                ions.set(name, ion)
                continue
            }
            const other = others.get(chain) || { chain, residues: [], atoms: 0, entity: entityDescription(location) }
            other.residues.push(residue)
            other.atoms += atoms
            others.set(chain, other)
            const entity = SP.entity.id(location)
            // the next residue of a ligand already open: same entity and chain, bonded to the residue before
            if(previous && previous.entity === entity && previous.chain === chain && bonded(bonds, previous.span, span)) {
                const ligand = previous.ligand
                ligand.names.push(name)
                ligand.residues.push(residue)
                ligand.atoms += atoms
                open = { ...previous, span }
                continue
            }
            const ligand = { kind: type === 'branched' ? 'sugar' : 'ligand', chain, names: [name], residues: [residue], atoms, entity: entityDescription(location) }
            ligands.push(ligand)
            open = { ligand, entity, chain, span }
        }
    }

    // a coarse-grained model: its chains listed as chains, not their residues as ligands or ions
    const coarse = chains.size ? [] : [...others.values()]
        .filter(entry => entry.chain && new Set(entry.residues).size >= CG_MIN_RESIDUES && entry.atoms / entry.residues.length <= CG_MAX_ATOMS_PER_RESIDUE)
        .sort((a, b) => a.chain.localeCompare(b.chain))
    const coarseChains = new Set(coarse.map(entry => entry.chain))
    for(const entry of coarse) chains.set(entry.chain, { chain: entry.chain, type: 'coarse-grained', entity: entry.entity, residues: entry.residues, atoms: entry.atoms, helices: [], strands: [] })
    const notCoarse = (item) => !coarseChains.has(item.chain)

    const chainList = [...chains.values()].map(entry => {
        const ranges = toRanges(entry.residues)
        return {
            chain: entry.chain,
            // a chain with no name cannot be named in a custom selection: its residues can
            selection: entry.chain ? `:${entry.chain}` : ranges.map(range => rangeSelection(range, '')).join(', '),
            type: entry.type,
            entity: entry.entity,
            residues: new Set(entry.residues).size,
            atoms: entry.atoms,
            // where the numbering is not continuous (missing residues)
            ranges: ranges.map(range => rangeSelection(range, entry.chain)),
            helices: toRanges(entry.helices).map(range => rangeSelection(range, entry.chain)),
            strands: toRanges(entry.strands).map(range => rangeSelection(range, entry.chain))
        }
    })

    // a ligand of one residue is named by it ("HEM"), of several by them ("02J-ALA-VAL-LEU-PJE-010")
    const ligandList = ligands.filter(notCoarse).map(ligand => {
        const ranges = toRanges(ligand.residues)
        return {
            name: ligand.names.join('-'),
            kind: ligand.kind,
            chain: ligand.chain,
            residues: ranges.map(([first, last]) => first === last ? `${first}` : `${first}-${last}`).join(', '),
            selection: ranges.map(range => rangeSelection(range, ligand.chain)).join(', '),
            atoms: ligand.atoms,
            entity: ligand.entity
        }
    })

    const box = structure.boundary.box
    const summary = {
        name,
        title: structureTitle(structure),
        atoms: structure.elementCount,
        residues: residueCount,
        // Ångströms: the radius of the sphere around every atom, and the extent along x, y and z
        radius: round(structure.boundary.sphere.radius),
        size: [0, 1, 2].map(i => round(box.max[i] - box.min[i])),
        chains: chainList,
        ligands: ligandList.slice(0, MAX_LIGANDS),
        ions: [...ions.values()],
        water,
        keywords: keywordCounts(structure),
        frames: frames || null
    }
    if(ligandList.length > MAX_LIGANDS) summary.moreLigands = ligandList.length - MAX_LIGANDS
    if(coarse.length) {
        const perResidue = round(coarse.reduce((sum, entry) => sum + entry.atoms, 0) / coarse.reduce((sum, entry) => sum + entry.residues.length, 0))
        summary.coarseGrained = `A coarse-grained model (about ${perResidue} beads per residue; ${coarse.length} chain${coarse.length === 1 ? '' : 's'}): Mol* does not see its chains as protein or nucleic acid. Select them by chain (":A") or residue numbers, not by keyword: Mol* misreads their beads (protein, nucleic and polymer match none of them; ligand, ion or lipid match some). Draw them with spacefill or surface, coloured by chain or uniform; cartoon, ball and stick, licorice and the secondary structure need atoms a coarse-grained model does not have.`
    } else if(!hasSecondaryStructure) summary.secondaryStructure = 'not available'
    // the plddt colour scheme (molstar/plddt.js)
    const plddt = plddtUnavailable(structure)
    if(plddt) summary.plddt = `not available: ${plddt.reason}`
    return summary
}
