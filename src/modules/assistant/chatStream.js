// Reading an OpenAI-style chat completion (roadmap item 9, part 4, step 1): the streamed answer (server-sent events,
// `data: {...}` lines, `data: [DONE]` at the end) put together into its text and its tool calls, and a server's error
// said in words. No imports: the main process uses it (main-process/assistant.js) and node checks it
// (tests/unit/assistantChat.test.js).

// A streamed answer, fed with the response's text as it arrives (`push`), read with `result()`. `onEvent` hears
// { type: 'text', text } for each piece of text and { type: 'tool', name } when a tool call starts.
export const createChatStream = (onEvent = () => {}) => {
    let buffer = ''
    let data = []
    let done = false
    const state = { content: '', calls: [], finishReason: null, usage: null }

    // one tool call's piece: by its index (OpenAI, most servers), else by its id, else a new one (some servers send
    // each call whole, without an index)
    const callFor = (piece) => {
        let call = null
        if(Number.isInteger(piece.index)) call = state.calls.find(entry => entry.index === piece.index)
        else if(piece.id) call = state.calls.find(entry => entry.id === piece.id)
        if(!call) {
            call = { index: Number.isInteger(piece.index) ? piece.index : state.calls.length, id: piece.id || null, name: '', arguments: '', extra: null }
            state.calls.push(call)
        }
        return call
    }

    const onChunk = (chunk) => {
        if(chunk.usage) state.usage = chunk.usage
        for(const choice of chunk.choices || []) {
            const delta = choice.delta || choice.message || {}
            if(typeof delta.content === 'string' && delta.content) {
                state.content += delta.content
                onEvent({ type: 'text', text: delta.content })
            }
            for(const piece of delta.tool_calls || []) {
                const call = callFor(piece)
                if(piece.id) call.id = piece.id
                const name = piece.function?.name
                if(name && !call.name) {
                    call.name = name
                    onEvent({ type: 'tool', name })
                } else if(name && call.name !== name) call.name += name
                // a provider's own data on the call, to be sent back with it unchanged (Gemini's thought signature:
                // extra_content.google.thought_signature; without it the next request is refused)
                if(piece.extra_content && typeof piece.extra_content === 'object') {
                    call.extra = call.extra || {}
                    for(const [key, value] of Object.entries(piece.extra_content)) {
                        call.extra[key] = value && typeof value === 'object' && !Array.isArray(value) ? { ...(call.extra[key] || {}), ...value } : value
                    }
                }
                if(typeof piece.function?.arguments === 'string') call.arguments += piece.function.arguments
                else if(piece.function?.arguments && typeof piece.function.arguments === 'object') call.arguments = JSON.stringify(piece.function.arguments)
            }
            if(choice.finish_reason) state.finishReason = choice.finish_reason
        }
    }

    // an event ends at a blank line; its data lines joined
    const endEvent = () => {
        if(!data.length) return
        const text = data.join('\n')
        data = []
        if(text.trim() === '[DONE]') { done = true; return }
        let chunk
        try { chunk = JSON.parse(text) } catch (e) { return }
        if(chunk.error) throw Object.assign(new Error(chunk.error.message || 'error in the answer'), { body: text })
        onChunk(chunk)
    }

    const push = (text) => {
        buffer += text
        let newline
        while((newline = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, newline).replace(/\r$/, '')
            buffer = buffer.slice(newline + 1)
            if(line === '') endEvent()
            else if(line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
            // comments (": keep-alive") and other fields are ignored
        }
    }

    // what the answer said: its text, its tool calls (arguments parsed; `error` when they are not JSON), why it ended
    const result = () => {
        if(buffer.trim()) push('\n')
        endEvent()
        const toolCalls = state.calls
            .sort((a, b) => a.index - b.index)
            .map((call, i) => {
                const text = call.arguments.trim() || '{}'
                const extra = call.extra ? { extra: call.extra } : {}
                try { return { id: call.id || `call_${i + 1}`, name: call.name, input: JSON.parse(text), ...extra } }
                catch (e) { return { id: call.id || `call_${i + 1}`, name: call.name, input: null, raw: text, error: 'its arguments are not valid JSON', ...extra } }
            })
        return { content: state.content, toolCalls, finishReason: state.finishReason, usage: state.usage, done }
    }

    return { push, result }
}

// The same from a whole (not streamed) answer's JSON
export const readCompletion = (json) => {
    const stream = createChatStream()
    stream.push(`data: ${JSON.stringify(json)}\n\n`)
    return stream.result()
}

// the error message in a server's body: { error: { message } }, [{ error: ... }] (Google), or the text itself
const messageOf = (body) => {
    if(!body) return ''
    try {
        let json = JSON.parse(body)
        if(Array.isArray(json)) json = json[0]
        const error = json?.error ?? json
        if(typeof error === 'string') return error
        return error?.message || error?.metadata?.raw || ''
    } catch (e) {
        return String(body).slice(0, 300)
    }
}

// seconds to wait before trying again: the Retry-After header, or a retryDelay ("34s") in Google's error details
const retryAfterOf = (headers, body) => {
    const header = headers?.['retry-after']
    if(header && !isNaN(Number(header))) return Math.ceil(Number(header))
    const match = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body || '')
    return match ? Math.ceil(Number(match[1])) : null
}

