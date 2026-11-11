// The in-app assistant's connection to a model (roadmap item 9, part 4, step 1): the provider, model and address the
// user chose (userData/assistant.json, outside any project), the user's key for each provider (userData/
// assistant-keys.json, encrypted with Electron's safeStorage: the system keychain; never sent to the renderer, never in
// a project or the app), and the requests, made here with net.fetch (the system's proxy settings): OpenAI-style chat
// completions with tools, streamed, read by src/modules/assistant/chatStream.js. Errors in words (describeError).
// Settings in Assistant > Connection, "In biomovies" (src/components/common/AssistantSettings.vue). Step 2 runs the
// model's tool calls through the assistants' runner; step 4 adds Anthropic's own API.

import { app, ipcMain, net, safeStorage } from 'electron'
import shared from './shared-vars'
import fs from 'fs'
import path from 'path'
import { PROVIDERS, DEFAULT_PROVIDER, providerById, suggestedModel, cleanBaseURL, chatModels, sortModels } from '../src/modules/assistant/providers'
import { createChatStream, describeError } from '../src/modules/assistant/chatStream'
import { listAnthropicModels, testAnthropic, anthropicChat, turnOfAnthropic } from './assistantAnthropic'
import { toOpenAIMessages, toAnthropicMessages, toolsForOpenAI, toolsForAnthropic } from '../src/modules/assistant/messageFormat'

const settingsFile = () => path.join(app.getPath('userData'), 'assistant.json')
const keysFile = () => path.join(app.getPath('userData'), 'assistant-keys.json')

// a 32 x 32 picture (a blue disc on red) for the Test: whether the model takes pictures
const TEST_PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAd0lEQVR42mO8IyfHQEvAxEBjMGrBqAWUAxbilTrJ7UPm7nvkRIwuRmIyGprRJFnDRInpBGUJW0BQP0E1TBSaTlDlwCVT4p2PX/1oTh7EFhBZEhBUP6BBRLwn8KhkIlsnkWqYKNRP0AWMxLeLaFgfjGa0UQsG1gIAevAln/GGRMUAAAAASUVORK5CYII='

const readJSON = (file, fallback) => {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { return fallback }
}
const writeJSON = (file, value) => {
    fs.writeFileSync(file, JSON.stringify(value, null, 1), { mode: 0o600 })
}

// { provider, models: { id: model }, baseURLs: { local, other }, pictures, keyHints: { id: last four characters },
// secure: whether the keys are encrypted (found when one is saved), noticeHidden: the panel's "Before your first
// request" window not to be shown again }. The hints let the settings say "saved (…1234)"
// without opening the keychain (macOS asks for each new build of the app: only when a key is used).
const readSettings = () => {
    const stored = readJSON(settingsFile(), {})
    return {
        provider: PROVIDERS.some(p => p.id === stored.provider) ? stored.provider : DEFAULT_PROVIDER,
        models: stored.models && typeof stored.models === 'object' ? stored.models : {},
        baseURLs: stored.baseURLs && typeof stored.baseURLs === 'object' ? stored.baseURLs : {},
        pictures: stored.pictures === true,
        keyHints: stored.keyHints && typeof stored.keyHints === 'object' ? stored.keyHints : {},
        secure: stored.secure !== false,
        noticeHidden: stored.noticeHidden === true
    }
}

