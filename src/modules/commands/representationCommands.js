// The editor's commands on a clip's representations (commands/definitions.js): addRepresentation, updateRepresentation
// and removeRepresentation. Their inputs become the storage's properties in commands/representationInput.js; the clip
// then changes through the same functions as the representation panel (representations/useRepresentations.js
// addRepresentationToClip, changeSelectionRepresentation, changeRepresentation, removeRepresentationFromClip), its
// transitions and fades with it, on the stage: the cursor goes to the clip first (context.js showClip). A selection is
// checked on the structure before anything changes. Every change is in the command's undo step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import useRepresentations from '@/modules/representations/useRepresentations'
import { newRepresentationProperties } from '@/modules/representations/representationProperties'
import { selectionOfProperties } from '@/modules/structure/stageDiff'
import { describeRepresentation } from '@/modules/commands/describeTimeline'
import { addedRepresentation, updatedRepresentation, resolveRepresentation, nameRepresentation } from '@/modules/commands/representationInput'
import { CommandError, requireProject, checkStructure, prepareEdit, resolveClip, showClip } from '@/modules/commands/context'

const settingsApi = structureSettings()
const storage = structureStorage()
const { pushToHistory } = structureHistory()

// a clip's representations as describeTimeline gives them, numbered as they are now
const clipRepresentations = (clipId) => (storage.getAllRepresentations().find(entry => entry.id === clipId)?.list || []).map((item, i) => describeRepresentation(item, i + 1))

const done = (itemType, action) => {
    settingsApi.setSaved(false)
    pushToHistory('representations', { item_type: itemType, action })
}

export const REPRESENTATION_HANDLERS = {

    addRepresentation: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const { properties, visible } = addedRepresentation(input, newRepresentationProperties())
        const { checkRepresentationSelection, addRepresentationToClip } = useRepresentations()
        const atoms = await checkRepresentationSelection(selectionOfProperties(properties))
        await showClip(clip)
        const id = await addRepresentationToClip(clip.id, properties, { visible })
        done('new', 'add')
        return { clip: clip.number, representation: clipRepresentations(clip.id).find(item => item.id === id), atoms }
    },

    updateRepresentation: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const { item, number } = resolveRepresentation(clip, input.representation)
        const { selection, changes } = updatedRepresentation(input, item)
        const { checkRepresentationSelection, changeSelectionRepresentation, changeRepresentation } = useRepresentations()
        const atoms = selection ? await checkRepresentationSelection(selectionOfProperties({ ...item.properties, ...selection })) : null
        const changed = !!selection || Object.keys(changes).length > 0
        if(changed) {
            await showClip(clip)
            if(selection) {
                const outcome = await changeSelectionRepresentation(clip.id, item.id, selection, { now: true })
                if(!outcome.ok) throw new CommandError(outcome.error)
                await outcome.drawn
            }
            if(Object.keys(changes).length) await changeRepresentation(clip.id, item.id, changes)
            done('representation', 'modify')
        }
        const result = { clip: clip.number, representation: clipRepresentations(clip.id)[number - 1] }
        if(atoms !== null) result.atoms = atoms
        if(!changed) result.unchanged = 'It already was as asked.'
        return result
    },

    removeRepresentation: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const { item, number } = resolveRepresentation(clip, input.representation)
        if(clip.entry.list.length < 2) {
            throw new CommandError(`Clip ${clip.number} has only this representation, ${nameRepresentation(item, number)}: a clip keeps at least one. Change it (updateRepresentation), or add another one first.`)
        }
        const removed = nameRepresentation(item, number)
        await showClip(clip)
        const { removeRepresentationFromClip } = useRepresentations()
        await removeRepresentationFromClip(clip.id, item.id)
        done('remove', 'remove')
        return { clip: clip.number, removed, representations: clipRepresentations(clip.id) }
    }

}
