// The editor's commands (commands/definitions.js) as functions of their checked input (commands/validate.js): each acts
// on the open project through the editor's own functions and returns its result, or throws a CommandError saying why it
// cannot (commands/context.js). Roadmap item 9, phase 0, built one group at a time: a command defined but not here yet
// answers that it is not available (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'
import { describeTimelineData } from '@/modules/commands/describeTimeline'
// static, not loaded with the editor's Mol* modules below: imported only from here, a lazy import made it a chunk of
// its own, splitting Mol*'s own re-exports (mol-model/structure) between two chunks (a Rollup warning). Mol* is in the
// main chunk anyway (the router imports MolstarViewport.vue).
import { summarizeStructure } from '@/modules/molstar/structureSummary'
import { CommandError, requireProject, checkStructure } from '@/modules/commands/context'
import { TIMELINE_HANDLERS } from '@/modules/commands/timelineCommands'
import { REPRESENTATION_HANDLERS } from '@/modules/commands/representationCommands'

const { getTimeline, getSettings, getProperty } = structureSettings()
const { getStorage } = structureStorage()
const { generateStructure } = commonUtils()

// The editor's Mol* modules, loaded when a command first needs them, as the other modules do (e.g.
// representations/useRepresentations.js): imported statically from here (loaded with the app, main.js) they would change
// the order the modules are evaluated in at the start.
let molstarPromise = null
const getMolstar = () => {
    if(!molstarPromise) {
        molstarPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useComponents')
        ]).then(([stageMod, componentsMod]) => ({
            getStage: stageMod.default().getStage,
            getCurrentStructureRef: componentsMod.getCurrentStructureRef
        }))
    }
    return molstarPromise
}

// the project's state as it is saved (utils/common.js generateStructure): plain objects, safe to read at leisure
const projectState = () => generateStructure(getStorage(), getTimeline(), getSettings())

export const COMMAND_HANDLERS = {

    describeTimeline: async () => {
        requireProject()
        return describeTimelineData(projectState())
    },

    describeStructure: async (input) => {
        requireProject()
        checkStructure(input.structure)
        const m = await getMolstar()
        const plugin = m.getStage()
        const structure = plugin?.state?.data?.cells?.get(m.getCurrentStructureRef())?.obj?.data
        if(!structure) throw new CommandError('The structure is not loaded yet: try again in a moment.')
        return summarizeStructure(structure, {
            name: getProperty('currentFile'),
            frames: getProperty('isTraj') ? getProperty('controlFrames')?.frameCount : null,
            assetManager: plugin.managers?.asset
        })
    },

    ...TIMELINE_HANDLERS,

    ...REPRESENTATION_HANDLERS

}
