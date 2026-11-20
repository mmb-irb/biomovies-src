// Chains with no name in a PDB file named as it is opened (structure/blankChains.js; the user, 2026-11-20: a
// simulation's PDB with every chain column blank, the sequence strip's selection "16-245: " an error): the first free
// letter, a new one where the numbering starts again; models alike; old atom selectors on a blank chain mapped.
import { describe, expect, test } from 'vitest'
import { nameBlankChains, blankChainOf, isPdbExtension } from '@/modules/structure/blankChains'

// an ATOM / HETATM line as PDB writes it: chain in column 22, residue number in 23-26
const atom = (record, serial, name, res, chain, num) =>
    `${record.padEnd(6)}${String(serial).padStart(5)} ${name.padEnd(4)} ${res.padStart(3)} ${chain}${String(num).padStart(4)}    ${'1.000'.padStart(8)}${'2.000'.padStart(8)}${'3.000'.padStart(8)}  1.00  0.00           C`
const chainOf = (line) => line[21]

describe('blank chains named', () => {
    test('a file with no chain names at all (the trypsin and its benzamidines): all of it chain A', () => {
        const text = [atom('ATOM', 1, 'N', 'ILE', ' ', 16), atom('ATOM', 2, 'CA', 'ILE', ' ', 16), atom('ATOM', 3, 'N', 'ASN', ' ', 245), atom('ATOM', 4, 'C1', 'BEN', ' ', 246), atom('ATOM', 5, 'C1', 'BEN', ' ', 305), 'END'].join('\n')
        const { text: named, chains } = nameBlankChains(text)
        const lines = named.split('\n')
        expect(lines.slice(0, 5).map(chainOf)).toEqual(['A', 'A', 'A', 'A', 'A'])
        expect(lines[5]).toBe('END')
        expect(chains).toEqual([{ chain: 'A', residues: [16, 245, 246, 305] }])
        // only the chain column changes
        expect(lines[0].slice(0, 21)).toBe(text.split('\n')[0].slice(0, 21))
        expect(lines[0].slice(22)).toBe(text.split('\n')[0].slice(22))
    })
    test('named chains kept, their letters skipped: the blank part gets the first free one', () => {
        const text = [atom('ATOM', 1, 'CA', 'ALA', 'A', 1), atom('ATOM', 2, 'CA', 'GLY', 'B', 1), atom('HETATM', 3, 'O', 'HOH', ' ', 500), atom('HETATM', 4, 'NA', 'NA', ' ', 501)].join('\n')
        const { text: named, chains } = nameBlankChains(text)
        expect(named.split('\n').map(chainOf)).toEqual(['A', 'B', 'C', 'C'])
        expect(chains).toEqual([{ chain: 'C', residues: [500, 501] }])
    })
    test('the numbering starting again: one letter per part, every residue reachable', () => {
        const text = [atom('ATOM', 1, 'N', 'MET', ' ', 1), atom('ATOM', 2, 'CA', 'MET', ' ', 1), atom('ATOM', 3, 'CA', 'LYS', ' ', 2), 'TER', atom('ATOM', 4, 'N', 'MET', ' ', 1), atom('ATOM', 5, 'CA', 'LYS', ' ', 2), atom('HETATM', 6, 'O', 'HOH', ' ', 3)].join('\n')
        const { text: named, chains } = nameBlankChains(text)
        const lines = named.split('\n')
        // two atoms of residue 1 in a row stay in one part; residue 1 again starts the next
        expect([lines[0], lines[1], lines[2], lines[4], lines[5], lines[6]].map(chainOf)).toEqual(['A', 'A', 'A', 'B', 'B', 'B'])
        expect(chains.map(item => item.chain)).toEqual(['A', 'B'])
        expect(chains[1].residues).toEqual([1, 2, 3])
    })
    test('TER and ANISOU lines follow their atoms; a short TER line is left as it is', () => {
        const ter = `TER       3      LYS  ${' '}   2`
        const anisou = `ANISOU    1  N   MET     1     1234   1234   1234      0      0      0       N`
        const text = [atom('ATOM', 1, 'N', 'MET', ' ', 1), anisou, atom('ATOM', 2, 'CA', 'LYS', ' ', 2), ter, 'TER'].join('\n')
        const lines = nameBlankChains(text).text.split('\n')
        expect(chainOf(lines[1])).toBe('A')
        expect(chainOf(lines[3])).toBe('A')
        expect(lines[4]).toBe('TER')
    })
    test('every model named alike', () => {
        const model = (n) => [`MODEL     ${n}`, atom('ATOM', 1, 'CA', 'ALA', ' ', 1), atom('ATOM', 2, 'CA', 'GLY', ' ', 2), 'ENDMDL']
        const lines = nameBlankChains([...model(1), ...model(2)].join('\n')).text.split('\n')
        expect([lines[1], lines[2], lines[5], lines[6]].map(chainOf)).toEqual(['A', 'A', 'A', 'A'])
    })
    test('nothing blank: the same text, no names given; Windows line ends kept', () => {
        const text = [atom('ATOM', 1, 'CA', 'ALA', 'A', 1), atom('ATOM', 2, 'CA', 'GLY', 'A', 2)].join('\r\n')
        expect(nameBlankChains(text)).toEqual({ text, chains: [] })
        const blank = [atom('ATOM', 1, 'CA', 'ALA', ' ', 1), atom('ATOM', 2, 'CA', 'GLY', ' ', 2)].join('\r\n')
        expect(nameBlankChains(blank).text).toBe(blank.replace(/ ALA  /, ' ALA A').replace(/ GLY  /, ' GLY A'))
    })
    test('PDB files only', () => {
        expect(isPdbExtension('pdb')).toBe(true)
        expect(isPdbExtension('PDB')).toBe(true)
        expect(isPdbExtension('ent')).toBe(true)
        expect(isPdbExtension('cif')).toBe(false)
    })
})

describe('labels and measurements saved on a blank chain', () => {
    const chains = [{ chain: 'A', residues: [1, 2] }, { chain: 'B', residues: [1, 2, 3] }]
    test('go to the first letter holding their residue', () => {
        expect(blankChainOf(2, chains)).toBe('A')
        expect(blankChainOf(3, chains)).toBe('B')
    })
    test('a residue no part holds: the first letter; nothing renamed: none', () => {
        expect(blankChainOf(99, chains)).toBe('A')
        expect(blankChainOf(1, [])).toBeNull()
    })
})