// The keys. Encrypted by the system (macOS Keychain, Windows DPAPI, the Linux keyring); where the system has nothing to
// encrypt with (Linux without a keyring: safeStorage's "basic_text"), a key is kept for this session only, in memory.
const sessionKeys = {}
// keys read from the keychain once, kept for this run (one system question at most)
const readKeys = {}
const secureStorage = () => {
    if(!safeStorage.isEncryptionAvailable()) return false
    const backend = typeof safeStorage.getSelectedStorageBackend === 'function' ? safeStorage.getSelectedStorageBackend() : null
    return backend !== 'basic_text'
}
const readKey = (providerId) => {
    if(sessionKeys[providerId]) return sessionKeys[providerId]
    if(readKeys[providerId] !== undefined) return readKeys[providerId]
    const stored = readJSON(keysFile(), {})[providerId]
    if(!stored) return ''
    let key = ''
    try { key = secureStorage() ? safeStorage.decryptString(Buffer.from(stored, 'base64')) : '' } catch (e) { key = '' }
    readKeys[providerId] = key
    return key
}
// returns whether it is encrypted on disk (false: kept for this session only)
const writeKey = (providerId, key) => {
    const keys = readJSON(keysFile(), {})
    delete sessionKeys[providerId]
    delete readKeys[providerId]
    let secure = true
    if(!key) delete keys[providerId]
    else if(secureStorage()) { keys[providerId] = safeStorage.encryptString(key).toString('base64'); readKeys[providerId] = key }
    else { sessionKeys[providerId] = key; delete keys[providerId]; secure = false }
    writeJSON(keysFile(), keys)
    return secure
}

const baseURLOf = (provider, settings, typed) => {
    if(!provider.editableURL) return provider.baseURL
    return cleanBaseURL(typed !== undefined ? typed : (settings.baseURLs[provider.id] || provider.baseURL))
}

// What the settings window shows: never the keys, only whether one is saved (and its last four characters)
const state = () => {
    const settings = readSettings()
    // which keys are saved: the key file says it without decrypting (keys saved before the hints existed: no end)
    const onDisk = readJSON(keysFile(), {})
    const keys = {}
    for(const provider of PROVIDERS) {
        const end = sessionKeys[provider.id] ? sessionKeys[provider.id].slice(-4) : settings.keyHints[provider.id]
        keys[provider.id] = end || onDisk[provider.id] || sessionKeys[provider.id] ? { saved: true, end: end || '' } : { saved: false, end: '' }
    }
    return {
        provider: settings.provider,
        models: settings.models,
        baseURLs: Object.fromEntries(PROVIDERS.filter(p => p.editableURL).map(p => [p.id, settings.baseURLs[p.id] || p.baseURL])),
        pictures: settings.pictures,
        keys,
        secure: settings.secure
    }
}

// `form`: { provider, model, baseURL, pictures, key } (key: undefined keeps the saved one, '' forgets it)
const save = (form) => {
    const settings = readSettings()
    const provider = providerById(form.provider)
    settings.provider = provider.id
    if(typeof form.model === 'string') settings.models[provider.id] = form.model.trim()
    if(provider.editableURL && typeof form.baseURL === 'string') settings.baseURLs[provider.id] = cleanBaseURL(form.baseURL)
    if(typeof form.pictures === 'boolean') settings.pictures = form.pictures
    if(typeof form.key === 'string') {
        const key = form.key.trim()
        const secure = writeKey(provider.id, key)
        if(key && secure) settings.keyHints[provider.id] = key.slice(-4)
        else delete settings.keyHints[provider.id]
        if(key) settings.secure = secure
    }
    writeJSON(settingsFile(), settings)
    return state()
}

// the connection of a provider: its address, key (the typed one if any, else the saved one) and model
const connectionOf = (form = {}) => {
    const settings = readSettings()
    const provider = providerById(form.provider || settings.provider)
    const key = typeof form.key === 'string' && form.key.trim() ? form.key.trim() : readKey(provider.id)
    return {
        provider,
        baseURL: baseURLOf(provider, settings, form.baseURL),
        key,
        model: (typeof form.model === 'string' ? form.model : settings.models[provider.id] || '').trim(),
        pictures: typeof form.pictures === 'boolean' ? form.pictures : settings.pictures
    }
}

const contextOf = (connection) => ({
    // a server the user typed is "the server", not "Other"
    providerName: connection.provider.id === 'other' ? 'The server' : connection.provider.name,
    keyURL: connection.provider.keyURL,
    creditsURL: connection.provider.creditsURL,
    model: connection.model,
    baseURL: connection.baseURL,
    local: connection.provider.id === 'local'
})

