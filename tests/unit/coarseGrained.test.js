// describeStructure on a coarse-grained model (molstar/structureSummary.js): Mol* sees no protein in a SIRAH model, so
// its chains were missing and its residues listed as ligands (the NLRP3 cage, mmb-A02JN, 2026-11-11). Its chains are
// listed now, with a note on what works on it; an all-atom structure is summarised as before.
import { readFileSync } from 'fs'
import path from 'path'
import { describe, expect, test } from 'vitest'
import { parsePDB } from 'molstar/lib/mol-io/reader/pdb/parser'
import { trajectoryFromPDB } from 'molstar/lib/mol-model-formats/structure/pdb'
import { Structure } from 'molstar/lib/mol-model/structure'
import { Task } from 'molstar/lib/mol-task'
import { summarizeStructure } from '@/modules/molstar/structureSummary'

const load = async (file) => {
    const text = readFileSync(path.resolve(__dirname, '../files', file), 'utf8')
    const trajectory = await trajectoryFromPDB((await parsePDB(text, file).run()).result).run()
    return Structure.ofModel(await Task.resolveInContext(trajectory.getFrameAtIndex(0)))
}

describe('a coarse-grained model (SIRAH: 40 residues of chains A and B)', () => {
    test('its chains, with their selections and residue numbers; no ligands', async () => {
        const summary = await summarizeStructure(await load('sirah-cg.pdb'))
        expect(summary.chains.map(chain => [chain.chain, chain.selection, chain.type, chain.residues, chain.ranges])).toEqual([
            ['A', ':A', 'coarse-grained', 40, ['1-40:A']],
            ['B', ':B', 'coarse-grained', 40, ['1011-1050:B']]
        ])
        expect(summary.ligands).toEqual([])
        expect(summary.moreLigands).toBeUndefined()
    })
    test('a note: what works on it (spacefill, chains) and what does not (cartoon, the protein keywords)', async () => {
        const summary = await summarizeStructure(await load('sirah-cg.pdb'))
        expect(summary.coarseGrained).toMatch(/coarse-grained model/)
        expect(summary.coarseGrained).toMatch(/spacefill/)
        expect(summary.coarseGrained).toMatch(/":A"/)
        expect(summary.coarseGrained).toMatch(/cartoon/)
        expect(summary.coarseGrained).toMatch(/not by keyword/)
    })
})

test('an all-atom structure: as before, no note', async () => {
    const summary = await summarizeStructure(await load('test.pdb'))
    expect(summary.coarseGrained).toBeUndefined()
    expect(summary.chains.length).toBeGreaterThan(0)
    expect(summary.chains.every(chain => chain.type !== 'coarse-grained')).toBe(true)
})
