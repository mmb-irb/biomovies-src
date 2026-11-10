// The in-app assistant in the editor (roadmap item 9, part 4, step 2): a request of the user runs the loop
// (conversation.js) with the model of the settings (each step through the main process, main-process/assistant.js:
// the keys stay there) and the editor's commands (the same runner, card, lock and undo step as an external assistant's:
// commands/claudeCode.js). The conversation is kept for the session, not in the project. The panel (step 3) shows
// `assistant`; until then, the console: biomovies.ask('A movie of 1HSG').
import { reactive } from 'vue'
import { runConversation, MAX_STEPS } from '@/modules/assistant/conversation'
import { withoutPictures } from '@/modules/assistant/messageFormat'
import { COMMANDS, ASSISTANT_TOOLS } from '@/modules/commands/definitions'
import { PANEL_INSTRUCTIONS, GUIDE } from '@/modules/commands/guide'
import { validateInput } from '@/modules/commands/validate'
import { beginInAppWork, setInAppStep, runInAppCall, endInAppWork, claudeCodeWork } from '@/modules/commands/claudeCode'
import structureHistory from '@/modules/structure/structureHistory'
import useStructureHistory from '@/modules/structure/useStructureHistory'

// the model's tools: the commands and runScript (not beginRequest / endRequest: a request is one undo step already)
const TOOLS = [...COMMANDS, ...ASSISTANT_TOOLS.filter(tool => tool.name === 'runScript')]
const TOOL_NAMES = TOOLS.map(tool => tool.name)
const SYSTEM = `${PANEL_INSTRUCTIONS}\n\n${GUIDE}`

// what the panel shows: the exchanges (the user's requests, the assistant's answers and steps), whether it works, and
// each request's model calls and tokens
export const assistant = reactive({
    messages: [],
    working: false,
    step: '',
    streaming: '',
    lastUsage: null,
    error: null
})

// the conversation as the model sees it (messageFormat.js), for this session
let history = []
let stopped = false
let requestId = 0
let currentRequest = null

const validate = (name, input) => {
    const tool = TOOLS.find(item => item.name === name)
    const error = tool ? validateInput(tool.input_schema, input) : null
    return error ? `${name}: ${error}` : null
}

const PICTURES_REFUSED = /image|picture|vision|multimodal|modalit/i

// the streamed text of the step on the way (main-process/assistant.js 'assistant-event'), heard once for the session
// (the page's bridge, public/preload.js, has no removeListener)
let listening = false
const listen = () => {
    if(listening) return
    listening = true
    window.ipcRenderer.on('assistant-event', (event) => {
        if(!event || event.requestId !== currentRequest) return
        if(event.type === 'text') assistant.streaming += event.text
        else if(event.type === 'tool') setInAppStep(`Writing ${event.name}`)
    })
}

export const stopAssistant = () => {
    if(!assistant.working) return
    stopped = true
    if(currentRequest !== null) window.ipcRenderer.invoke('assistant-stop', currentRequest)
}

