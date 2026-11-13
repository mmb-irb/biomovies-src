// The assistant connection, in the renderer (roadmap item 9): what an assistant (Claude Code, opencode with the model the
// user chose, VS Code's Copilot) asks for through biomovies' MCP helper (src/mcp/biomovies-mcp.js) reaches the main process
// (main-process/claudeCode.js), which passes each call here, with the assistant's name. The calls run one after the
// other (an assistant may ask for several at once), through the same runner as scripts (commands/runner.js), on the start
// screen or in the editor. What the assistant changes for one request is one undo step: beginRequest starts a new one, and
// so does anything the user does (structureHistory.js openGroup). While it works on a request the editor is locked
// (ClaudeCodeWorking.vue, and the menu: main-process/menuLock.js). What it ran is kept for Assistant > Save the
// Assistant's Commands as Script.
import { reactive } from 'vue'
import { runCommand, runScript } from '@/modules/commands/runner'
import { validateInput } from '@/modules/commands/validate'
import { ASSISTANT_TOOLS } from '@/modules/commands/definitions'
import { SCRIPT_VERSION } from '@/modules/commands/scriptFormat'
import structureHistory from '@/modules/structure/structureHistory'
import { newSessionRecord, recordCommands, commandsOf } from '@/modules/commands/sessionRecord'

const GROUP = 'claude-code'
const { closeHistoryGroup, history } = structureHistory()

// the connection's state (main-process/claudeCode.js: on, the sessions connected by assistant, why it could not be
// turned on, the setup command and lines, whether each assistant has the biomovies tools, whether opencode gets
// pictures), for its window (ModalClaudeCode.vue), which `visible` shows
export const claudeCodeConnection = reactive({
    visible: false, on: false, sessions: 0, assistants: {}, error: null, command: '', opencodeSnippet: '', vscodeSnippet: '',
    setup: { claudeCode: 'added', opencode: 'absent', vscode: 'absent' }, pictures: { opencode: false },
    // the window's tab: 'app' (the assistant in biomovies) or 'apps' (the other apps'); kept while the app runs
    tab: 'app'
})

// The assistant working on a request (ClaudeCodeWorking.vue): from beginRequest (or a call that changes the movie) until
// endRequest ('end'), the user stopping Claude Code during a call ('cancelled': cancelClaudeCodeCall), IDLE without a call
// ('idle': Claude forgot endRequest, or was stopped between calls, which Claude Code does not tell), the user's Esc in
// biomovies while it waits for Claude ('user'), no session left or the connection turned off ('gone': App.vue).
// `assistant`: which ('Claude Code', 'opencode'), `title`: the request's, `step`: what it is doing, `last`: what its
// last call did, said while it thinks about it (a
// check takes a second: its own step flashes by), `waitingSince`: when its last call ended (null while one runs),
// `idleAt`: when it unlocks by itself, `changed`: whether it changed the movie, `notice`: what happened when it stopped
// (shown a few seconds)
export const claudeCodeWork = reactive({ working: false, assistant: 'Claude Code', title: '', step: '', last: '', waitingSince: null, idleAt: null, changed: false, notice: '', inApp: false })
export const IDLE = 60000
const NOTICE = 6000
let idleTimer = null
let noticeTimer = null
// sent again after each call: the menu may have been replaced meanwhile (a project created)
const setBusy = (busy) => window.ipcRenderer.send('claude-code-busy', busy)
const startWork = () => {
    clearTimeout(idleTimer)
    clearTimeout(noticeTimer)
    if(!claudeCodeWork.working) claudeCodeWork.changed = false
    Object.assign(claudeCodeWork, { working: true, waitingSince: null, idleAt: null, notice: '' })
    setBusy(true)
}
const UNDO = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? '⌘Z' : 'Ctrl+Z'
const noticeOf = (reason, detail) => {
    const who = claudeCodeWork.assistant || 'The assistant'
    const kept = claudeCodeWork.changed ? ` What it did is kept: ${UNDO} undoes it.` : ''
    return {
        end: `${who} finished.${claudeCodeWork.changed ? ` ${UNDO} undoes what it did.` : ''}`,
        cancelled: `${who} was stopped${detail ? ` ${detail}` : ''}.${kept}`,
        idle: `${who} sent nothing for a minute: the editor is unlocked.${kept}`,
        user: `The editor is unlocked.${kept} If ${who} goes on, it locks again.`,
        gone: `${who} disconnected: the editor is unlocked.${kept}`,
        error: `${who} stopped: ${detail}${kept}`,
        limit: `${who} took too many steps and stopped.${kept}`
    }[reason] || ''
}
// `reason`: see claudeCodeWork; `detail`: where a stopped script stopped
export const stopWork = (reason = 'end', detail = '') => {
    clearTimeout(idleTimer)
    if(!claudeCodeWork.working) return
    const notice = noticeOf(reason, detail)
    Object.assign(claudeCodeWork, { working: false, title: '', step: '', last: '', waitingSince: null, idleAt: null, notice, inApp: false })
    clearTimeout(noticeTimer)
    if(notice) noticeTimer = setTimeout(() => { claudeCodeWork.notice = '' }, NOTICE)
    setBusy(false)
}
// Esc in biomovies while it waits for Claude (ClaudeCodeWorking.vue): the user stopped Claude Code between two calls
export const unlockWhileWaiting = () => {
    if(claudeCodeWork.working && claudeCodeWork.waitingSince !== null) stopWork('user')
}
// calls that change nothing: outside a request, they do not lock the editor
const READ_ONLY = ['describeEntry', 'describeStructure', 'describeTimeline', 'screenshot', 'previewMovie']
const stepOf = (name, input) => ({
    beginRequest: 'Starting',
    describeEntry: `Looking at ${input?.code ? String(input.code).toUpperCase() : 'the entry'}`,
    describeStructure: 'Looking at the structure',
    describeTimeline: 'Looking at the movie',
    screenshot: `Taking a picture${input?.time !== undefined ? ` at ${input.time} s` : ''}`,
    previewMovie: 'Checking the movie',
    runScript: 'Building'
})[name] || name
// what a call did (`outcome`: { ok, result | error }, as a script's results): a script by its last command when it is a
// look or a check (the guide's example ends with previewMovie)
const doneOf = (name, input, outcome) => {
    if(name === 'beginRequest') return ''
    if(name === 'runScript') {
        const results = outcome.result?.results || []
        if(!results.length) return 'runScript failed'
        const last = results[results.length - 1]
        if(last.ok && !last.skipped && READ_ONLY.includes(last.name)) return doneOf(last.name, input.commands[results.length - 1].input, last)
        const ran = results.filter(item => item.ok && !item.skipped).length
        return outcome.ok ? `Ran ${ran} command${ran === 1 ? '' : 's'}` : `Ran ${ran} of ${input.commands.length} commands: ${last.name} failed`
    }
    if(!outcome.ok) return `${name} failed`
    if(name === 'previewMovie') {
        const issues = outcome.result?.issues
        if(Array.isArray(issues)) return `Checked the movie: ${issues.length} issue${issues.length === 1 ? '' : 's'} found`
        return issues ? 'Checked the movie: no issues found' : 'Checked the movie'
    }
    return ({
        describeEntry: `Looked at ${input?.code ? String(input.code).toUpperCase() : 'the entry'}`,
        describeStructure: 'Looked at the structure',
        describeTimeline: 'Looked at the movie',
        screenshot: `Took a picture${input?.time !== undefined ? ` at ${input.time} s` : ''}`
    })[name] || `Ran ${name}`
}

