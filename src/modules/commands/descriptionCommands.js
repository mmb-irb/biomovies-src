// The editor's commands on the descriptions (commands/definitions.js): addDescription and updateDescription (their time
// and their removal: setDuration, removeItem). Their look and effects are worked out in commands/descriptionInput.js;
// they go through the same functions as the editor (captions/useCaptions.js insertCaption, changeCaption) and leave the
// description selected, as a click on it does: the cursor on it, the panel showing it. Every change is in the command's
// undo step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import useCaptions, { newCaptionProps } from '@/modules/captions/useCaptions'
import { setKeyframeValues } from '@/modules/captions/captionAnimation'
import { STEP, MIN_ITEM } from '@/modules/timeline/ripple'
import { seconds, describeDescription } from '@/modules/commands/describeTimeline'
import { descriptionChanges } from '@/modules/commands/descriptionInput'
import { CommandError, requireProject, prepareEdit, resolveClip, resolveDescription, descriptionItems, nameItem, onSteps } from '@/modules/commands/context'

const settingsApi = structureSettings()
const storage = structureStorage()
const { pushToHistory } = structureHistory()

// a description as describeTimeline gives it, numbered as it is now
const described = (id) => {
    const item = descriptionItems().find(entry => entry.id === id)
    const caption = storage.getAllCaptions().find(entry => entry.id === id)
    return describeDescription(caption, item.keyframes, item.number)
}

const done = (action, id) => {
    settingsApi.setSaved(false)
    pushToHistory('timeline', { item_type: 'caption', action, item_name: id })
}

export const DESCRIPTION_HANDLERS = {

    addDescription: async (input) => {
        requireProject()
        await prepareEdit()
        // when: while a clip is, or from a start for a duration
        if(input.clip !== undefined && (input.start !== undefined || input.duration !== undefined)) {
            throw new CommandError('Give "clip", or "start" (and "duration"), not both.')
        }
        let times
        let rounded = []
        if(input.clip !== undefined) {
            const clip = resolveClip(input.clip)
            times = [clip.start, clip.end]
        } else if(input.start !== undefined) {
            const start = onSteps(input.start, 'start')
            const duration = onSteps(input.duration === undefined ? 1 : input.duration, 'duration')
            times = [start.ms, start.ms + duration.ms]
            rounded = [start.note.rounded, duration.note.rounded].filter(Boolean)
        } else {
            throw new CommandError('Give "clip" (shown while that clip is) or "start" (and "duration").')
        }
        if(times[1] - times[0] < MIN_ITEM) throw new CommandError(`A description lasts at least ${seconds(MIN_ITEM)} s.`)
        // descriptions are one step apart at least
        const clash = descriptionItems().find(entry => times[1] + STEP > entry.start && times[0] < entry.end + STEP)
        if(clash) {
            throw new CommandError(`From ${seconds(times[0])} to ${seconds(times[1])} s it would overlap ${nameItem(clash)}: descriptions do not overlap, and are ${seconds(STEP)} s apart at least. Shorten or remove that one (setDuration, removeItem), or choose another time.`)
        }
        const props = newCaptionProps()
        const { changes, values } = descriptionChanges(input, props, times[1] - times[0])
        Object.assign(props, changes)
        setKeyframeValues(props, 'start', values)
        const { insertCaption } = useCaptions()
        const id = insertCaption(times, props, { skipHistory: true })
        done('add', id)
        const result = { description: described(id) }
        if(rounded.length) result.rounded = rounded.join('; ')
        return result
    },

    updateDescription: async (input) => {
        requireProject()
        await prepareEdit()
        const item = resolveDescription(input.description)
        const caption = storage.getAllCaptions().find(entry => entry.id === item.id)
        const { changes, values } = descriptionChanges(input, caption.props, item.end - item.start, { requireSome: true })
        const { changeCaption, selectCaption } = useCaptions()
        changeCaption(item.id, changes, { values, which: 'start' })
        selectCaption(item.id, 'start')
        done('modify', item.id)
        return { description: described(item.id) }
    }

}
