// Whether a structure takes the pLDDT colours (molstar/plddt.js), on files parsed by Mol*: offered for a prediction
// (its own confidence scores, or a .pdb file that declares no experiment), greyed out with the reason for an
// experimental structure or a file without B-factors.
import { readFileSync } from 'fs'
import path from 'path'
import { describe, expect, test } from 'vitest'
import { CIF } from 'molstar/lib/mol-io/reader/cif'
import { parsePDB } from 'molstar/lib/mol-io/reader/pdb/parser'
import { parseGRO } from 'molstar/lib/mol-io/reader/gro/parser'
import { trajectoryFromMmCIF } from 'molstar/lib/mol-model-formats/structure/mmcif'
import { trajectoryFromPDB } from 'molstar/lib/mol-model-formats/structure/pdb'
import { trajectoryFromGRO } from 'molstar/lib/mol-model-formats/structure/gro'
import { Structure } from 'molstar/lib/mol-model/structure'
import { Task } from 'molstar/lib/mol-task'
import { plddtUnavailable } from '@/modules/molstar/plddt'

const structureOf = async (trajectory) => Structure.ofModel(await Task.resolveInContext(trajectory.getFrameAtIndex(0)))
const fromPdb = async (text) => structureOf(await trajectoryFromPDB((await parsePDB(text, 'test').run()).result).run())
const fromCif = async (text) => structureOf(await trajectoryFromMmCIF((await CIF.parse(text).run()).result.blocks[0]).run())
const fromGro = async (text) => structureOf(await trajectoryFromGRO((await parseGRO(text).run()).result).run())

const testPdb = readFileSync(path.resolve(__dirname, '../files/test.pdb'), 'utf8')

// three alanines (their CA), with B-factors; `extra`: more mmCIF after the atoms
const smallCif = (extra = '') => `data_test
#
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_entity_id
_atom_site.label_seq_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.occupancy
_atom_site.B_iso_or_equiv
_atom_site.auth_seq_id
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
ATOM 1 C CA ALA A 1 1 0.0 0.0 0.0 1.0 95.0 1 A 1
ATOM 2 C CA ALA A 1 2 3.8 0.0 0.0 1.0 60.0 2 A 1
ATOM 3 C CA ALA A 1 3 7.6 0.0 0.0 1.0 30.0 3 A 1
#
${extra}`

const QA_SCORES = `loop_
_ma_qa_metric.id
_ma_qa_metric.mode
_ma_qa_metric.name
_ma_qa_metric.software_group_id
_ma_qa_metric.type
1 global pLDDT 1 pLDDT
2 local pLDDT 1 pLDDT
#
loop_
_ma_qa_metric_local.label_asym_id
_ma_qa_metric_local.label_comp_id
_ma_qa_metric_local.label_seq_id
_ma_qa_metric_local.metric_id
_ma_qa_metric_local.metric_value
_ma_qa_metric_local.model_id
_ma_qa_metric_local.ordinal_id
A ALA 1 2 95.0 1 1
A ALA 2 2 60.0 1 2
A ALA 3 2 30.0 1 3
#
`

const GRO = `test
    3
    1ALA     CA    1   0.000   0.000   0.000
    2ALA     CA    2   0.380   0.000   0.000
    3ALA     CA    3   0.760   0.000   0.000
   1.00000   1.00000   1.00000
`

describe('pLDDT colours', () => {
    test('an X-ray .pdb file (EXPDTA): greyed out, saying the method', async () => {
        expect(plddtUnavailable(await fromPdb(testPdb))).toEqual({
            reason: 'its file says it is an experimental structure (x-ray diffraction): its B-factors are not confidence scores',
            short: 'experimental structure'
        })
    })
    test('the same .pdb file without its header (as predictions are written): offered', async () => {
        const atoms = testPdb.split('\n').filter(line => /^(ATOM|HETATM|END)/.test(line)).join('\n')
        expect(plddtUnavailable(await fromPdb(atoms))).toBeNull()
    })
    test('a .pdb file declaring a theoretical model: offered', async () => {
        expect(plddtUnavailable(await fromPdb(testPdb.replace(/^EXPDTA.*$/m, 'EXPDTA    THEORETICAL MODEL')))).toBeNull()
    })
    test('an mmCIF with an experimental method (_exptl.method): greyed out', async () => {
        const why = plddtUnavailable(await fromCif(smallCif("_exptl.entry_id test\n_exptl.method 'X-RAY DIFFRACTION'\n#\n")))
        expect(why?.short).toBe('experimental structure')
    })
    test('an mmCIF with its own confidence scores (AlphaFold DB, ModelArchive): offered', async () => {
        expect(plddtUnavailable(await fromCif(smallCif(QA_SCORES)))).toBeNull()
    })
    test('an mmCIF declaring nothing: offered', async () => {
        expect(plddtUnavailable(await fromCif(smallCif()))).toBeNull()
    })
    test('a .gro file (no B-factors): greyed out', async () => {
        expect(plddtUnavailable(await fromGro(GRO))?.short).toBe('no scores in the file')
    })
})
