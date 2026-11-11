// The in-app assistant's reading of a model's answer (assistant/chatStream.js) and the providers' presets
// (assistant/providers.js): streamed text and tool calls put together however the server cuts them, errors in words.
import { describe, expect, test } from 'vitest'
import { createChatStream, readCompletion, describeError, waitInWords } from '@/modules/assistant/chatStream'
import { PROVIDERS, CARDS, providerById, cardOf, suggestedModel, cleanBaseURL, chatModels, sortModels } from '@/modules/assistant/providers'

const sse = (...chunks) => chunks.map(chunk => `data: ${typeof chunk === 'string' ? chunk : JSON.stringify(chunk)}\n\n`).join('')

describe('streamed answers', () => {
    test('text cut anywhere, usage and [DONE]', () => {
        const events = []
        const stream = createChatStream(event => events.push(event))
        const text = sse(
            { choices: [{ index: 0, delta: { role: 'assistant', content: 'Hello, ' } }] },
            { choices: [{ index: 0, delta: { content: 'world.' }, finish_reason: 'stop' }] },
            { choices: [], usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } },
            '[DONE]'
        )
        // in pieces of 7 characters, as a network may deliver it
        for(let i = 0; i < text.length; i += 7) stream.push(text.slice(i, i + 7))
        const result = stream.result()
        expect(result.content).toBe('Hello, world.')
        expect(result.finishReason).toBe('stop')
        expect(result.usage.total_tokens).toBe(15)
        expect(result.done).toBe(true)
        expect(events.filter(e => e.type === 'text').map(e => e.text).join('')).toBe('Hello, world.')
    })

    test('a tool call in fragments (OpenAI style: by index)', () => {
        const events = []
        const stream = createChatStream(event => events.push(event))
        stream.push(sse(
            { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'addClip', arguments: '' } }] } }] },
            { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"durat' } }] } }] },
            { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ion": 4}' } }] } }] },
            { choices: [{ delta: { tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'describeTimeline', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] },
            '[DONE]'
        ))
        const result = stream.result()
        expect(result.toolCalls).toEqual([
            { id: 'call_a', name: 'addClip', input: { duration: 4 } },
            { id: 'call_b', name: 'describeTimeline', input: {} }
        ])
        expect(result.finishReason).toBe('tool_calls')
        expect(events.filter(e => e.type === 'tool').map(e => e.name)).toEqual(['addClip', 'describeTimeline'])
    })

    test('whole tool calls without an index (some servers), and arguments that are not JSON', () => {
        const stream = createChatStream()
        stream.push(sse(
            { choices: [{ delta: { tool_calls: [{ id: 'x1', function: { name: 'orbit', arguments: '{"clip":1,"degrees":90}' } }] } }] },
            { choices: [{ delta: { tool_calls: [{ id: 'x2', function: { name: 'zoom', arguments: '{"clip": 1, factor' } }] } }] }
        ))
        const [orbit, zoom] = stream.result().toolCalls
        expect(orbit).toEqual({ id: 'x1', name: 'orbit', input: { clip: 1, degrees: 90 } })
        expect(zoom.input).toBe(null)
        expect(zoom.error).toMatch(/not valid JSON/)
    })

    test('a whole (not streamed) answer', () => {
        const result = readCompletion({ choices: [{ message: { role: 'assistant', content: 'OK', tool_calls: [{ id: 'p', type: 'function', function: { name: 'ping', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] })
        expect(result.content).toBe('OK')
        expect(result.toolCalls).toEqual([{ id: 'p', name: 'ping', input: {} }])
    })

    test('an error inside the stream throws with its message', () => {
        const stream = createChatStream()
        expect(() => stream.push(sse({ error: { message: 'Provider returned error' } }))).toThrow(/Provider returned error/)
    })
})

describe('errors in words', () => {
    const google = { providerName: 'Google AI Studio', keyURL: 'https://aistudio.google.com/apikey', model: 'gemini-2.5-flash', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai' }

    test('a wrong key', () => {
        const e = describeError({ status: 400, body: JSON.stringify([{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }]) }, google)
        expect(e.kind).toBe('key')
        expect(e.message).toMatch(/did not accept the key.*aistudio\.google\.com/)
        expect(describeError({ status: 401, body: '{"error":{"message":"Unauthorized"}}' }, google).kind).toBe('key')
        expect(describeError({ status: 400, body: JSON.stringify([{ error: { message: 'Please pass a valid API key.' } }]) }, google).kind).toBe('key')
    })

    test('the free quota used up, with Google\'s retry delay', () => {
        const body = JSON.stringify([{ error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details.', status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '34s' }] } }])
        const e = describeError({ status: 429, body }, google)
        expect(e.kind).toBe('quota')
        expect(e.retryAfter).toBe(34)
        expect(e.message).toMatch(/quota.*used up.*34 s/)
    })

    test('too many requests, with Retry-After', () => {
        const e = describeError({ status: 429, headers: { 'retry-after': '12' }, body: '{"error":{"message":"Rate limit reached"}}' }, { providerName: 'Groq' })
        expect(e).toMatchObject({ kind: 'rate', retryAfter: 12 })
        expect(e.message).toMatch(/Too many requests to Groq.*12 s/)
    })

    test('a model closed to new keys, with the one to use instead', () => {
        const said = 'This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.8-flash for the latest features and improvements.'
        const e = describeError({ status: 404, body: JSON.stringify([{ error: { message: said } }]) }, google)
        expect(e).toMatchObject({ kind: 'model', instead: 'gemini-3.8-flash' })
        expect(e.message).toMatch(/use gemini-3\.8-flash/)
    })

    test('a model not offered in the region is not a wrong key (OpenRouter: 403)', () => {
        const e = describeError({ status: 403, body: '{"error":{"message":"This model is not available in your region."}}' }, { providerName: 'OpenRouter', model: 'x/y:free' })
        expect(e.kind).toBe('region')
        expect(e.message).toMatch(/in your region/)
    })

    test('a long quota wait in hours, and a model with no free quota', () => {
        expect(describeError({ status: 429, body: JSON.stringify([{ error: { message: 'You exceeded your current quota', status: 'RESOURCE_EXHAUSTED', details: [{ retryDelay: '77870s' }] } }]) }, google).message).toMatch(/about 22 h/)
        expect(describeError({ status: 429, body: JSON.stringify([{ error: { message: 'You exceeded your current quota. Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: gemini-3.8-pro' } }]) }, { ...google, model: 'gemini-3.8-pro' }).message).toMatch(/no free quota/)
        expect([waitInWords(7), waitInWords(300), waitInWords(77870)]).toEqual(['7 s', '5 min', 'about 22 h'])
    })

    test('a prepaid balance used up (OpenRouter 402)', () => {
        const e = describeError({ status: 402, body: '{"error":{"message":"Insufficient credits. Add more using https://openrouter.ai/settings/credits","code":402}}' }, { providerName: 'OpenRouter', creditsURL: 'https://openrouter.ai/settings/credits' })
        expect(e.kind).toBe('credit')
        expect(e.message).toBe('No credit left at OpenRouter: add credit on its credits page (https://openrouter.ai/settings/credits), or use a free model.')
        expect(describeError({ status: 402, body: '{"error":{"message":"Insufficient Balance"}}' }, { providerName: 'DeepSeek' }).kind).toBe('credit')
    })

    test('a key whose plan allows fewer tokens a minute than a step sends (Groq 413)', () => {
        const e = describeError({ status: 413, body: '{"error":{"message":"Request too large for model `openai/gpt-oss-120b` in organization `org_x` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Requested 15476, please reduce your message size and try again."}}' }, { providerName: 'Groq' })
        expect(e.kind).toBe('size')
        expect(e.message).toMatch(/plan of this key at Groq is too small.*8,000 tokens a minute.*15,476/)
    })

    test('an overloaded model, and one that cannot use tools', () => {
        const busy = describeError({ status: 503, body: JSON.stringify([{ error: { code: 503, message: 'The model is overloaded due to high demand. Please try again later.', status: 'UNAVAILABLE' } }]) }, { ...google, model: 'gemini-3.8-flash' })
        expect(busy.kind).toBe('busy')
        expect(busy.message).toMatch(/"gemini-3\.8-flash" is overloaded.*older or smaller model/)
        const noTools = describeError({ status: 400, body: '{"error":{"message":"`tool calling` is not supported with this model","type":"invalid_request_error"}}' }, { providerName: 'Groq', model: 'allam-2-7b' })
        expect(noTools.kind).toBe('tools')
        expect(noTools.message).toMatch(/"allam-2-7b" cannot use tools/)
    })

    test('an unknown model, no connection, a server down', () => {
        expect(describeError({ status: 404, body: '{"error":{"message":"models/gemini-9 is not found"}}' }, google).kind).toBe('model')
        expect(describeError({ network: 'net::ERR_INTERNET_DISCONNECTED' }, google).message).toMatch(/No connection to Google AI Studio/)
        expect(describeError({ network: 'net::ERR_CONNECTION_REFUSED' }, { local: true, baseURL: 'http://localhost:1234/v1' }).message).toMatch(/LM Studio or Ollama running/)
        expect(describeError({ status: 503, body: 'Service Unavailable' }, google)).toMatchObject({ kind: 'server' })
    })
})

describe('providers', () => {
    test('every preset has what the settings need, and a card', () => {
        for(const p of PROVIDERS) {
            expect(p.id && p.name && p.note && p.api).toBeTruthy()
            if(p.needsKey) expect(p.keyURL).toMatch(/^https:\/\//)
            if(p.api === 'openai' && !p.editableURL) expect(cleanBaseURL(p.baseURL)).toBe(p.baseURL)
            expect(cardOf(p.id).providers).toContain(p.id)
        }
        expect(CARDS.map(c => c.name)).toEqual(['Google AI Studio', 'Anthropic', 'OpenRouter', 'On this computer', 'DeepSeek, Groq', 'Other'])
        expect(providerById('nothing').id).toBe('google')
    })

    test('only models that chat with tools (Google, Groq, OpenRouter lists)', () => {
        const google = providerById('google')
        const googleList = ['models/gemini-2.5-flash', 'models/gemini-2.5-flash-image', 'models/gemini-2.5-flash-lite', 'models/gemini-2.5-flash-native-audio-latest',
            'models/gemini-2.5-flash-preview-tts', 'models/gemini-3.8-flash', 'models/gemini-3.8-pro', 'models/aqa', 'models/gemma-3-27b-it', 'models/text-embedding-004',
            'models/imagen-4.0-generate-001', 'models/veo-3.0-generate-001', 'models/gemini-live-2.5-flash-preview'].map(id => ({ id }))
        const ids = sortModels(google, chatModels(google, googleList))
        expect(ids).toEqual(['gemini-3.8-flash', 'gemini-3.8-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'])
        expect(suggestedModel(google, ids)).toBe('gemini-3.8-flash')
        const groq = providerById('groq')
        expect(chatModels(groq, ['canopylabs/orpheus-v1-english', 'whisper-large-v3', 'meta-llama/llama-guard-4-12b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-120b'].map(id => ({ id }))))
            .toEqual(['llama-3.3-70b-versatile', 'openai/gpt-oss-120b'])
        const openrouter = providerById('openrouter')
        expect(chatModels(openrouter, [{ id: 'a/b:free', supported_parameters: ['tools', 'temperature'] }, { id: 'c/d:free', supported_parameters: ['temperature'] }])).toEqual(['a/b:free'])
    })

    test('the model offered from a list', () => {
        expect(suggestedModel(providerById('anthropic'), ['claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5'])).toBe('claude-opus-5-5')
        expect(suggestedModel(providerById('local'), ['qwen3:14b'])).toBe('qwen3:14b')
        expect(suggestedModel(providerById('google'), [])).toBe('')
    })

    test('addresses', () => {
        expect(cleanBaseURL(' http://localhost:11434/v1/ ')).toBe('http://localhost:11434/v1')
        expect(cleanBaseURL('localhost:1234')).toBe('')
    })
})