class AssistantError extends Error {
    constructor(described) {
        super(described.message)
        this.kind = described.kind
        this.retryAfter = described.retryAfter
        // a model the server named to use instead
        this.instead = described.instead || null
    }
}

// A request to the provider: the answer, or an AssistantError saying what went wrong
const request = async (connection, route, { method = 'GET', body = null, timeout = 60000, signal = null } = {}) => {
    if(!connection.baseURL) throw new AssistantError({ kind: 'request', message: 'There is no address for the server: type it in the settings (it starts with http:// or https://).' })
    if(connection.provider.needsKey && !connection.key) throw new AssistantError({ kind: 'key', message: `There is no key for ${connection.provider.name}: paste one in the settings${connection.provider.keyURL ? ` (${connection.provider.keyLabel || 'get one'} at ${connection.provider.keyURL})` : ''}.` })
    const headers = { 'Content-Type': 'application/json' }
    if(connection.key) headers.Authorization = `Bearer ${connection.key}`
    // OpenRouter's own headers, to name the app in its statistics
    if(connection.provider.id === 'openrouter') {
        headers['HTTP-Referer'] = 'https://mmb-irb.github.io/biomovies/'
        headers['X-Title'] = 'biomovies'
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('timeout')), timeout)
    const abort = () => controller.abort(new Error('stopped'))
    signal?.addEventListener('abort', abort)
    try {
        let response
        try {
            response = await net.fetch(`${connection.baseURL}${route}`, { method, headers, body: body ? JSON.stringify(body) : null, signal: controller.signal })
        } catch (e) {
            if(signal?.aborted) throw new AssistantError({ kind: 'stopped', message: 'Stopped.' })
            const reason = controller.signal.aborted ? `no answer in ${Math.round(timeout / 1000)} s` : (e.message || String(e))
            throw new AssistantError(describeError({ network: reason }, contextOf(connection)))
        }
        if(!response.ok) {
            const text = await response.text().catch(() => '')
            const lower = {}
            response.headers.forEach((value, name) => { lower[name.toLowerCase()] = value })
            throw new AssistantError(describeError({ status: response.status, headers: lower, body: text }, contextOf(connection)))
        }
        return { response, finish: () => { clearTimeout(timer); signal?.removeEventListener('abort', abort) } }
    } catch (e) {
        clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
        throw e
    }
}

// The models a provider offers (GET /models), sorted
// Only the models that can chat with tools (assistant/providers.js chatModels), newest first where the names say it
const listModels = async (form = {}) => {
    const connection = connectionOf(form)
    if(connection.provider.api === 'anthropic') {
        if(!connection.key) throw new AssistantError({ kind: 'key', message: `There is no key for Anthropic: paste one in the settings (get one at ${connection.provider.keyURL}).` })
        const models = await listAnthropicModels(connection.key)
        const ids = models.map(model => model.id)
        return { models: ids, names: Object.fromEntries(models.map(model => [model.id, model.name])), suggested: suggestedModel(connection.provider, ids) }
    }
    const { response, finish } = await request(connection, '/models', { timeout: 20000 })
    try {
        const json = await response.json()
        const ids = sortModels(connection.provider, chatModels(connection.provider, json.data || json.models || []))
        return { models: ids, names: {}, suggested: suggestedModel(connection.provider, ids) }
    } finally {
        finish()
    }
}