// the record for Save the Assistant's Commands as Script: the requests' titles and the commands that worked (a
// runScript's one by one), in order, of the project worked on (commands/sessionRecord.js)
const session = newSessionRecord()
const record = (commands) => recordCommands(session, commands, { project: history.stack[0]?.id ?? null, working: claudeCodeWork.working })

const checkInput = (name, input) => {
    const error = validateInput(ASSISTANT_TOOLS.find(tool => tool.name === name).input_schema, input)
    return error ? `${name}: ${error}` : null
}

// the calls waiting or running, and those Claude Code cancelled (the user stopped it, e.g. Esc): one not started yet is
// not run, a script stops before its next command, and the editor is freed after it (`stopping`)
const queued = new Set()
const cancelled = new Set()
let stopping = false
export const cancelClaudeCodeCall = (id) => {
    if(!queued.has(id)) return
    cancelled.add(id)
    stopping = true
}

// `isCancelled`: whether a script stops before its next command (an external assistant's call: cancelled by its id)
const runTool = async (name, input, id, isCancelled = () => cancelled.has(id)) => {
    if(name === 'beginRequest') {
        const invalid = checkInput(name, input)
        if(invalid) return { ok: false, error: invalid }
        closeHistoryGroup()
        if(!session.started) session.started = new Date()
        if(input.title) session.requests.push(input.title)
        claudeCodeWork.title = input.title || ''
        return { ok: true, result: { note: 'What you change from now until endRequest is one undo step. The user cannot use the editor until you call endRequest.' } }
    }
    if(name === 'endRequest') {
        closeHistoryGroup()
        stopWork('end')
        return { ok: true, result: { note: 'The user has the editor back.' } }
    }
    if(name === 'runScript') {
        const invalid = checkInput(name, input)
        if(invalid) return { ok: false, error: invalid }
        const count = input.commands.length
        // a check at the end of a script (as the guide's example does) is said as such
        const onProgress = (i, command) => {
            if(!claudeCodeWork.working) return
            claudeCodeWork.step = READ_ONLY.includes(command.name) ? stepOf(command.name, command.input) : `Building: command ${i + 1} of ${count} (${command.name})`
        }
        const outcome = await runScript({ commands: input.commands }, { historyGroup: GROUP, onProgress, isCancelled })
        record(input.commands.filter((command, i) => outcome.results[i]?.ok && !outcome.results[i].skipped))
        return outcome.ok
            ? { ok: true, result: { results: outcome.results } }
            : { ok: false, error: outcome.error, result: { results: outcome.results } }
    }
    const outcome = await runCommand(name, input, {}, { historyGroup: GROUP })
    if(outcome.ok) record([{ name, input }])
    return outcome
}

