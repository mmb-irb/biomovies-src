// The in-app assistant's loop (assistant/conversation.js) and its formats (assistant/messageFormat.js): every tool call
// answered in order, invalid calls answered with what is wrong, pictures only when allowed, stopping keeps the
// conversation valid, and each provider's format.
import { describe, expect, test } from 'vitest'
import { runConversation } from '@/modules/assistant/conversation'
import { toOpenAIMessages, toAnthropicMessages, toolResultOf, withoutPictures, NO_PICTURE } from '@/modules/assistant/messageFormat'

// a model that plays `turns` in order
const scripted = (turns) => {
    let i = 0
    return async () => {
        const turn = turns[i++]
        if(!turn) throw new Error('no more turns')
        if(turn instanceof Error) throw turn
        return { usage: { input: 100, output: 10 }, ...turn }
    }
}
const IMAGE = { data: 'iVBORw0KGgo=', mediaType: 'image/png' }

describe('the loop', () => {
    test('tool calls run in order, their results go back, it ends with text', async () => {
        const history = []
        const ran = []
        const result = await runConversation({
            history,
            text: 'A movie of 1HSG',
            toolNames: ['describeStructure', 'runScript'],
            chat: scripted([
                { text: 'Looking first.', toolCalls: [{ id: 'a', name: 'describeStructure', input: {} }] },
                { text: '', toolCalls: [{ id: 'b', name: 'runScript', input: { commands: [] } }, { id: 'c', name: 'describeStructure', input: {} }] },
                { text: 'Done: two clips.', toolCalls: [] }
            ]),
            call: async (name) => { ran.push(name); return { ok: true, result: { name } } }
        })
        expect(result).toMatchObject({ status: 'done', text: 'Done: two clips.', usage: { calls: 3, input: 300, output: 30 } })
        expect(ran).toEqual(['describeStructure', 'runScript', 'describeStructure'])
        expect(history.map(e => e.role)).toEqual(['user', 'assistant', 'tool', 'assistant', 'tool', 'tool', 'assistant'])
        expect(history[4]).toMatchObject({ role: 'tool', id: 'b', name: 'runScript', ok: true })
    })

    test('an unknown tool, invalid JSON, an invalid input and a failing command are answered, not run', async () => {
        const history = []
        const ran = []
        await runConversation({
            history,
            text: 'x',
            toolNames: ['orbit'],
            chat: scripted([
                { toolCalls: [
                    { id: '1', name: 'beginRequest', input: {} },
                    { id: '2', name: 'orbit', input: null, error: 'its arguments are not valid JSON' },
                    { id: '3', name: 'orbit', input: { degrees: 'many' } },
                    { id: '4', name: 'orbit', input: { clip: 1, degrees: 90 } }
                ] },
                { text: 'ok', toolCalls: [] }
            ]),
            validate: (name, input) => typeof input.degrees !== 'number' ? 'orbit: degrees must be a number' : null,
            call: async (name, input) => { ran.push(input); return { ok: false, error: 'clip 1 does not exist' } }
        })
        const results = history.filter(e => e.role === 'tool')
        expect(results.map(r => r.id)).toEqual(['1', '2', '3', '4'])
        expect(results[0].text).toMatch(/no tool "beginRequest"/)
        expect(results[1].text).toMatch(/valid JSON/)
        expect(results[2].text).toMatch(/degrees must be a number/)
        expect(results[3]).toMatchObject({ ok: false, text: 'clip 1 does not exist' })
        expect(ran).toEqual([{ clip: 1, degrees: 90 }])
    })

    test('stopped between two calls: the rest answered as stopped, nothing more asked', async () => {
        const history = []
        let stopped = false
        const result = await runConversation({
            history,
            text: 'x',
            toolNames: ['a', 'b'],
            chat: scripted([{ toolCalls: [{ id: '1', name: 'a', input: {} }, { id: '2', name: 'b', input: {} }] }, { text: 'never', toolCalls: [] }]),
            call: async () => { stopped = true; return { ok: true, result: {} } },
            isStopped: () => stopped
        })
        expect(result.status).toBe('stopped')
        expect(history.filter(e => e.role === 'tool').map(r => r.text)).toEqual(['{}', 'Stopped by the user before it ran.'])
        expect(history[history.length - 1].role).toBe('tool')
    })

    test('an answer cut off runs none of its calls; a model error ends it in words; the step limit', async () => {
        const history = []
        const ran = []
        await runConversation({
            history, text: 'x', toolNames: ['a'],
            chat: scripted([{ stop: 'max_tokens', toolCalls: [{ id: '1', name: 'a', input: {} }] }, { text: 'ok', toolCalls: [] }]),
            call: async (name) => { ran.push(name); return { ok: true } }
        })
        expect(ran).toEqual([])
        expect(history.find(e => e.role === 'tool').text).toMatch(/cut off/)
        const error = await runConversation({ history: [], text: 'x', toolNames: [], chat: scripted([Object.assign(new Error('Too many requests'), { kind: 'rate' })]), call: async () => ({}) })
        expect(error).toMatchObject({ status: 'error', error: 'Too many requests', kind: 'rate' })
        const limit = await runConversation({ history: [], text: 'x', toolNames: ['a'], maxSteps: 2, chat: async () => ({ toolCalls: [{ id: 'z', name: 'a', input: {} }] }), call: async () => ({ ok: true }) })
        expect(limit.status).toBe('limit')
    })
})

