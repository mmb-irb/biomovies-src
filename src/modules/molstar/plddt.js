// The pLDDT colour scheme: AlphaFold's confidence colours (very high dark blue, confident light blue, low yellow, very
// low orange), Mol*'s 'plddt-confidence' theme of its model-archive extension, which DefaultPluginSpec does not
// register. The theme reads the file's own confidence scores (ma_qa_metric: AlphaFold DB, AlphaFold 3 and ModelArchive
// mmCIF), or else the B-factor column, where AlphaFold, ColabFold or ESMFold .pdb files put pLDDT.
//
// Offered unless the file says it is an experimental structure, whose B-factors are not confidence scores (a crystal's
// 15-80 would read as low confidence). Mol*'s own rule (the theme's isApplicable, Model.isExperimental) only reads
// _struct.pdbx_structure_determination_methodology, which the PDB's own mmCIF files do not carry (1HSG.cif: only
// `_exptl.method 'X-RAY DIFFRACTION'`), so the method the file declares is read too: _exptl.method in an mmCIF, the
// EXPDTA record in a .pdb file (Mol*'s PDB reader does not convert it, its lines are read here). A file that declares
// nothing (a .pdb without header, as predictions are written) is taken as a prediction.
import { PLDDTConfidenceColorThemeProvider } from 'molstar/lib/extensions/model-archive/quality-assessment/color/plddt'
import { QualityAssessment } from 'molstar/lib/extensions/model-archive/quality-assessment/prop'
import { Model } from 'molstar/lib/mol-model/structure'
import { MmcifFormat } from 'molstar/lib/mol-model-formats/structure/mmcif'
import { setSchemeUnavailable } from '@/modules/structure/colorSchemeAvailability'

// a declared method that is not an experiment (old PDB entries: 'THEORETICAL MODEL')
const NOT_EXPERIMENTAL = /THEORETICAL|PREDICT|COMPUTED|MODEL/i

export const registerPlddtTheme = (plugin) => {
    plugin.representation.structure.themes.colorThemeRegistry.add(PLDDTConfidenceColorThemeProvider)
}

// the method `model`'s file declares: a .pdb file's EXPDTA record (before its atoms), an mmCIF's _exptl.method; ''
// when it declares none
const declaredMethod = (model) => {
    if(!MmcifFormat.is(model.sourceData)) return ''
    const { db, source } = model.sourceData.data
    if(source?.kind === 'pdb') {
        const { data, indices, count } = source.data.lines
        for(let i = 0; i < count; i++) {
            const line = data.substring(indices[2 * i], indices[2 * i + 1])
            if(line.startsWith('EXPDTA')) return line.substring(6).trim()
            if(/^(ATOM|HETATM|MODEL)/.test(line)) return ''
        }
        return ''
    }
    return db.exptl.method.rowCount ? db.exptl.method.value(0).trim() : ''
}

const isExperimental = (model) => {
    if(Model.isExperimental(model)) return true
    const method = declaredMethod(model)
    return !!method && !NOT_EXPERIMENTAL.test(method)
}

// why the pLDDT colours do not suit `structure` ({ reason, short }), null when they do
export const plddtUnavailable = (structure) => {
    const models = structure?.models || []
    if(models.some(m => QualityAssessment.isApplicable(m, 'pLDDT'))) return null
    const withBFactors = models.filter(m => m.atomicConformation.B_iso_or_equiv.isDefined)
    if(!withBFactors.length) {
        return { reason: 'its file has no confidence scores (no pLDDT, no B-factors)', short: 'no scores in the file' }
    }
    if(withBFactors.some(m => !isExperimental(m))) return null
    const method = declaredMethod(withBFactors[0])
    return {
        reason: `its file says it is an experimental structure${method ? ` (${method.toLowerCase()})` : ''}: its B-factors are not confidence scores`,
        short: 'experimental structure'
    }
}

// the structure `structureRef` of the stage `plugin` was loaded (or changed): whether it takes the pLDDT colours
export const noteColorSchemes = (plugin, structureRef) => {
    const structure = plugin.state.data.cells.get(structureRef)?.obj?.data
    setSchemeUnavailable('plddt', plddtUnavailable(structure))
}