// One chat completion, streamed: `messages` and `tools` in the OpenAI format; `onEvent` hears the text as it comes and
// the tool calls as they start. Resolves to { content, toolCalls, finishReason, usage, ms }.
const chat = async ({ messages, tools = null, maxTokens = 4096, form = {} } = {}, onEvent = () => {}, signal = null) => {
    const connection = connectionOf(form)
    if(!connection.model) throw new AssistantError({ kind: 'model', message: `Choose a model of ${connection.provider.name} in the settings.` })
    const body = { model: connection.model, messages, stream: true, max_tokens: maxTokens }
    if(tools && tools.length) body.tools = tools
    // the tokens used, at the end of the stream (OpenAI and most servers; ignored by the others)
    body.stream_options = { include_usage: true }
    const started = Date.now()
    const { response, finish } = await request(connection, '/chat/completions', { method: 'POST', body, timeout: 300000, signal })
    const stream = createChatStream(onEvent)
    const decoder = new TextDecoder()
    try {
        const reader = response.body.getReader()
        for(;;) {
            const { value, done } = await reader.read()
            if(done) break
            stream.push(decoder.decode(value, { stream: true }))
        }
        stream.push(decoder.decode())
        return { ...stream.result(), ms: Date.now() - started }
    } catch (e) {
        if(e instanceof AssistantError) throw e
        if(signal?.aborted) throw new AssistantError({ kind: 'stopped', message: 'Stopped.' })
        throw new AssistantError(e.body ? describeError({ status: 400, body: e.body }, contextOf(connection)) : describeError({ network: e.message || String(e) }, contextOf(connection)))
    } finally {
        finish()
    }
}

// The settings' Test, with what is typed (saved or not): the key and the model answer, the model calls a tool (the
// assistant cannot work without), and whether it takes pictures (two short requests)
const PING = { type: 'function', function: { name: 'ping', description: 'Answers pong. Call it when asked to.', parameters: { type: 'object', properties: {}, additionalProperties: false } } }
const test = async (form = {}) => {
    const connection = connectionOf(form)
    if(connection.provider.api === 'anthropic') {
        if(!connection.key) return { ok: false, kind: 'key', message: `There is no key for Anthropic: paste one in the settings (get one at ${connection.provider.keyURL}).` }
        if(!connection.model) return { ok: false, kind: 'model', message: 'Choose a model of Anthropic first.' }
        return testAnthropic(connection.key, connection.model)
    }
    try {
        const first = await chat({
            messages: [{ role: 'user', content: 'Call the ping tool, once, with no arguments.' }],
            tools: [PING],
            maxTokens: 200,
            form
        })
        const usesTools = first.toolCalls.some(call => call.name === 'ping')
        let readsPictures = false
        let picturesNote = ''
        try {
            await chat({
                messages: [{ role: 'user', content: [
                    { type: 'text', text: 'What colours are in this picture? Answer in five words at most.' },
                    { type: 'image_url', image_url: { url: TEST_PICTURE } }
                ] }],
                maxTokens: 50,
                form
            })
            readsPictures = true
        } catch (e) {
            if(e.kind === 'key' || e.kind === 'network' || e.kind === 'quota' || e.kind === 'rate') picturesNote = ` (pictures not checked: ${e.message})`
        }
        const parts = [`${connection.model} answered in ${(first.ms / 1000).toFixed(1)} s`]
        parts.push(usesTools ? 'it uses tools' : 'it did not call the tool it was given: the assistant needs a model that calls tools')
        parts.push(readsPictures ? 'it reads pictures' : `it does not take pictures${picturesNote}`)
        return { ok: usesTools, message: `Connected: ${parts.join('; ')}.`, usesTools, readsPictures }
    } catch (e) {
        return { ok: false, message: e.message || String(e), kind: e.kind || 'request', instead: e.instead || null }
    }
}

const failure = (e) => ({ ok: false, message: e.message || String(e), kind: e.kind || 'request', retryAfter: e.retryAfter || null })

