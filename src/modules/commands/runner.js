// Runs the editor's commands (roadmap item 9): one at a time (the console handle; the assistant in phase 1) or a script
// of them (Assistant > Run Script..., main-process/scripts.js). A command's input is checked against its definition
// first (commands/validate.js); it then runs through the editor's own functions (commands/commands.js) and gives back
// { ok: true, result } or { ok: false, error } with a message that says why.
//
// A script is a JSON file: { "biomoviesScript": 1, "commands": [ { "name": "addClip", "input": { ... } }, ... ] }, the
// shape of the API's tool calls (so a conversation with the assistant can be saved as one). It stops at the first error.
// A command with "needs" (a selection keyword) is skipped when the structure has no atoms matching it: its result says
// so ({ ok: true, skipped }), and the script goes on (roadmap item 27, the templates).
// Its changes make one undo step (structureHistory.js batch); after a createProject in it, that step follows the new
// project's first state. Its results are written next to it, as <script>.results.json, and its screenshots too, as
// <script>.screenshot-<n>.png (n: the command's number); in the console, a screenshot is shown there.
import { validateCommand } from '@/modules/commands/validate'
import { COMMANDS } from '@/modules/commands/definitions'
import { COMMAND_HANDLERS, missingNeed } from '@/modules/commands/commands'
import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import { notify } from '@/modules/common/notify'
import { parseScript, localSource, withSource } from '@/modules/commands/scriptFormat'
import { scriptSource, askForSource, clearScriptSource } from '@/modules/commands/scriptSource'
import { waitForStageWindow } from '@/modules/structure/stageWindowSync'

let running = false
// undo and redo wait while commands run (MolstarViewport.vue)
export const isRunningCommands = () => running

// one command, its changes left to the caller's history batch
const execute = async (name, input, context) => {
    const invalid = validateCommand(name, input)
    if(invalid) return { ok: false, error: invalid }
    const handler = COMMAND_HANDLERS[name]
    if(!handler) return { ok: false, error: `${name} is not available yet (roadmap item 9, phase 0 is being built).` }
    try {
        // what an earlier command moved the cursor to is drawn first (structure/stageWindow.js)
        await waitForStageWindow()
        return { ok: true, result: await handler(input === undefined ? {} : input, context) }
    } catch (e) {
        if(e.name === 'CommandError' || e.name === 'SelectionError') return { ok: false, error: `${name}: ${e.message}` }
        console.error(e)
        return { ok: false, error: `${name} failed: ${e.message}` }
    }
}

// one command: one undo step (if it changed anything). `historyGroup`: the step joins that group's open one
// (structureHistory.js pushToHistory: Claude Code's requests)
export const runCommand = async (name, input = {}, context = {}, { historyGroup = null } = {}) => {
    if(running) return { ok: false, error: 'Commands are already running: wait until they finish.' }
    running = true
    const { beginHistoryBatch, endHistoryBatch } = structureHistory()
    beginHistoryBatch()
    try {
        return await execute(name, input, context)
    } finally {
        endHistoryBatch('command', { item_type: 'command', action: name }, { group: historyGroup })
        running = false
    }
}

// a script command's "needs": null when it can run, the reason it is skipped, or { error } (no project open)
const skipReason = async (command) => {
    if(command.needs === undefined) return null
    try {
        return await missingNeed(command.needs)
    } catch (e) {
        if(e.name === 'CommandError') return { error: `${command.name}: ${e.message}` }
        throw e
    }
}

// what a script's skipped commands were for: one line, by what they needed ("3 commands skipped: no atoms match
// "ligand" in the structure"), or ''
export const skippedNote = (results) => {
    const reasons = new Map()
    results.filter(item => item.skipped).forEach(item => reasons.set(item.skipped, (reasons.get(item.skipped) || 0) + 1))
    return [...reasons.entries()].map(([reason, count]) => `${count} command${count === 1 ? '' : 's'} skipped: ${reason}`).join('; ')
}

// runs a parsed script: { ok, results: [{ name, ok, result | error | skipped }], failedAt? (index), error? }.
// `isCancelled`: asked before each command (Claude Code stopped by the user: what ran stays)
export const runScript = async (script, { context = {}, onProgress = null, historyGroup = null, isCancelled = null } = {}) => {
    if(running) return { ok: false, error: 'Commands are already running: wait until they finish.', results: [] }
    running = true
    const results = []
    const { beginHistoryBatch, endHistoryBatch } = structureHistory()
    beginHistoryBatch()
    try {
        for(const [i, command] of script.commands.entries()) {
            if(isCancelled && isCancelled()) return { ok: false, failedAt: i, cancelled: true, error: `Stopped by the user before command ${i + 1} of ${script.commands.length}.`, results }
            if(onProgress) onProgress(i, command)
            const skipped = await skipReason(command)
            if(typeof skipped === 'string') {
                results.push({ name: command.name, ok: true, skipped, needs: command.needs })
                continue
            }
            const outcome = skipped ? { ok: false, ...skipped } : await execute(command.name, command.input, context)
            results.push({ name: command.name, ...outcome })
            if(!outcome.ok) return { ok: false, failedAt: i, error: `Command ${i + 1} of ${script.commands.length} failed. ${outcome.error}`, results }
        }
        return { ok: true, results }
    } finally {
        endHistoryBatch('script', { item_type: 'script', action: 'run' }, { group: historyGroup })
        running = false
    }
}