// one call at a time, in the order they came
let queue = Promise.resolve()
export const handleClaudeCodeCall = ({ id, name, input, assistant }) => {
    queued.add(id)
    queue = queue.then(async () => {
        // a helper older than the assistant's name is Claude Code's
        claudeCodeWork.assistant = assistant || 'Claude Code'
        session.assistant = claudeCodeWork.assistant
        let outcome
        if(cancelled.has(id)) outcome = { ok: false, error: 'Stopped by the user.' }
        else {
            if(name === 'beginRequest' || (name !== 'endRequest' && !READ_ONLY.includes(name))) startWork()
            else if(claudeCodeWork.working) {
                clearTimeout(idleTimer)
                Object.assign(claudeCodeWork, { waitingSince: null, idleAt: null })
            }
            if(claudeCodeWork.working) Object.assign(claudeCodeWork, { step: stepOf(name, input), last: '' })
            try {
                outcome = await runTool(name, input ?? {}, id)
            } catch (e) {
                console.error(e)
                outcome = { ok: false, error: `${name} failed: ${e.message}` }
            }
        }
        queued.delete(id)
        cancelled.delete(id)
        const changes = !READ_ONLY.includes(name) && name !== 'beginRequest' && name !== 'endRequest'
        if(changes && (outcome.ok || outcome.result?.results?.some(item => item.ok))) claudeCodeWork.changed = true
        if(stopping) {
            stopping = false
            stopWork('cancelled', /before command \d+ of \d+/.exec(outcome.error || '')?.[0] || '')
        } else if(claudeCodeWork.working) {
            Object.assign(claudeCodeWork, { step: `Waiting for ${claudeCodeWork.assistant}`, last: doneOf(name, input ?? {}, outcome), waitingSince: Date.now(), idleAt: Date.now() + IDLE })
            setBusy(true)
            idleTimer = setTimeout(() => stopWork('idle'), IDLE)
        }
        // an outcome holding something IPC cannot copy (e.g. a reactive object of the project) goes as plain JSON
        // rather than leaving the assistant without an answer
        try {
            await window.ipcRenderer.invoke('claude-code-result', { id, outcome })
        } catch (e) {
            console.error(`${name}: its answer could not be sent as it is (${e.message}): sent as plain JSON`)
            await window.ipcRenderer.invoke('claude-code-result', { id, outcome: JSON.parse(JSON.stringify(outcome)) })
        }
    })
    return queue
}

// The in-app assistant (src/modules/assistant/assistantLoop.js, roadmap item 9, part 4): the same card, lock, runner,
// record and undo step as an external assistant's, for a whole request (from the user's request to the model's last
// answer). `stopper`: what Esc on the card does (stops the request).
let inAppStopper = null
export const beginInAppWork = (assistant, title, stopper) => {
    closeHistoryGroup()
    inAppStopper = stopper
    claudeCodeWork.assistant = assistant
    session.assistant = assistant
    if(!session.started) session.started = new Date()
    if(title) session.requests.push(title)
    startWork()
    Object.assign(claudeCodeWork, { inApp: true, title, step: 'Thinking', last: '' })
}
export const setInAppStep = (step) => {
    if(claudeCodeWork.working && claudeCodeWork.inApp) claudeCodeWork.step = step
}
// one call of the model, run as an external assistant's is
export const runInAppCall = async (name, input, isCancelled) => {
    if(claudeCodeWork.working) Object.assign(claudeCodeWork, { step: stepOf(name, input), last: '' })
    let outcome
    try {
        outcome = await runTool(name, input ?? {}, null, isCancelled)
    } catch (e) {
        console.error(e)
        outcome = { ok: false, error: `${name} failed: ${e.message}` }
    }
    if(!READ_ONLY.includes(name) && (outcome.ok || outcome.result?.results?.some(item => item.ok))) claudeCodeWork.changed = true
    if(claudeCodeWork.working) claudeCodeWork.last = doneOf(name, input ?? {}, outcome)
    // the result as plain JSON (it may hold reactive objects of the project)
    return JSON.parse(JSON.stringify(outcome))
}
// `reason`: 'end', 'cancelled', 'error' (with `detail`), 'limit'
export const endInAppWork = (reason = 'end', detail = '') => {
    inAppStopper = null
    closeHistoryGroup()
    stopWork(reason, detail)
}
// Esc on the card while the in-app assistant works (ClaudeCodeWorking.vue)
export const stopInAppWork = () => inAppStopper?.()

// what the assistants ran on the project worked on, as a script (null when nothing): run again from Assistant > Run
// Script..., from the start screen
export const claudeCodeScript = () => {
    const commands = commandsOf(session, history.stack[0]?.id ?? null)
    if(!commands.length) return null
    return {
        biomoviesScript: SCRIPT_VERSION,
        title: `${session.assistant || 'Assistant'}, ${session.started.toLocaleString()}`,
        ...(session.requests.length ? { description: `The requests: ${session.requests.join('; ')}.` } : {}),
        commands
    }
}
