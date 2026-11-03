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
import { summarizeStructure, structureCopies, keywordAtomCount } from '@/modules/molstar/structureSummary'
import { CommandError, requireProject, checkStructure, getMolstar } from '@/modules/commands/context'
import { TIMELINE_HANDLERS } from '@/modules/commands/timelineCommands'
import { REPRESENTATION_HANDLERS } from '@/modules/commands/representationCommands'
import { CAMERA_HANDLERS } from '@/modules/commands/cameraCommands'
import { DESCRIPTION_HANDLERS } from '@/modules/commands/descriptionCommands'
import { TRAJECTORY_HANDLERS } from '@/modules/commands/trajectoryCommands'
import { SCENE_HANDLERS } from '@/modules/commands/sceneCommands'
import { PROJECT_HANDLERS } from '@/modules/commands/projectCommands'
import { ANNOTATION_HANDLERS } from '@/modules/commands/annotationCommands'
import { SCREENSHOT_HANDLERS } from '@/modules/commands/screenshotCommands'

const { getTimeline, getSettings, getProperty } = structureSettings()
const { getStorage } = structureStorage()
const { generateStructure } = commonUtils()

// the project's state as it is saved (utils/common.js generateStructure): plain objects, safe to read at leisure
const projectState = () => generateStructure(getStorage(), getTimeline(), getSettings())

// the open project's structure (Mol*'s data), with its plugin
const currentStructure = async () => {
    const m = await getMolstar()
    const plugin = m.getStage()
    const structure = plugin?.state?.data?.cells?.get(m.getCurrentStructureRef())?.obj?.data
    if(!structure) throw new CommandError('The structure is not loaded yet: try again in a moment.')
    return { plugin, structure }
}

// A script command's "needs" (commands/scriptFormat.js): null when the open project's structure has atoms matching the
// keyword, else why the command is skipped
export const missingNeed = async (needs) => {
    requireProject()
    const { structure } = await currentStructure()
    return keywordAtomCount(structure, needs) > 0 ? null : `no atoms match "${needs}" in the structure`
}

export const COMMAND_HANDLERS = {

    ...PROJECT_HANDLERS,

    describeTimeline: async () => {
        requireProject()
        return describeTimelineData(projectState())
    },

    describeStructure: async (input) => {
        requireProject()
        checkStructure(input.structure)
        const { plugin, structure } = await currentStructure()
        const summary = await summarizeStructure(structure, {
            name: getProperty('currentFile'),
            frames: getProperty('isTraj') ? getProperty('controlFrames')?.frameCount : null,
            assetManager: plugin.managers?.asset
        })
        // an assembly's copies share chain names and residue numbers: the chains above add them up
        const copies = structureCopies(structure)
        const counts = [...new Set(copies.map(item => item.copies))]
        return {
            ...summary,
            shown: getProperty('assembly') ? 'its biological assembly' : 'as deposited',
            ...(copies.length ? { copies: `${counts.length === 1 ? `${counts[0]} copies of chain${copies.length === 1 ? '' : 's'} ${copies.map(item => item.chain).join(', ')}` : copies.map(item => `${item.copies} copies of chain ${item.chain}`).join(', ')}, with the same chain names and residue numbers: every selection takes all copies (the counts above add them up), and one copy cannot be framed alone` } : {})
        }
    },

    ...TIMELINE_HANDLERS,

    ...REPRESENTATION_HANDLERS,

    ...ANNOTATION_HANDLERS,

    ...CAMERA_HANDLERS,

    ...DESCRIPTION_HANDLERS,

    ...TRAJECTORY_HANDLERS,

    ...SCENE_HANDLERS,

    ...SCREENSHOT_HANDLERS

}