// A picture in a result (the screenshot command: { mediaType, data } in base64), shown in the DevTools console, 480 px wide
const printImage = (image, label) => {
    console.log(`%c${label}`, 'font-weight: bold')
    console.log('%c ', `font-size: 1px; padding: 135px 240px; background: url(data:${image.mediaType};base64,${image.data}) no-repeat center / contain`)
}
const printImages = (results) => results.forEach(item => {
    if(item.ok && item.result?.image) printImage(item.result.image, item.result.moments ? `the movie's key moments (${item.result.moments.length})` : `screenshot at ${item.result.time} s: ${item.result.shows}`)
})

// The pictures of a script's results saved next to it (main-process/scripts.js): <script>.screenshot-<n>.png, named in
// the results instead of their data
const saveImages = async (results, scriptName) => {
    const base = scriptName.replace(/\.json$/i, '')
    for(const [i, item] of results.entries()) {
        const image = item.ok ? item.result?.image : null
        if(!image) continue
        const rest = { ...item.result }
        delete rest.image
        const bytes = Uint8Array.from(atob(image.data), c => c.charCodeAt(0))
        const written = await window.ipcRenderer.invoke('script-write-file', { name: `${base}.screenshot-${i + 1}.png`, data: bytes })
        item.result = written?.file ? { ...rest, file: written.file.split(/[\\/]/).pop() } : { ...rest, fileError: `The picture could not be saved: ${written?.error || 'unknown error'}` }
    }
}

// Assistant > Run Script... (main-process/scripts.js sends the file): runs it, writes its results next to it and says
// how it went: a toast in the editor when it went well, else a dialog (the start screen has no toasts). A script whose
// project comes from files on this computer that are not there any more: on the start screen, the start screen asks
// for others first (commands/scriptSource.js), and the script runs with them (runScriptWithSource)
export const runScriptFile = async ({ name, dir, content }) => {
    const parsed = parseScript(content)
    if(!parsed.error) {
        const source = localSource(parsed.script)
        const { flags } = useFlags()
        if(source && !(flags.stageLoaded && flags.timelineLoaded)) {
            const missing = await window.ipcRenderer.invoke('script-missing-files', { file: source.file, trajectory: source.trajectory, baseDir: dir })
            if(missing?.length) {
                askForSource({ name, dir, script: parsed.script, source, missing })
                return { ok: false, pending: true, results: [] }
            }
        }
    }
    return finishScript({ name, dir, parsed })
}

// the script that was waiting for its source, with the one the user chose (`source`: { file, trajectory? },
// { code, assembly }, { mdposit: { ... } })
export const runScriptWithSource = (source) => {
    const { name, dir, script, index } = scriptSource
    if(!script) return null
    clearScriptSource()
    return finishScript({ name, dir, parsed: { script: withSource(script, index, source) } })
}

const finishScript = async ({ name, dir, parsed }) => {
    const outcome = parsed.error ? { ok: false, error: parsed.error, results: [] } : await runScript(parsed.script, { context: { baseDir: dir } })
    await saveImages(outcome.results, name)
    const done = outcome.results.filter(item => item.ok && !item.skipped).length
    const skipped = skippedNote(outcome.results)
    const message = outcome.ok ? `Script ${name}: ${done} command${done === 1 ? '' : 's'} run${skipped ? ` (${skipped})` : ''}.` : outcome.error
    const { flags } = useFlags()
    const inEditor = flags.stageLoaded && flags.timelineLoaded
    const file = await window.ipcRenderer.invoke('script-finished', {
        name,
        ok: outcome.ok,
        message,
        results: { script: name, ok: outcome.ok, error: outcome.error || null, results: outcome.results },
        showDialog: !outcome.ok || !inEditor
    })
    if(outcome.ok && inEditor) {
        notify({ severity: 'success', summary: 'Script run', detail: `${message} Results in ${file ? file.split(/[\\/]/).pop() : 'the script\'s folder'}.`, group: 'bc', life: 6000 })
    }
    return outcome
}

