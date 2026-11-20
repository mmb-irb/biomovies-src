// Chains with no name in a PDB file (the user, 2026-11-20: a simulation's PDB, every chain column blank): Mol* reads
// the blank column as a chain named " ", which a custom selection cannot name (the sequence strip wrote "16-245: ",
// an error). Before Mol* reads the file (MolstarViewport.vue), each blank part gets a name: the first letter the file
// does not use, and the next one where its residue numbering starts again (two unnamed chains both from residue 1),
// so that every residue can be selected (the user chose one letter per repeated numbering). The file kept in the
// project is not changed: the names are given each time it is opened, always the same. Labels and measurements saved
// on a blank chain before (atom selectors "246: .C1/0", "246:unnamed.C1/0") go to the letter now holding that
// residue (useSelections.js parseAtomSelector, blankChainOf).

// the names given, in this order (those the file uses are skipped)
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

const isAtom = (line) => line.startsWith('ATOM  ') || line.startsWith('HETATM')
// the chain column (22) of an ATOM / HETATM / ANISOU / TER line: blank when a space or missing
const blankAt = (line) => line.length <= 21 || line[21] === ' '
const withChain = (line, chain) => `${line.padEnd(22).slice(0, 21)}${chain}${line.slice(22)}`
// the residue as the numbering goes (columns 23-27: number and insertion code)
const residueOf = (line) => line.slice(22, 27)

// A PDB file's text with its blank chains named. `chains`: the names given, each with the residue numbers it took
// ({ chain, residues: [numbers] }, in the order of the file; empty when nothing was blank: `text` is the same).
export const nameBlankChains = (text) => {
    const lines = text.split('\n')
    const used = new Set()
    let blank = false
    for(const line of lines) {
        if(!isAtom(line)) continue
        if(blankAt(line)) blank = true
        else used.add(line[21])
    }
    if(!blank) return { text, chains: [] }
    const free = [...LETTERS].filter(letter => !used.has(letter))
    // in each model, the blank parts in order: a new part where a residue seen in this one comes again (not the
    // residue of the atom just before: its next atom)
    const chains = []
    let part = 0
    let seen = new Set()
    let last = null
    const out = lines.map(line => {
        if(line.startsWith('MODEL')) {
            part = 0
            seen = new Set()
            last = null
            return line
        }
        const atom = isAtom(line)
        if(!atom && !line.startsWith('ANISOU') && !line.startsWith('TER')) return line
        if(!blankAt(line)) return line
        if(atom) {
            const residue = residueOf(line)
            if(residue !== last && seen.has(residue)) {
                part++
                seen = new Set()
            }
            seen.add(residue)
            last = residue
            const chain = free[part]
            if(!chain) return line
            if(!chains[part]) chains[part] = { chain, residues: new Set() }
            chains[part].residues.add(Number(residue.slice(0, 4)))
            return withChain(line, chain)
        }
        // ANISOU and TER: the part of the atom before them (a short line, a bare "TER", left as it is)
        return line.length > 21 && last !== null && free[part] ? withChain(line, free[part]) : line
    })
    return { text: out.join('\n'), chains: chains.filter(Boolean).map(({ chain, residues }) => ({ chain, residues: [...residues] })) }
}

// whether a file's extension is a PDB file's (the others, mmCIF, have no blank chain column)
export const isPdbExtension = (ext) => ['pdb', 'ent'].includes(String(ext || '').toLowerCase())

// the names given to the open structure's blank chains (set as it is opened, MolstarViewport.vue)
let named = []
export const setBlankChains = (chains) => { named = chains || [] }
// the chain an atom selector saved on a blank chain (" ", "" or "unnamed") goes to now: the first name given that
// holds residue `number`, else the first name given; null when no chain was named (the blank chain is still blank)
export const blankChainOf = (number, chains = named) => {
    if(!chains.length) return null
    return (chains.find(item => item.residues.includes(number)) || chains[0]).chain
}