// One step of the in-app assistant (src/modules/assistant/assistantLoop.js, step 2): the conversation (its own form,
// assistant/messageFormat.js) in the provider's format, streamed, answered as the loop's turn ({ text, toolCalls, stop,
// usage, raw }). The streamed text and the tool calls starting go to the page as 'assistant-event'. 'assistant-stop'
// aborts it. The output limit: DeepSeek's chat model takes at most 8192 tokens.
const running = new Map()
const OUTPUT = { deepseek: 8192 }
const chatStep = async (sender, { requestId, system, history, tools }) => {
    const connection = connectionOf()
    const controller = new AbortController()
    running.set(requestId, controller)
    const send = (event) => { if(!sender.isDestroyed()) sender.send('assistant-event', { requestId, ...event }) }
    try {
        if(connection.provider.api === 'anthropic') {
            if(!connection.key) throw new AssistantError({ kind: 'key', message: `There is no key for Anthropic: paste one in the settings (Assistant > Connection, In biomovies).` })
            if(!connection.model) throw new AssistantError({ kind: 'model', message: 'Choose a model of Anthropic in the settings.' })
            const { message, ms } = await anthropicChat(connection.key, {
                model: connection.model,
                system,
                messages: toAnthropicMessages(history),
                tools: toolsForAnthropic(tools)
            }, send, controller.signal)
            return { ok: true, turn: turnOfAnthropic(message), ms, model: connection.model, provider: connection.provider.name }
        }
        const result = await chat({
            messages: toOpenAIMessages(system, history),
            tools: toolsForOpenAI(tools),
            maxTokens: OUTPUT[connection.provider.id] || 16000
        }, send, controller.signal)
        const usage = result.usage || {}
        return {
            ok: true,
            turn: {
                text: (result.content || '').trim(),
                toolCalls: result.toolCalls,
                stop: result.finishReason,
                usage: { input: usage.prompt_tokens || 0, output: usage.completion_tokens || 0, cached: usage.prompt_tokens_details?.cached_tokens || 0 }
            },
            ms: result.ms,
            model: connection.model,
            provider: connection.provider.name
        }
    } catch (e) {
        return failure(e)
    } finally {
        running.delete(requestId)
    }
}

export const registerAssistantHandlers = () => {
    ipcMain.handle('assistant-state', () => state())
    ipcMain.handle('assistant-save', (event, form) => save(form || {}))
    ipcMain.handle('assistant-models', async (event, form) => {
        try { return { ok: true, ...(await listModels(form || {})) } } catch (e) { return failure(e) }
    })
    ipcMain.handle('assistant-test', (event, form) => test(form || {}))
    ipcMain.handle('assistant-chat', (event, request) => chatStep(event.sender, request || {}))
    ipcMain.handle('assistant-stop', (event, requestId) => { running.get(requestId)?.abort(); return true })
    // the panel's "Preview the movie": the Player menu's first frame, then play (main-process/menu.js 'shortcut')
    ipcMain.handle('assistant-preview', () => {
        const win = shared.mainWindow
        if(!win || win.isDestroyed()) return false
        win.webContents.send('shortcut', 'first')
        setTimeout(() => { if(!win.isDestroyed()) win.webContents.send('shortcut', 'play') }, 300)
        return true
    })
    // what the panel says it works with (no key)
    ipcMain.handle('assistant-current', () => {
        const connection = connectionOf()
        const settings = readSettings()
        return {
            provider: connection.provider.id,
            providerName: connection.provider.name,
            model: connection.model,
            pictures: connection.pictures,
            local: connection.provider.id === 'local',
            noticeHidden: settings.noticeHidden,
            keySaved: !connection.provider.needsKey || !!(settings.keyHints[connection.provider.id] || readJSON(keysFile(), {})[connection.provider.id] || sessionKeys[connection.provider.id])
        }
    })
    // "Do not show this again" in the panel's "Before your first request" window
    ipcMain.handle('assistant-notice-hidden', (event, hidden) => {
        const settings = readSettings()
        settings.noticeHidden = hidden !== false
        writeJSON(settingsFile(), settings)
        return settings.noticeHidden
    })
    // for development (the console: biomovies.resetAssistant()): every saved key forgotten (the key file emptied, the
    // hints and the session's keys gone) and the first-request window shown again; the provider, models and addresses
    // kept. The keychain item itself is the system's: left as it is.
    ipcMain.handle('assistant-reset', () => {
        writeJSON(keysFile(), {})
        for(const id of Object.keys(sessionKeys)) delete sessionKeys[id]
        for(const id of Object.keys(readKeys)) delete readKeys[id]
        const settings = readSettings()
        settings.keyHints = {}
        settings.noticeHidden = false
        writeJSON(settingsFile(), settings)
        return state()
    })
}

// for step 2 (the loop) and the checks
export { chat, listModels, test, state, save, AssistantError }
