// Custom selections (molstar/useSelections.js parseCustomSelection) on a structure parsed by Mol*: the atoms they pick,
// and how: a selection starting with "not" was every atom minus the rest, one atom at a time (Mol*'s "all" is every atom
// on its own): 2.7 s on a membrane of 79 000 atoms, at every frame of its trajectory.
import { readFileSync } from 'fs'
import path from 'path'
import { beforeAll, describe, expect, test } from 'vitest'
import { parsePDB } from 'molstar/lib/mol-io/reader/pdb/parser'
import { trajectoryFromPDB } from 'molstar/lib/mol-model-formats/structure/pdb'
import { Structure, StructureSelection, QueryContext } from 'molstar/lib/mol-model/structure'
import { Task } from 'molstar/lib/mol-task'
import { compile } from 'molstar/lib/mol-script/runtime/query/compiler'
import useSelections from '@/modules/molstar/useSelections'

const { parseCustomSelection } = useSelections()
let structure
const run = (text) => compile(parseCustomSelection(text).expression)(new QueryContext(structure))
const atoms = (text) => StructureSelection.unionStructure(run(text)).elementCount

beforeAll(async () => {
    const text = readFileSync(path.resolve(__dirname, '../files/test.pdb'), 'utf8')
    const trajectory = await trajectoryFromPDB((await parsePDB(text, 'test').run()).result).run()
    structure = Structure.ofModel(await Task.resolveInContext(trajectory.getFrameAtIndex(0)))
})

describe('"not"', () => {
    test('everything but what follows: the atoms', () => {
        expect(atoms('not protein')).toBe(structure.elementCount - atoms('protein'))
        expect(atoms('not water, protein')).toBe(structure.elementCount - atoms('water') - atoms('protein'))
        expect(atoms('not :A')).toBe(structure.elementCount - atoms(':A'))
    })
    test('one structure, not one per atom', () => {
        expect(StructureSelection.structureCount(run('not protein'))).toBe(1)
    })
})

test('terms separated by commas: all of them', () => {
    expect(atoms('water, protein')).toBe(atoms('water') + atoms('protein'))
})

test('the lipid keyword', () => {
    // test.pdb (HIV protease and its inhibitor) has none; the membranes are POPC, DPPC... (Mol*'s lipid names)
    expect(atoms('lipid')).toBe(0)
    expect(atoms('not lipid')).toBe(structure.elementCount)
})
