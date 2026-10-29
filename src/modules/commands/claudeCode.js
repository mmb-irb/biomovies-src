// The Claude Code connection, in the renderer (roadmap item 9): what Claude Code asks for through biomovies' MCP helper
// (src/mcp/biomovies-mcp.js) reaches the main process (main-process/claudeCode.js), which passes each call here. The
// calls run one after the other (Claude Code may ask for several at once), through the same runner as scripts
// (commands/runner.js), on the start screen or in the editor. What Claude changes for one request is one undo step:
// beginRequest starts a new one, and so does anything the user does (structureHistory.js openGroup). While Claude works
// on a request the editor is locked (ClaudeCodeWorking.vue, and the menu: main-process/menuLock.js). What it ran is kept
// for Debugging > Save Claude Code's Commands as Script.
import { reactive } from 'vue'
import { runCommand, runScript } from '@/modules/commands/runner'
import { validateInput } from '@/modules/commands/validate'
import { ASSISTANT_TOOLS } from '@/modules/commands/definitions'
import { SCRIPT_VERSION } from '@/modules/commands/scriptFormat'
import structureHistory from '@/modules/structure/structureHistory'

const GROUP = 'claude-code'
const { closeHistoryGroup } = structureHistory()

// the connection's state (main-process/claudeCode.js: on, sessions connected, why it could not be turned on, the setup
// command, whether Claude Code has the biomovies tools), for its window (ModalClaudeCode.vue), which `visible` shows
export const claudeCodeConnection = reactive({ visible: false, on: false, sessions: 0, error: null, command: '', setup: 'added' })

// Claude working on a request (ClaudeCodeWorking.vue): from beginRequest (or a call that changes the movie) until
// endRequest ('end'), the user stopping Claude Code during a call ('cancelled': cancelClaudeCodeCall), IDLE without a call
// ('idle': Claude forgot endRequest, or was stopped between calls, which Claude Code does not tell), the user's Esc in
// biomovies while it waits for Claude ('user'), no session left or the connection turned off ('gone': App.vue).
// `title`: the request's, `step`: what it is doing, `waitingSince`: when its last call ended (null while one runs),
// `idleAt`: when it unlocks by itself, `changed`: whether it changed the movie, `notice`: what happened when it stopped
// (shown a few seconds)
export const claudeCodeWork = reactive({ working: false, title: '', step: '', waitingSince: null, idleAt: null, changed: false, notice: '' })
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
    const kept = claudeCodeWork.changed ? ` What it did is kept: ${UNDO} undoes it.` : ''
    return {
        end: `Claude Code finished.${claudeCodeWork.changed ? ` ${UNDO} undoes what it did.` : ''}`,
        cancelled: `Claude Code was stopped${detail ? ` ${detail}` : ''}.${kept}`,
        idle: `Claude Code sent nothing for a minute: the editor is unlocked.${kept}`,
        user: `The editor is unlocked.${kept} If Claude Code goes on, it locks again.`,
        gone: `Claude Code disconnected: the editor is unlocked.${kept}`
    }[reason] || ''
}
// `reason`: see claudeCodeWork; `detail`: where a stopped script stopped
export const stopWork = (reason = 'end', detail = '') => {
    clearTimeout(idleTimer)
    if(!claudeCodeWork.working) return
    const notice = noticeOf(reason, detail)
    Object.assign(claudeCodeWork, { working: false, title: '', step: '', waitingSince: null, idleAt: null, notice })
    clearTimeout(noticeTimer)
    if(notice) noticeTimer = setTimeout(() => { claudeCodeWork.notice = '' }, NOTICE)
    setBusy(false)
}
// Esc in biomovies while it waits for Claude (ClaudeCodeWorking.vue): the user stopped Claude Code between two calls
export const unlockWhileWaiting = () => {
    if(claudeCodeWork.working && claudeCodeWork.waitingSince !== null) stopWork('user')
}
// calls that change nothing: outside a request, they do not lock the editor
const READ_ONLY = ['describeStructure', 'describeTimeline', 'screenshot']
const stepOf = (name, input) => ({
    beginRequest: 'Starting',
    describeStructure: 'Looking at the structure',
    describeTimeline: 'Looking at the movie',
    screenshot: `Taking a picture${input?.time !== undefined ? ` at ${input.time} s` : ''}`,
    runScript: 'Building'
})[name] || name

// this session's record: the requests' titles and the commands that worked (a runScript's one by one), in order
const session = { started: null, requests: [], commands: [] }
const record = (commands) => {
    if(!session.started) session.started = new Date()
    session.commands.push(...commands.map(({ name, input }) => ({ name, ...(input && Object.keys(input).length ? { input } : {}) })))
}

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

const runTool = async (name, input, id) => {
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
        const onProgress = (i, command) => {
            if(claudeCodeWork.working) claudeCodeWork.step = `Building: command ${i + 1} of ${count} (${command.name})`
        }
        const outcome = await runScript({ commands: input.commands }, { historyGroup: GROUP, onProgress, isCancelled: () => cancelled.has(id) })
        record(input.commands.filter((command, i) => outcome.results[i]?.ok))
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
export const handleClaudeCodeCall = ({ id, name, input }) => {
    queued.add(id)
    queue = queue.then(async () => {
        let outcome
        if(cancelled.has(id)) outcome = { ok: false, error: 'Stopped by the user.' }
        else {
            if(name === 'beginRequest' || (name !== 'endRequest' && !READ_ONLY.includes(name))) startWork()
            else if(claudeCodeWork.working) {
                clearTimeout(idleTimer)
                Object.assign(claudeCodeWork, { waitingSince: null, idleAt: null })
            }
            if(claudeCodeWork.working) claudeCodeWork.step = stepOf(name, input)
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
            Object.assign(claudeCodeWork, { step: 'Waiting for Claude Code', waitingSince: Date.now(), idleAt: Date.now() + IDLE })
            setBusy(true)
            idleTimer = setTimeout(() => stopWork('idle'), IDLE)
        }
        await window.ipcRenderer.invoke('claude-code-result', { id, outcome })
    })
    return queue
}

// what Claude Code ran in this session, as a script (null when nothing): run again from Debugging > Run Script...
export const claudeCodeScript = () => {
    if(!session.commands.length) return null
    return {
        biomoviesScript: SCRIPT_VERSION,
        title: `Claude Code, ${session.started.toLocaleString()}`,
        ...(session.requests.length ? { description: `The requests: ${session.requests.join('; ')}.` } : {}),
        commands: session.commands
    }
}
