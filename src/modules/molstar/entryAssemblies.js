// What a PDB entry holds as deposited and as its biological assembly, before a project is made of it (the describeEntry
// command, commands/projectCommands.js; roadmap item 21). A project shows its structure as deposited unless it was made
// with the assembly (settings.assembly, molstar/useComponents.js structureParams), and for some entries the two differ:
// 6LU7 is one protease with its N3 as deposited and a dimer as its assembly (two copies with the same chain names and
// residue numbers), 1AKE is two copies (chains A and B) as deposited and one as its assembly. Read from the file's own
// recipe for its first assembly (the chains each operator group copies), without building it. Reads the text of an
// mmCIF file only: checked in node.
import { CIF } from 'molstar/lib/mol-io/reader/cif'
import { trajectoryFromMmCIF } from 'molstar/lib/mol-model-formats/structure/mmcif'
import { ModelSymmetry } from 'molstar/lib/mol-model-formats/structure/property/symmetry'
import { Task } from 'molstar/lib/mol-task'

// what a chain holds, in a few words: "protein", "DNA", "ligand"...
const kindOf = (type, subtype) => {
    if(type === 'polymer') {
        if(/polypeptide/i.test(subtype)) return 'protein'
        if(/hybrid/i.test(subtype)) return 'DNA/RNA hybrid'
        if(/polydeoxyribonucleotide/i.test(subtype)) return 'DNA'
        if(/polyribonucleotide/i.test(subtype)) return 'RNA'
        return 'polymer'
    }
    if(type === 'branched') return 'sugar'
    return 'ligand'
}

// a list in words: "A", "A and C", "A, B and C"
const listed = (items) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

// `text`: an mmCIF file. { title, chains: [{ chain, holds, deposited, assembly }], atoms: { deposited, assembly },
// assemblies (how many the entry has), oligomer (the first one's, as the file says: "dimeric"), same, differences
// (in words, empty when the same) }. Water is left out of the chains.
export const describeEntryFile = async (text) => {
    const parsed = await CIF.parse(text).run()
    if(parsed.isError) throw new Error(`The file could not be read: ${parsed.message}`)
    const block = parsed.result.blocks[0]
    const trajectory = await trajectoryFromMmCIF(block).run()
    const model = await Task.resolveInContext(trajectory.getFrameAtIndex(0))

    // each of the model's chains as Mol* has them (label_asym_id): its name in the file (auth_asym_id), what it is, its atoms
    const { chains, chainAtomSegments } = model.atomicHierarchy
    const { entities } = model
    const asyms = new Map()
    for(let i = 0; i < chains._rowCount; i++) {
        const asym = chains.label_asym_id.value(i)
        const entity = entities.getEntityIndex(chains.label_entity_id.value(i))
        const type = entities.data.type.value(entity)
        const description = entities.data.pdbx_description.value(entity)
        const atoms = chainAtomSegments.offsets[i + 1] - chainAtomSegments.offsets[i]
        const known = asyms.get(asym)
        if(known) known.atoms += atoms
        else asyms.set(asym, {
            chain: chains.auth_asym_id.value(i),
            water: type === 'water',
            kind: kindOf(type, entities.subtype.value(entity)),
            name: (Array.isArray(description) ? description.join(', ') : String(description || '')).trim(),
            atoms,
            copies: 0,
            moved: false
        })
    }

    // the first assembly's copies of each (Mol*'s default view: what biomovies showed until 0.10.0)
    const assemblies = ModelSymmetry.Provider.get(model)?.assemblies || []
    const assembly = assemblies[0] || null
    if(assembly) {
        for(const group of assembly.operatorGroups) {
            for(const asym of group.asymIds || [...asyms.keys()]) {
                const entry = asyms.get(asym)
                if(!entry) continue
                entry.copies += group.operators.length
                if(group.operators.some(operator => !operator.isIdentity)) entry.moved = true
            }
        }
    } else {
        for(const entry of asyms.values()) entry.copies = 1
    }

    // by chain name, as selections take them (":A"); a chain's copies are its polymer's (else its most copied part's)
    const byChain = new Map()
    for(const entry of asyms.values()) {
        if(entry.water) continue
        const chain = byChain.get(entry.chain) || { chain: entry.chain, parts: [], copies: 0, moved: false, polymerCopies: null }
        chain.parts.push(entry)
        chain.copies = Math.max(chain.copies, entry.copies)
        if(entry.kind !== 'ligand' && entry.kind !== 'sugar' && chain.polymerCopies === null) chain.polymerCopies = entry.copies
        chain.moved = chain.moved || entry.moved
        byChain.set(entry.chain, chain)
    }
    const chainList = [...byChain.values()].map(chain => {
        const main = chain.parts.find(part => part.kind !== 'ligand' && part.kind !== 'sugar') || chain.parts[0]
        const ligands = chain.parts.filter(part => part !== main && part.kind === 'ligand').length
        const holds = `${main.kind}${main.name ? ` (${main.name.length > 60 ? `${main.name.slice(0, 60)}...` : main.name})` : ''}${ligands ? ` + ${ligands} ligand${ligands === 1 ? '' : 's'}` : ''}`
        return { chain: chain.chain, holds, deposited: 1, assembly: chain.polymerCopies ?? chain.copies, moved: chain.moved }
    })

    let assemblyAtoms = 0
    let depositedAtoms = 0
    for(const entry of asyms.values()) {
        depositedAtoms += entry.atoms
        assemblyAtoms += entry.atoms * entry.copies
    }

    const several = chainList.filter(chain => chain.assembly > 1)
    const missing = chainList.filter(chain => chain.assembly === 0)
    const moved = chainList.filter(chain => chain.assembly === 1 && chain.moved)
    const differences = []
    if(several.length) {
        const counts = [...new Set(several.map(chain => chain.assembly))]
        const which = counts.length === 1
            ? `${counts[0]} copies of chain${several.length === 1 ? '' : 's'} ${listed(several.map(chain => chain.chain))}`
            : listed(several.map(chain => `${chain.assembly} copies of chain ${chain.chain}`))
        differences.push(`the biological assembly holds ${which}, with the same chain names and residue numbers (a selection takes every copy: one copy cannot be framed alone), where the structure as deposited has one`)
    }
    if(missing.length) {
        const kept = chainList.filter(chain => chain.assembly > 0).map(chain => chain.chain)
        differences.push(`the biological assembly leaves out chain${missing.length === 1 ? '' : 's'} ${listed(missing.map(chain => chain.chain))}${kept.length ? `: it is chain${kept.length === 1 ? '' : 's'} ${listed(kept)} of the deposited ${listed(chainList.map(chain => chain.chain))}` : ''}`)
    }
    if(moved.length) differences.push(`the biological assembly places chain${moved.length === 1 ? '' : 's'} ${listed(moved.map(chain => chain.chain))} elsewhere (a symmetry copy)`)

    const oligomers = block.categories.pdbx_struct_assembly
    let oligomer = null
    if(assembly && oligomers) {
        const ids = oligomers.getField('id')
        const details = oligomers.getField('oligomeric_details')
        for(let i = 0; i < oligomers.rowCount; i++) {
            if(ids?.str(i) === assembly.id) oligomer = details?.str(i) || null
        }
    }
    const title = block.categories.struct?.getField('title')?.str(0)?.trim() || null

    return {
        title,
        chains: chainList.map(chain => ({ chain: chain.chain, holds: chain.holds, deposited: chain.deposited, assembly: chain.assembly })),
        atoms: { deposited: depositedAtoms, assembly: assemblyAtoms },
        assemblies: assemblies.length,
        oligomer,
        same: !differences.length,
        differences
    }
}
