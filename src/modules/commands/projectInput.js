// The input of createProject (commands/definitions.js) as the main process takes it ('command-create-project',
// background.js): which source it gives, and an MDposit simulation as the MDposit form asks for it
// (components/common/MdpositForm.vue), from what MDposit says of it. Pure: errors as CommandError.
import { CommandError } from '@/modules/commands/errors'
import { framesExpressionValid, defaultFrames } from '@/modules/common/mdpositFrames'

const SOURCES = ['code', 'mdposit', 'file']

// 'code', 'mdposit' or 'file': exactly one, the trajectory only with a file
export const projectSource = (input) => {
    const given = SOURCES.filter(key => input[key] !== undefined)
    if(!given.length) throw new CommandError('Give what the project starts from: "code" (a PDB ID, an AlphaFold DB ID or a UniProt accession), "mdposit" (a simulation) or "file" (a structure file).')
    if(given.length > 1) throw new CommandError(`Give only one of "code", "mdposit" or "file" (given: ${given.map(key => `"${key}"`).join(', ')}).`)
    if(input.trajectory !== undefined && given[0] !== 'file') throw new CommandError('"trajectory" goes with "file" (an MDposit simulation comes with its own; a structure code has none).')
    for(const key of ['code', 'file', 'trajectory']) {
        if(input[key] !== undefined && !String(input[key]).trim()) throw new CommandError(`"${key}" is empty.`)
    }
    // a trajectory moves the atoms of the structure as deposited
    if(input.assembly && (given[0] === 'mdposit' || input.trajectory !== undefined)) throw new CommandError('"assembly" goes with a code or a file without a trajectory: a structure with a trajectory is shown as deposited.')
    return given[0]
}

// The download request of the MDposit form ('mdposit-new-project'): `info` is what MDposit says of the simulation
// ('mdposit-info': accession, replicas, atoms, frames), `replicaInfo` of the replica asked for (the same when it is the
// first). The frames by default as the form proposes them (all, or about 200 evenly spaced).
export const mdpositRequest = (mdposit, info, replicaInfo = info) => {
    const replicas = info.replicas?.length || 1
    if(mdposit.replica !== undefined && mdposit.replica > replicas) {
        throw new CommandError(`${info.accession} has ${replicas} replica${replicas === 1 ? '' : 's'}: there is no replica ${mdposit.replica}.`)
    }
    const frames = mdposit.frames === undefined ? defaultFrames(replicaInfo.frames) : String(mdposit.frames).trim()
    if(!framesExpressionValid(frames)) {
        throw new CommandError(`"frames" "${mdposit.frames}" is not a list of frames: give ranges "1-100", steps "1:5000:25", several separated by commas.`)
    }
    return {
        accession: info.accession,
        replica: replicas > 1 ? (mdposit.replica || 1) : null,
        frames,
        selection: (mdposit.atoms || '').trim(),
        atoms: replicaInfo.atoms
    }
}
