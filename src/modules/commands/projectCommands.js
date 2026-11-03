// The editor's command that starts a project (commands/definitions.js): createProject, from the start screen, as its
// buttons do (a structure code, an MDposit simulation, a file and its trajectory: the main process gets it and opens it,
// background.js 'command-create-project'). It waits until the editor is ready, so the commands after it in a script act
// on the new project; the script's undo step then starts from the project's first state (commands/runner.js). And
// describeEntry, before it: what a PDB entry holds as deposited and as its biological assembly (molstar/
// entryAssemblies.js), for the assistant to ask the user which when they differ (roadmap item 21).
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import { mdpositProgressText } from '@/modules/common/mdpositFrames'
import { CommandError, timelineItems } from '@/modules/commands/context'
import { seconds } from '@/modules/commands/describeTimeline'
import { projectSource, mdpositRequest } from '@/modules/commands/projectInput'
import { projectOpening } from '@/modules/commands/projectOpening'

const { flags } = useFlags()
const settingsApi = structureSettings()
const { history, restartHistoryBatch } = structureHistory()

// a large trajectory takes a while; a project that never gets ready is not waited for forever
const READY_TIMEOUT_MS = 10 * 60 * 1000

const inEditor = () => window.location.hash.startsWith('#/main')

// MDposit's progress while the command downloads (background.js), on the start screen's loader (Home.vue)
let listening = false
const listenToProgress = () => {
    if(listening) return
    listening = true
    window.ipcRenderer.on('command-progress', (progress) => {
        if(projectOpening.active && progress?.mdposit) projectOpening.message = `MDposit: ${mdpositProgressText(progress.mdposit)}`
    })
}

// What MDposit says of a simulation (as the MDposit form asks it), an error as the command's
const mdpositInfo = async (accession) => {
    const info = await window.ipcRenderer.invoke('mdposit-info', accession)
    if(!info || info.error) throw new CommandError(info?.error || `MDposit gave nothing for ${accession}.`)
    return info
}

// The editor ready (MolstarViewport.vue, Timeline.vue, Controls.vue: the stage, the timeline, the history's first entry,
// the loader gone), or why it is not: the viewport could not open the project (projectOpening.failure), it went back
// to the start screen, or too long.
export const waitForEditor = () => new Promise((resolve, reject) => {
    const started = Date.now()
    let sawEditor = false
    const timer = setInterval(() => {
        if(inEditor()) sawEditor = true
        const failure = projectOpening.failure
        let error = null
        if(failure) error = `The project could not be opened: ${failure}`
        else if(sawEditor && !inEditor()) error = 'The project was closed while it opened.'
        else if(Date.now() - started > READY_TIMEOUT_MS) error = 'The project did not finish opening in 10 minutes.'
        const ready = flags.stageLoaded && flags.timelineLoaded && !settingsApi.loading.value && history.stack.length > 0
        if(!error && !ready) return
        clearInterval(timer)
        if(error) reject(new CommandError(error))
        else resolve()
    }, 100)
})

export const PROJECT_HANDLERS = {

    createProject: async (input, context = {}) => {
        const source = projectSource(input)
        if(projectOpening.active) throw new CommandError('A project is being created: wait until it opens.')
        if(flags.stageLoaded || inEditor()) {
            throw new CommandError('A project is open: createProject starts one from the start screen. Close this one first (Project > Close Project).')
        }
        if(settingsApi.loading.value) throw new CommandError('The start screen is busy (a project opening or closing): try again in a moment.')
        projectOpening.active = true
        projectOpening.failure = null
        try {
            let request
            if(source === 'code') {
                projectOpening.message = `Downloading ${input.code.trim()}…`
                request = { code: input.code, assembly: !!input.assembly }
            } else if(source === 'mdposit') {
                projectOpening.message = 'MDposit: looking up the simulation…'
                listenToProgress()
                const info = await mdpositInfo(input.mdposit.accession)
                const asked = input.mdposit.replica
                const replicaInfo = asked && asked !== info.replica && asked <= (info.replicas?.length || 1)
                    ? await mdpositInfo(`${info.accession}.${asked}`) : info
                request = { mdposit: mdpositRequest(input.mdposit, info, replicaInfo) }
            } else {
                request = { file: input.file, trajectory: input.trajectory, assembly: !!input.assembly, baseDir: context.baseDir || null }
            }
            const started = await window.ipcRenderer.invoke('command-create-project', request)
            projectOpening.message = null
            if(!started || started.error) throw new CommandError(started?.error || 'The project could not be started.')
            await waitForEditor()
            // what the batch of the script (or of this command) pushes is what comes after the project's first state
            restartHistoryBatch()
            const clip = timelineItems().clips[0]
            const frames = settingsApi.getProperty('isTraj') ? (settingsApi.getProperty('controlFrames')?.frameCount || null) : null
            return {
                structure: settingsApi.getProperty('currentFile') || started.name,
                shown: settingsApi.getProperty('assembly') ? 'its biological assembly' : 'as deposited',
                ...(frames ? { frames } : {}),
                clip: clip ? { number: 1, id: clip.id, start: seconds(clip.start), end: seconds(clip.end) } : null,
                note: 'describeStructure tells what the structure holds.'
            }
        } finally {
            projectOpening.active = false
            projectOpening.message = null
            projectOpening.failure = null
        }
    },

    describeEntry: async (input) => {
        const asked = String(input.code || '').trim()
        if(!asked) throw new CommandError('"code" is empty.')
        const answer = await window.ipcRenderer.invoke('command-entry-file', asked)
        if(!answer || answer.error) throw new CommandError(answer?.error || `Nothing came back for ${asked}.`)
        const code = asked.toUpperCase()
        if(answer.kind === 'alphafold' || answer.kind === 'uniprot') {
            return { code, holds: 'an AlphaFold DB model: one chain, shown as it is', same: true, note: 'Nothing to choose: createProject with this code.' }
        }
        const { describeEntryFile } = await import('@/modules/molstar/entryAssemblies')
        let entry
        try {
            entry = await describeEntryFile(answer.content)
        } catch (e) {
            throw new CommandError(`${code}: ${e.message}`)
        }
        return {
            code,
            ...(entry.title ? { title: entry.title } : {}),
            chains: entry.chains,
            atoms: entry.atoms,
            ...(entry.assemblies ? { biologicalAssembly: `${entry.oligomer ? `${entry.oligomer.toLowerCase()}, ` : ''}${entry.assemblies > 1 ? `the first of the ${entry.assemblies} the file defines` : 'as the file defines it'}` } : { biologicalAssembly: 'none in the file: the structure as deposited' }),
            same: entry.same,
            ...(entry.same
                ? { note: 'As deposited and as its biological assembly it is the same: createProject with this code, nothing to choose.' }
                : { differences: entry.differences, note: 'They differ. Unless the request says which, ask the user (say what each shows, e.g. one protease with its inhibitor, or the dimer with two); then createProject with assembly: true for the biological assembly, without it for the structure as deposited.' })
        }
    }

}