// In the DevTools console: biomovies.run('describeTimeline'), biomovies.run('addClip', { duration: 3 }), biomovies.ask('...'),
// biomovies.script({ biomoviesScript: 1, commands: [...] }), biomovies.commands (the definitions). Screenshots are shown.
export const installConsoleHandle = () => {
    window.biomovies = {
        run: async (name, input = {}) => {
            const outcome = await runCommand(name, input)
            printImages([outcome])
            return outcome
        },
        script: async (script) => {
            const outcome = await runScript(script)
            printImages(outcome.results)
            return outcome
        },
        commands: COMMANDS,
        // the in-app assistant (assistant/assistantLoop.js; loaded when used: it imports this module through
        // commands/claudeCode.js): biomovies.ask('A movie of 1HSG'), biomovies.stopAssistant(), biomovies.assistant
        ask: async (text) => (await import('@/modules/assistant/assistantLoop')).ask(text),
        stopAssistant: async () => (await import('@/modules/assistant/assistantLoop')).stopAssistant(),
        get assistantState() { return import('@/modules/assistant/assistantLoop').then(m => JSON.parse(JSON.stringify(m.assistant))) },
        // for development: every saved key forgotten and the "Before your first request" window shown again, also
        // after "Do not show this again" (main-process/assistant.js 'assistant-reset'); the provider and models kept
        resetAssistant: async () => {
            const state = await window.ipcRenderer.invoke('assistant-reset')
            const { assistantPanel } = await import('@/modules/assistant/assistantPanel')
            assistantPanel.noticeSeen = false
            console.log('The assistant\'s keys forgotten; its first-request window comes back. Reopen the panel or the settings to see it.')
            return state
        },
        // where the timeline draws things, in the window's CSS pixels, for the scripts that drive the editor like a
        // user (scripts/tutorial-videos.mjs): every keyframe on screen ({ row: its row's index, rowId, val, x, y }),
        // and the x of a value of the timeline (`val`, its own unit) with the y of its ruler
        timelinePoints: () => {
            const tl = structureSettings().timeline.object
            if(!tl?._canvas) return []
            const rect = tl._canvas.getBoundingClientRect()
            const view = tl._generateViewModel()
            return view.keyframesViewModels.filter(kf => kf.size).map(kf => ({
                row: view.rowsViewModels.indexOf(kf.rowViewModel),
                rowId: kf.rowViewModel.model?.id ?? null,
                val: kf.model.val,
                x: rect.left + kf.size.x + (kf.shape === 'rect' ? kf.size.width / 2 : 0),
                y: rect.top + kf.size.y + (kf.shape === 'rect' ? kf.size.height / 2 : 0)
            }))
        },
        // where an atom of `selection` is drawn now, in the window's CSS pixels ({ x, y }, or null behind the camera):
        // its central heavy atom ("25:A.CG" is one atom), for clicking it like a user (scripts/tutorial-videos.mjs)
        atomPoint: async (selection) => {
            const { atomsOfSelection, centralAtom } = await import('@/modules/molstar/labelsAndMeasurements')
            const { pictureProjector } = await import('@/modules/molstar/calloutLabels')
            const plugin = (await import('@/modules/molstar/useStage')).default().getStage()
            const canvas = plugin?.canvas3d?.webgl?.gl?.canvas
            if(!canvas) return null
            const atom = centralAtom(atomsOfSelection(selection))
            const rect = canvas.getBoundingClientRect()
            const at = pictureProjector(plugin, rect.width, rect.height)(atom.position)
            return at ? { x: rect.left + at[0], y: rect.top + at[1] } : null
        },
        // the tours (modules/tours/tourEngine.js), for the test that plays them all with Show me (tests/smoke/tours.mjs):
        // start one, Show me, Next, Finish, and where it is ({ id, index, count, title, done, busy, error, showMe, last })
        tour: {
            start: async (id) => (await import('@/modules/tours/tourEngine')).startTour(id),
            showMe: async () => (await import('@/modules/tours/tourEngine')).showMe(),
            next: async () => (await import('@/modules/tours/tourEngine')).next(),
            back: async () => (await import('@/modules/tours/tourEngine')).back(),
            finish: async () => (await import('@/modules/tours/tourEngine')).finishTour(),
            state: async () => {
                const { tour } = await import('@/modules/tours/tourEngine')
                return { id: tour.id, index: tour.index, count: tour.count, title: tour.step?.title || null, done: tour.done, busy: tour.busy, error: tour.error, box: tour.box ? { ...tour.box } : null, showMe: !!tour.step?.showMe, waits: !!tour.step?.done, last: !!tour.step?.last }
            },
            ids: async () => (await import('@/modules/tours/tours')).TOURS.filter(item => item.steps).map(item => item.id)
        },
        timelineX: (val) => {
            const tl = structureSettings().timeline.object
            if(!tl?._canvas) return null
            const rect = tl._canvas.getBoundingClientRect()
            return { x: rect.left + tl._toScreenPx(val), y: rect.top + (tl.getOptions().headerHeight || 30) / 2 }
        }
    }
}
