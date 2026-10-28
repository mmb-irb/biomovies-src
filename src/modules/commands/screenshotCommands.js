// The editor's command that takes a picture of the movie (commands/definitions.js): screenshot, one frame at a time as
// the video shows it (videos/useExport.js renderStill: the descriptions, the logo), to check the framing and the look.
// The cursor goes to that time and stays. The result carries the picture (PNG, base64); the runner (commands/runner.js)
// saves it next to a script, or shows it in the console.
import { CommandError, requireProject, prepareEdit, onSteps, timelineItems, descriptionItems, nameItem, timelineEnd } from '@/modules/commands/context'
import { seconds } from '@/modules/commands/describeTimeline'

// loaded when first used, as the editor's Mol* modules (commands/context.js getMolstar): the export module imports them
let exportModule = null
const getExport = () => exportModule || (exportModule = import('@/modules/videos/useExport'))

export const SCREENSHOT_HANDLERS = {

    screenshot: async (input) => {
        requireProject()
        const width = input.width ?? 640
        const { ms, note } = onSteps(input.time, 'time')
        const end = timelineEnd()
        if(ms > end) throw new CommandError(`The movie is ${seconds(end)} s long: there is nothing to see at ${input.time} s.`)
        await prepareEdit()
        const { renderStill } = await getExport()
        let canvas
        try {
            canvas = await renderStill(ms, { width })
        } catch (e) {
            throw new CommandError(e.message)
        }
        // what the picture shows: the clip, transition or fade at that time (one step apart, they never share one), the
        // descriptions over it
        const at = timelineItems().items.filter(item => ms >= item.start && ms <= item.end)
        const descriptions = descriptionItems().filter(item => ms >= item.start && ms <= item.end)
        return {
            time: seconds(ms),
            ...note,
            width: canvas.width,
            height: canvas.height,
            shows: at.length ? nameItem(at[0]) : 'nothing: no clip, transition or fade at that time',
            ...(descriptions.length ? { descriptions: descriptions.map(nameItem) } : {}),
            image: { mediaType: 'image/png', data: canvas.toDataURL('image/png').split(',')[1] }
        }
    }

}
