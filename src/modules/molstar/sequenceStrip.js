// The sequence strip (roadmap item 26; SequenceStrip.vue): the chains of a structure as the strip lists them, the
// residues a representation's selection draws, whole or in part, and the atoms of residues to light on the stage.
// Chains by auth_asym_id and residues by auth_seq_id (and insertion code), as a custom selection names them
// (useSelections.js); in an assembly the copies of a chain are one chain, as a selection takes them.
import { QueryContext, StructureSelection, StructureElement, StructureProperties as SP, Unit } from 'molstar/lib/mol-model/structure'
import { OrderedSet, Segmentation } from 'molstar/lib/mol-data/int'
import { getProteinOneLetterCode, getDnaOneLetterCode, getRnaOneLetterCode } from 'molstar/lib/mol-model/sequence/constants'

export const residueKey = (chain, seq, ins) => `${chain}:${seq}${ins || ''}`
export const waterKey = (chain) => `${chain}:water`

// each residue of `structure` (a copy in an assembly as many times as it is there): (location at its first atom, the
// unit, its range in the unit's elements)
const eachResidue = (structure, callback) => {
    const location = StructureElement.Location.create(structure)
    for(const unit of structure.units) {
        if(!Unit.isAtomic(unit)) continue
        location.unit = unit
        const residues = Segmentation.transientSegments(unit.model.atomicHierarchy.residueAtomSegments, unit.elements)
        while(residues.hasNext) {
            const segment = residues.move()
            location.element = unit.elements[segment.start]
            callback(location, unit, segment.start, segment.end)
        }
    }
}

const keyAt = (location) => residueKey(SP.chain.auth_asym_id(location), SP.residue.auth_seq_id(location), SP.residue.pdbx_PDB_ins_code(location))

// a polymer residue's letter: an amino acid, else a nucleotide, else X
const letterOf = (comp) => {
    const protein = getProteinOneLetterCode(comp)
    if(protein !== 'X') return protein
    const dna = getDnaOneLetterCode(comp)
    if(dna !== 'X') return dna
    return getRnaOneLetterCode(comp)
}

// { chains: [{ id, residues: [{ key, seq, num, letter, comp }], others: [{ key, label, comp }], water: { key, keys } | null }],
//   atoms: Map(key -> atoms in the structure), waterOf: Map(water residue key -> its chain's water block key),
//   info: Map(key -> { chain, num, ins, water }), ordered: Map(chain -> its residues' keys by number and insertion code) }
const sequences = new WeakMap()
export const sequencesOf = (structure) => {
    if(sequences.has(structure)) return sequences.get(structure)
    const chains = new Map()
    const atoms = new Map()
    const waterOf = new Map()
    const info = new Map()
    eachResidue(structure, (location, unit, start, end) => {
        const key = keyAt(location)
        const seen = atoms.has(key)
        atoms.set(key, (atoms.get(key) || 0) + end - start)
        if(seen) return
        const id = SP.chain.auth_asym_id(location)
        let chain = chains.get(id)
        if(!chain) chains.set(id, chain = { id, residues: [], others: [], water: null })
        const type = SP.entity.type(location)
        const comp = SP.atom.label_comp_id(location)
        const seq = SP.residue.auth_seq_id(location)
        const ins = SP.residue.pdbx_PDB_ins_code(location)
        info.set(key, { chain: id, num: seq, ins: ins || '', water: type === 'water' })
        if(type === 'polymer') chain.residues.push({ key, seq: `${seq}${ins || ''}`, num: seq, letter: letterOf(comp), comp })
        else if(type === 'water') {
            if(!chain.water) chain.water = { key: waterKey(id), keys: [] }
            chain.water.keys.push(key)
            waterOf.set(key, chain.water.key)
        } else chain.others.push({ key, label: `${comp} ${seq}${ins || ''}`, comp })
    })
    const ordered = new Map([...chains.keys()].map(id => [id, []]))
    info.forEach((residue, key) => ordered.get(residue.chain).push(key))
    ordered.forEach(keys => keys.sort((a, b) => info.get(a).num - info.get(b).num || (info.get(a).ins < info.get(b).ins ? -1 : info.get(a).ins > info.get(b).ins ? 1 : 0)))
    const result = { chains: [...chains.values()], atoms, waterOf, info, ordered }
    sequences.set(structure, result)
    return result
}

