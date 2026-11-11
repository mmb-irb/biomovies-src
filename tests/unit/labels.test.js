// The text of a label made by Alt+Shift+click (molstar/residueLabel.js): the residue of the
// atom clicked ("ASP 25 A"), not a placeholder to rename.
import { readFileSync } from 'fs'
import path from 'path'
import { beforeAll, expect, test } from 'vitest'
import { parsePDB } from 'molstar/lib/mol-io/reader/pdb/parser'
import { trajectoryFromPDB } from 'molstar/lib/mol-model-formats/structure/pdb'
import { Structure, StructureElement } from 'molstar/lib/mol-model/structure'
import { OrderedSet } from 'molstar/lib/mol-data/int'
import { Task } from 'molstar/lib/mol-task'
import { residueLabelText } from '@/modules/molstar/residueLabel'

let structure
// the loci of the atom with this serial number (its index in the file, from 1)
const atom = (serial) => {
    for(const unit of structure.units) {
        const at = OrderedSet.indexOf(unit.elements, serial - 1)
        if(at >= 0) return StructureElement.Loci(structure, [{ unit, indices: OrderedSet.ofSingleton(at) }])
    }
    throw new Error(`no atom ${serial}`)
}

beforeAll(async () => {
    const text = readFileSync(path.resolve(__dirname, '../files/test.pdb'), 'utf8')
    const trajectory = await trajectoryFromPDB((await parsePDB(text, 'test').run()).result).run()
    structure = Structure.ofModel(await Task.resolveInContext(trajectory.getFrameAtIndex(0)))
})

test('an atom of the protein: its residue and chain', () => {
    expect(residueLabelText(atom(2))).toBe('SER 1 A')
})

test('an atom of a ligand: its name too', () => {
    expect(residueLabelText(atom(2369))).toBe('02J 1 C')
})

test('nothing picked: none (the label keeps its placeholder)', () => {
    expect(residueLabelText(StructureElement.Loci(structure, []))).toBe(null)
})