describe('formats', () => {
    test('a result\'s pictures go only with the switch on, also inside a script', () => {
        const outcome = { ok: true, result: { results: [{ ok: true, name: 'screenshot', result: { time: 2, image: IMAGE } }] } }
        const withPictures = toolResultOf(outcome, true)
        expect(withPictures.images).toEqual([IMAGE])
        expect(withPictures.text).not.toMatch(/iVBOR/)
        const without = toolResultOf(outcome, false)
        expect(without.images).toEqual([])
        expect(without.text).toContain(NO_PICTURE)
        expect(toolResultOf({ ok: false, error: 'no atoms' }, true)).toMatchObject({ ok: false, text: 'no atoms' })
    })

    const history = [
        { role: 'user', text: 'Make it' },
        { role: 'assistant', text: 'Looking.', toolCalls: [{ id: 't1', name: 'screenshot', input: { time: 1 } }, { id: 't2', name: 'orbit', input: { clip: 9 } }] },
        { role: 'tool', id: 't1', name: 'screenshot', ok: true, text: '{"time":1}', images: [IMAGE] },
        { role: 'tool', id: 't2', name: 'orbit', ok: false, text: 'no clip 9', images: [] },
        { role: 'assistant', text: 'Done.', toolCalls: [] }
    ]

    test('OpenAI: tool messages, then one user message with the turn\'s pictures', () => {
        const messages = toOpenAIMessages('SYSTEM', history)
        expect(messages.map(m => m.role)).toEqual(['system', 'user', 'assistant', 'tool', 'tool', 'user', 'assistant'])
        expect(messages[2].tool_calls[0]).toEqual({ id: 't1', type: 'function', function: { name: 'screenshot', arguments: '{"time":1}' } })
        expect(messages[3]).toEqual({ role: 'tool', tool_call_id: 't1', content: '{"time":1}' })
        expect(messages[5].content[1]).toEqual({ type: 'image_url', image_url: { url: `data:image/png;base64,${IMAGE.data}` } })
    })

    test('Gemini\'s thought signature kept on the call and sent back with it', async () => {
        const { createChatStream } = await import('@/modules/assistant/chatStream')
        const stream = createChatStream()
        stream.push(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'g1', type: 'function', function: { name: 'describeEntry', arguments: '{"code":"1HSG"}' }, extra_content: { google: { thought_signature: 'SIG==' } } }] } }] })}\n\n`)
        const [call] = stream.result().toolCalls
        expect(call.extra).toEqual({ google: { thought_signature: 'SIG==' } })
        const history = []
        await runConversation({ history, text: 'x', toolNames: ['describeEntry'], chat: scripted([{ toolCalls: [call] }, { text: 'ok', toolCalls: [] }]), call: async () => ({ ok: true, result: {} }) })
        const sent = toOpenAIMessages('S', history)
        expect(sent[2].tool_calls[0].extra_content).toEqual({ google: { thought_signature: 'SIG==' } })
    })

    test('Anthropic: the results of a turn in one user message, pictures inside, errors marked; raw blocks kept', () => {
        const messages = toAnthropicMessages(history)
        expect(messages.map(m => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
        expect(messages[1].content.map(b => b.type)).toEqual(['text', 'tool_use', 'tool_use'])
        expect(messages[2].content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 't1' })
        expect(messages[2].content[0].content[1]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: IMAGE.data } })
        expect(messages[2].content[1]).toMatchObject({ tool_use_id: 't2', is_error: true })
        const raw = [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: 'Done.' }]
        expect(toAnthropicMessages([{ role: 'user', text: 'a' }, { role: 'assistant', text: 'Done.', toolCalls: [], raw: { anthropic: raw } }])[1].content).toBe(raw)
    })

    test('the pictures taken out for a model that refuses them', () => {
        const stripped = withoutPictures(history)
        expect(stripped[2].images).toEqual([])
        expect(stripped[2].text).toMatch(/1 picture not sent/)
        expect(history[2].images.length).toBe(1)
    })
})