// the residues `query` (a StructureSelectionQuery) takes in `structure`: Map(key -> 'whole' | 'part'), a water block's
// key included (whole: every water)
export const drawnResidues = (structure, query) => {
    const { atoms, chains } = sequencesOf(structure)
    const selected = StructureSelection.unionStructure(query.query(new QueryContext(structure)))
    const counts = new Map()
    eachResidue(selected, (location, unit, start, end) => {
        const key = keyAt(location)
        counts.set(key, (counts.get(key) || 0) + end - start)
    })
    const drawn = new Map()
    counts.forEach((count, key) => drawn.set(key, count >= (atoms.get(key) || 0) ? 'whole' : 'part'))
    chains.forEach(chain => {
        if(!chain.water) return
        const taken = chain.water.keys.filter(key => drawn.has(key)).length
        if(taken) drawn.set(chain.water.key, taken === chain.water.keys.length ? 'whole' : 'part')
    })
    return drawn
}

// the atoms of the residues `keys` in `structure` (a water block's key: its waters), as a Loci to light on the stage
export const lociOfResidues = (structure, keys) => {
    const { chains } = sequencesOf(structure)
    const wanted = new Set()
    keys.forEach(key => {
        const water = chains.find(chain => chain.water?.key === key)?.water
        if(water) water.keys.forEach(k => wanted.add(k))
        else wanted.add(key)
    })
    const byUnit = new Map()
    eachResidue(structure, (location, unit, start, end) => {
        if(!wanted.has(keyAt(location))) return
        if(!byUnit.has(unit)) byUnit.set(unit, [])
        const indices = byUnit.get(unit)
        for(let i = start; i < end; i++) indices.push(i)
    })
    const elements = [...byUnit.entries()].map(([unit, indices]) => ({ unit, indices: OrderedSet.ofSortedArray(indices) }))
    return StructureElement.Loci(structure, elements)
}

// the residue key of the first atom of a Loci (what the mouse is over on the stage), or null
export const residueOfLoci = (loci) => {
    if(!StructureElement.Loci.is(loci) || StructureElement.Loci.isEmpty(loci)) return null
    const location = StructureElement.Loci.getFirstLocation(loci)
    if(!location || !Unit.isAtomic(location.unit)) return null
    return keyAt(location)
}

// The residues `keys` (a Set of residue keys) as custom selection text, the shortest of:
// - the residues, by chain: ranges of residue numbers ("1-24:A, 26-99:A, 902:B"; a range only where no residue left out
//   has a number in it, ligands and waters included), a chain's waters as "water:A" when they are all in, a residue
//   with an insertion code alone as "52A:H";
// - "not " and the residues left out, written the same way.
// Never a whole chain as ":B" (it takes the chain's ligands and waters too). null: every residue of the structure (the
// "Everything" keyword). When only some of the residues sharing a number are in (insertion codes), the plain one is
// written by its number, which takes them all.
export const selectionTextOf = (structure, keys) => {
    const { chains, info, ordered } = sequencesOf(structure)
    const outside = new Set([...info.keys()].filter(key => !keys.has(key)))
    if(!outside.size) return null
    const termsOf = (set) => {
        const terms = []
        chains.forEach(chain => {
            const where = chain.id ? `:${chain.id}` : ''
            const waters = chain.water?.keys || []
            const allWaters = waters.length > 0 && waters.every(key => set.has(key))
            let run = null
            const flush = () => {
                if(!run) return
                terms.push(run.from === run.to ? `${run.from}${run.ins}${where}` : `${run.from}-${run.to}${where}`)
                run = null
            }
            // the chain's residues in groups of one number
            const list = ordered.get(chain.id).filter(key => !(allWaters && info.get(key).water))
            for(let i = 0; i < list.length;) {
                const num = info.get(list[i]).num
                let j = i
                while(j < list.length && info.get(list[j]).num === num) j++
                const group = list.slice(i, j)
                const taken = group.filter(key => set.has(key))
                if(taken.length === group.length) {
                    // a residue alone in its run keeps its insertion code; in a longer run its number is enough
                    if(run) { run.to = num; run.ins = '' }
                    else run = { from: num, to: num, ins: group.length === 1 ? info.get(group[0]).ins : '' }
                } else {
                    flush()
                    taken.forEach(key => terms.push(`${num}${info.get(key).ins}${where}`))
                }
                i = j
            }
            flush()
            if(allWaters) terms.push(`water${where}`)
        })
        return terms.join(', ')
    }
    const inside = termsOf(keys)
    const notOutside = `not ${termsOf(outside)}`
    return notOutside.length < inside.length ? notOutside : inside
}