// A request of the user. Resolves to the loop's result ({ status, text, error, usage }).
export const ask = async (text) => {
    if(assistant.working) return { status: 'busy', error: 'The assistant is working on a request: wait, or stop it.' }
    const request = String(text || '').trim()
    if(!request) return { status: 'error', error: 'An empty request.' }
    const current = await window.ipcRenderer.invoke('assistant-current')
    if(!current.model) return { status: 'error', error: 'Choose a model first: Assistant > Connection, In biomovies.' }
    if(!current.keySaved) return { status: 'error', error: `${current.providerName} needs your key: Assistant > Connection, In biomovies.` }
    const who = 'The assistant'
    stopped = false
    Object.assign(assistant, { working: true, step: 'Thinking', streaming: '', error: null, lastUsage: null })
    assistant.messages.push({ role: 'user', text: request })
    const reply = reactive({ role: 'assistant', text: '', steps: [], model: current.model, provider: current.providerName, usage: null, status: '' })
    assistant.messages.push(reply)
    beginInAppWork(who, request, stopAssistant)

    let pictures = current.pictures
    const onEvent = (event) => {
        if(event.type === 'step') {
            setInAppStep(event.step === 1 ? 'Thinking' : `Thinking (step ${event.step})`)
            assistant.step = 'Thinking'
        } else if(event.type === 'tool') {
            reply.steps.push({ name: event.name, ok: null })
        } else if(event.type === 'result') {
            const last = [...reply.steps].reverse().find(step => step.name === event.name && step.ok === null)
            if(last) last.ok = event.ok
        } else if(event.type === 'text') {
            reply.text = reply.text ? `${reply.text}\n\n${event.text}` : event.text
        }
    }
    listen()

    const chat = async (conversation) => {
        currentRequest = `r${++requestId}`
        assistant.streaming = ''
        let answer = await window.ipcRenderer.invoke('assistant-chat', { requestId: currentRequest, system: SYSTEM, history: JSON.parse(JSON.stringify(conversation)), tools: TOOLS })
        // a model that takes no pictures: once more without them, and none for the rest of the request
        if(!answer.ok && pictures && answer.kind === 'request' && PICTURES_REFUSED.test(answer.message)) {
            pictures = false
            answer = await window.ipcRenderer.invoke('assistant-chat', { requestId: currentRequest, system: SYSTEM, history: JSON.parse(JSON.stringify(withoutPictures(conversation))), tools: TOOLS })
        }
        currentRequest = null
        if(!answer.ok) throw Object.assign(new Error(answer.message), { kind: answer.kind })
        return answer.turn
    }

    const result = await runConversation({
        history,
        text: request,
        toolNames: TOOL_NAMES,
        chat,
        call: (name, input) => runInAppCall(name, input, () => stopped),
        validate,
        pictures,
        onEvent,
        isStopped: () => stopped
    })

    reply.usage = result.usage
    reply.status = result.status
    // what it changed, and the undo step that holds it (Undo all of it, while it is still the last one)
    reply.changed = claudeCodeWork.changed
    if(reply.changed) {
        const { history } = structureHistory()
        reply.historyId = history.stack[history.stack.length - 1]?.id || null
    }
    if(result.status === 'error') reply.error = result.error
    if(!reply.text && result.status === 'done') reply.text = 'Done.'
    Object.assign(assistant, { working: false, step: '', streaming: '', lastUsage: result.usage, error: result.status === 'error' ? result.error : null })
    const reason = { done: 'end', refused: 'end', stopped: 'cancelled', error: 'error', limit: 'limit' }[result.status] || 'end'
    endInAppWork(reason, result.status === 'error' ? result.error : '')
    if(result.status === 'limit') reply.error = `It took ${MAX_STEPS} steps without finishing: ask it to go on, or to do less at a time.`
    if(result.status === 'refused') reply.error = 'The model declined this request.'
    return result
}

// a new conversation (the panel's "New conversation"): the model forgets the earlier requests
export const clearConversation = () => {
    if(assistant.working) return
    history = []
    assistant.messages.splice(0)
    assistant.lastUsage = null
    assistant.error = null
}

// Whether a reply's request can still be undone in one go: it changed the movie, and its undo step is the last one and
// the current one (nothing done since, nothing undone)
export const canUndoReply = (reply) => {
    if(!reply?.changed || !reply.historyId || assistant.working) return false
    const { history, getIndex } = structureHistory()
    const last = history.stack[history.stack.length - 1]
    return last?.id === reply.historyId && getIndex() === history.stack.length - 1
}
// "Undo all of it": the request's undo step undone (undo first takes the cursor to the change: then once more)
export const undoReply = async (reply) => {
    if(!canUndoReply(reply)) return false
    const { getIndex } = structureHistory()
    const { undo } = useStructureHistory()
    const before = getIndex()
    await undo()
    if(getIndex() === before) await undo()
    reply.undone = getIndex() < before
    return reply.undone
}
// "Preview the movie": from the first frame, playing (the Player menu's entries, main-process/menu.js)
export const previewMovie = () => window.ipcRenderer.invoke('assistant-preview')
