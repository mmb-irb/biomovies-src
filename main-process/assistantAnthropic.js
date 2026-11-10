// The in-app assistant on Anthropic's own Messages API (roadmap item 9, part 4), through the official SDK
// (@anthropic-ai/sdk), with the user's own key (main-process/assistant.js keeps it encrypted and passes it here; biomovies
// ships none). The models (the Models API, with whether each takes pictures), a streamed chat with the user-defined
// tools, and the settings' Test. Errors said in words with the SDK's typed errors.

import Anthropic from '@anthropic-ai/sdk'
import { waitInWords } from '../src/modules/assistant/chatStream'

const NAME = 'Anthropic'
const KEY_URL = 'https://console.anthropic.com/settings/keys'

// Models that take Anthropic's server-side refusal fallback in its "default" form (the request is re-run on a fallback
// model when this one declines it on policy grounds): Claude Fable 5.1, Claude Opus 5.5, Claude Opus 5, Claude Sonnet 5.5
const FALLBACK_MODELS = new Set(['claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5'])
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

const clientFor = (key, options = {}) => new Anthropic({ apiKey: key, maxRetries: 1, ...options })

class AnthropicAssistantError extends Error {
    constructor(kind, message, retryAfter = null) {
        super(message)
        this.kind = kind
        this.retryAfter = retryAfter
    }
}

// The SDK's typed errors in words, most specific first (APIConnectionError is a subclass of APIError)
const describe = (e, model) => {
    if(e instanceof AnthropicAssistantError) return e
    const said = e?.error?.error?.message || e?.message || String(e)
    if(e instanceof Anthropic.APIUserAbortError) return new AnthropicAssistantError('stopped', 'Stopped.')
    if(e instanceof Anthropic.AuthenticationError) return new AnthropicAssistantError('key', `${NAME} did not accept the key: check it, or make a new one at ${KEY_URL}.`)
    if(e instanceof Anthropic.NotFoundError) return new AnthropicAssistantError('model', `${NAME} does not offer the model "${model || ''}" to this key: choose another one.`)
    if(e instanceof Anthropic.RateLimitError) {
        const header = e.headers?.get?.('retry-after')
        const retryAfter = header && !isNaN(Number(header)) ? Math.ceil(Number(header)) : null
        return new AnthropicAssistantError('rate', `Too many requests to ${NAME} in a short time: try again${retryAfter ? ` in ${waitInWords(retryAfter)}` : ' in a minute'}.`, retryAfter)
    }
    if(e instanceof Anthropic.PermissionDeniedError) return new AnthropicAssistantError('key', `${NAME} did not allow this key to do it (${said}).`)
    if(e instanceof Anthropic.APIConnectionError) return new AnthropicAssistantError('network', `No connection to ${NAME}: check the internet connection. (${said})`)
    if(e instanceof Anthropic.APIError) {
        if(e.status === 402 || e.type === 'billing_error') return new AnthropicAssistantError('quota', `The ${NAME} account has no credit left: add credit in its console (${KEY_URL.replace('/settings/keys', '/settings/billing')}).`)
        if(e.status === 529 || e.type === 'overloaded_error') return new AnthropicAssistantError('busy', `"${model || 'The model'}" is overloaded at ${NAME} right now (too much demand): try again later, or choose another model.`)
        if(e.status >= 500) return new AnthropicAssistantError('server', `${NAME} has a problem right now (error ${e.status}): try again later.`)
        return new AnthropicAssistantError('request', `${NAME} refused the request (error ${e.status}): ${said}`)
    }
    return new AnthropicAssistantError('request', said)
}

// The models this key can use, newest first: [{ id, name, pictures }]
export const listAnthropicModels = async (key) => {
    try {
        const client = clientFor(key, { timeout: 20000 })
        const models = []
        for await (const model of client.models.list()) {
            models.push({ id: model.id, name: model.display_name, pictures: !!model.capabilities?.image_input?.supported })
        }
        return models
    } catch (e) {
        throw describe(e)
    }
}