const QUOTA = /quota|resource_exhausted|insufficient|credit|balance|billing|exceeded your current/i
const REGION = /region|country|territor|location is not supported/i
const BUSY = /high demand|overloaded|over capacity|currently unavailable|temporarily unavailable|try again later/i
const NO_TOOLS = /tool[_ ]?(calling|use|calls?)?[`'"]?\s*(is|are)?\s*not supported|does not support (tools|tool calling|function calling)|tools? (are|is) not supported|function calling is not (enabled|supported)/i

// a wait in words: "7 s", "4 min", "about 22 h"
export const waitInWords = (seconds) => seconds < 90 ? `${seconds} s` : seconds < 5400 ? `${Math.round(seconds / 60)} min` : `about ${Math.round(seconds / 3600)} h`

// the model a server says to use instead ("Please update your code to use models/gemini-3.8-flash"), or null
export const replacementModel = (said) => {
    const match = /\buse (?:the )?(?:model )?(?:models\/)?([a-z0-9][\w.:-]*\d[\w.:-]*)/i.exec(said || '')
    return match ? match[1].replace(/[.,;:]+$/, '') : null
}

// A failed request said in words. `failure`: { status, headers (lowercase names), body } of the server's answer, or
// { network: message } when there was none. `context`: { providerName, keyURL, model, baseURL, local }.
// Returns { kind, message, retryAfter } (kind: 'network', 'key', 'quota', 'rate', 'model', 'request', 'server').
export const describeError = (failure, context = {}) => {
    const who = context.providerName || 'The server'
    if(failure.network) {
        const where = context.baseURL ? ` (${context.baseURL})` : ''
        return {
            kind: 'network',
            message: context.local
                ? `No answer from the server on this computer${where}: is LM Studio or Ollama running, with its server started?`
                : `No connection to ${who}${where}: check the internet connection. (${failure.network})`,
            retryAfter: null
        }
    }
    const { status, headers = {}, body = '' } = failure
    const said = messageOf(body)
    const detail = said ? ` (${said.replace(/\s+/g, ' ').trim().slice(0, 240)})` : ''
    // a model or the service not offered where the user is (OpenRouter answers 403 "not available in your region")
    if((status === 403 || status === 400 || status === 451) && REGION.test(said)) {
        return { kind: 'region', message: `${who} does not offer ${context.model ? `"${context.model}"` : 'this'} in your region: choose another model or provider.${detail}`, retryAfter: null }
    }
    // a request larger than the key's tokens a minute (Groq: 413 "Request too large ... tokens per minute (TPM): Limit
    // 8000, Requested 15476"): the plan of the key is too small for the assistant
    if(status === 413 || /tokens per minute|\bTPM\b|request too large/i.test(said)) {
        const limit = /limit:?\s*(\d+)/i.exec(said)?.[1]
        const requested = /requested:?\s*(\d+)/i.exec(said)?.[1]
        const numbers = limit && requested ? ` (${Number(limit).toLocaleString('en')} tokens a minute; one step of the assistant sends about ${Number(requested).toLocaleString('en')})` : ''
        return { kind: 'size', message: `The plan of this key at ${who} is too small for the assistant${numbers}: use a paid plan for the key, or another provider.`, retryAfter: null }
    }
    // the model cannot use tools: the assistant cannot work with it
    if(NO_TOOLS.test(said)) {
        return { kind: 'tools', message: `${context.model ? `"${context.model}"` : 'This model'} cannot use tools, which the assistant needs: choose another one.`, retryAfter: null }
    }
    // the model is overloaded at the provider (Google's newest Gemini models: "high demand")
    if((status === 503 || status === 529 || status === 429 || status === 500) && BUSY.test(said)) {
        const retryAfter = retryAfterOf(headers, body)
        return { kind: 'busy', message: `${context.model ? `"${context.model}"` : 'The model'} is overloaded at ${who} right now (too much demand): try again later${retryAfter ? ` (in ${waitInWords(retryAfter)})` : ''}, or choose an older or smaller model.`, retryAfter }
    }
    if(status === 401 || status === 403 || /api key not valid|invalid api key|incorrect api key|valid api key|api key (is )?missing|unauthorized/i.test(said)) {
        return { kind: 'key', message: `${who} did not accept the key: check it${context.keyURL ? `, or make a new one at ${context.keyURL}` : ''}.${detail}`, retryAfter: null }
    }
    // a prepaid balance used up (OpenRouter, DeepSeek: 402 "insufficient credits" / "insufficient balance")
    if(status === 402 || /insufficient (credits?|balance)|credit balance|add (more )?credits?|out of credits/i.test(said)) {
        const where = context.creditsURL ? ` (${context.creditsURL})` : ''
        return { kind: 'credit', message: `No credit left at ${who}: add credit on its credits page${where}, or use a free model.`, retryAfter: null }
    }
    if((status === 429 && QUOTA.test(said)) || (status === 400 && QUOTA.test(said))) {
        const retryAfter = retryAfterOf(headers, body)
        // Google: "limit: 0" is a model the free tier does not include at all
        if(/limit:\s*0\b/.test(said)) {
            return { kind: 'quota', message: `${context.model ? `"${context.model}"` : 'This model'} has no free quota at ${who}: choose another model (a Flash one), or add billing to the key's project.${detail}`, retryAfter }
        }
        return { kind: 'quota', message: `The key's quota at ${who} is used up for now${retryAfter ? `: it may work again in ${waitInWords(retryAfter)}` : ': wait until it renews, or use another key or provider'}.${detail}`, retryAfter }
    }
    if(status === 429) {
        const retryAfter = retryAfterOf(headers, body)
        return { kind: 'rate', message: `Too many requests to ${who} in a short time: try again${retryAfter ? ` in ${waitInWords(retryAfter)}` : ' in a minute'}.`, retryAfter }
    }
    if(status === 404 || /model.*(not found|does not exist|not supported|no longer available)|no such model|unknown model|no longer available/i.test(said)) {
        const instead = replacementModel(said)
        return { kind: 'model', message: `${who} does not offer the model "${context.model || ''}"${instead ? `: use ${instead}` : ': choose another one'}.${detail}`, retryAfter: null, instead }
    }
    if(status >= 500) {
        return { kind: 'server', message: `${who} has a problem right now (error ${status}): try again later.${detail}`, retryAfter: retryAfterOf(headers, body) }
    }
    return { kind: 'request', message: `${who} refused the request (error ${status})${detail || '.'}`, retryAfter: null }
}