// One streamed answer. `params`: { model, system, messages (Anthropic.MessageParam[]), tools (Anthropic.Tool[]),
// maxTokens }. Each tool streams its input as it is generated (eager_input_streaming); the caller validates the parsed
// input against the tool's schema before running it (step 2). `onEvent`: { type: 'text', text }, { type: 'tool', name }.
// Resolves to { message (Anthropic.Message), ms }; on a refusal the message's stop_reason says so.
export const anthropicChat = async (key, params, onEvent = () => {}, signal = null) => {
    const started = Date.now()
    const tools = (params.tools || []).map(tool => ({ ...tool, eager_input_streaming: true }))
    // a conversation sent to a model without the fallback: its assistant turns without the fallback blocks a previous
    // model's turns may hold
    const fallback = FALLBACK_MODELS.has(params.model)
    const messages = fallback ? params.messages : params.messages.map(message => message.role === 'assistant' && Array.isArray(message.content)
        ? { ...message, content: message.content.filter(block => block.type !== 'fallback') }
        : message)
    const body = {
        model: params.model,
        max_tokens: params.maxTokens || 64000,
        messages,
        // the conversation's start (tools, system, earlier turns) cached: the next step reads it from the cache
        cache_control: { type: 'ephemeral' }
    }
    if(params.system) body.system = params.system
    if(tools.length) body.tools = tools
    try {
        const client = clientFor(key)
        // the refusal fallback where the model takes it (beta, Claude API)
        const stream = fallback
            ? client.beta.messages.stream({ ...body, betas: [FALLBACK_BETA], fallbacks: 'default' }, { signal })
            : client.messages.stream(body, { signal })
        for await (const event of stream) {
            if(event.type === 'content_block_start' && event.content_block.type === 'tool_use') onEvent({ type: 'tool', name: event.content_block.name })
            else if(event.type === 'content_block_delta' && event.delta.type === 'text_delta') onEvent({ type: 'text', text: event.delta.text })
        }
        const message = await stream.finalMessage()
        return { message, ms: Date.now() - started }
    } catch (e) {
        throw describe(e, params.model)
    }
}

// A model's answer as the loop's turn (assistant/conversation.js): its text, tool calls, why it stopped, the tokens
// (cached ones included), and its blocks as they came (sent back unchanged)
export const turnOfAnthropic = (message) => ({
    text: message.content.filter(block => block.type === 'text').map(block => block.text).join('\n').trim(),
    toolCalls: message.content.filter(block => block.type === 'tool_use').map(block => ({ id: block.id, name: block.name, input: block.input ?? {} })),
    stop: message.stop_reason,
    usage: {
        input: (message.usage?.input_tokens || 0) + (message.usage?.cache_read_input_tokens || 0) + (message.usage?.cache_creation_input_tokens || 0),
        output: message.usage?.output_tokens || 0,
        cached: message.usage?.cache_read_input_tokens || 0
    },
    raw: { anthropic: message.content }
})

// The settings' Test: the key and the model (the Models API: also whether it takes pictures), and a tool call
export const testAnthropic = async (key, model) => {
    try {
        const client = clientFor(key, { timeout: 30000 })
        const info = await client.models.retrieve(model)
        const PING = { name: 'ping', description: 'Answers pong. Call it when asked to.', input_schema: { type: 'object', properties: {}, additionalProperties: false } }
        const { message, ms } = await anthropicChat(key, {
            model,
            maxTokens: 2000,
            messages: [{ role: 'user', content: 'Call the ping tool, once, with no arguments.' }],
            tools: [PING]
        })
        if(message.stop_reason === 'refusal') return { ok: false, message: `${model} declined the test request.`, kind: 'refusal' }
        const usesTools = message.content.some(block => block.type === 'tool_use' && block.name === 'ping')
        const readsPictures = !!info.capabilities?.image_input?.supported
        const parts = [`${info.display_name || model} answered in ${(ms / 1000).toFixed(1)} s`]
        parts.push(usesTools ? 'it uses tools' : 'it did not call the tool it was given')
        parts.push(readsPictures ? 'it reads pictures' : 'it does not take pictures')
        return { ok: usesTools, message: `Connected: ${parts.join('; ')}.`, usesTools, readsPictures }
    } catch (e) {
        const error = describe(e, model)
        return { ok: false, message: error.message, kind: error.kind }
    }
}
