// The in-app assistant's loop for one request (roadmap item 9, part 4, step 2): the model is asked, its tool calls run
// one after the other (each answered, in order: a call the model made always gets its result, also when stopped), and it
// is asked again with the results, until it answers without calling a tool, the user stops it, or MAX_STEPS. Pure: what
// it needs comes as functions (`chat`, `call`, `validate`), so node checks it (tests/unit/assistantLoop.test.js); the
// editor wires them (assistantLoop.js).
import { toolResultOf } from './messageFormat'

export const MAX_STEPS = 40

// `history`: the conversation (messageFormat.js), added to here; `text`: the user's request; `toolNames`: the tools the
// model has; `chat(history)` resolves to the model's turn { text, toolCalls: [{ id, name, input, error? }], stop,
// usage: { input, output }, raw? } or throws { kind, message }; `call(name, input)` runs a command, resolving to its
// outcome ({ ok, result | error }); `validate(name, input)` says what is wrong with an input, or null; `pictures`: the
// tools' pictures go to the model; `onEvent` hears { type: 'step' | 'text' | 'tool' | 'result', ... }; `isStopped()`.
// Resolves to { status: 'done' | 'stopped' | 'limit' | 'refused' | 'error', text, error, usage: { input, output, calls } }.
export const runConversation = async ({ history, text, toolNames, chat, call, validate = () => null, pictures = false, onEvent = () => {}, isStopped = () => false, maxSteps = MAX_STEPS }) => {
    history.push({ role: 'user', text })
    const usage = { input: 0, output: 0, calls: 0 }
    let lastText = ''
    for(let step = 1; step <= maxSteps; step++) {
        if(isStopped()) return { status: 'stopped', text: lastText, usage }
        onEvent({ type: 'step', step })
        let turn
        try {
            turn = await chat(history)
        } catch (e) {
            if(e?.kind === 'stopped' || isStopped()) return { status: 'stopped', text: lastText, usage }
            return { status: 'error', text: lastText, error: e?.message || String(e), kind: e?.kind || 'request', usage }
        }
        usage.calls++
        usage.input += turn.usage?.input || 0
        usage.output += turn.usage?.output || 0
        const toolCalls = turn.toolCalls || []
        history.push({ role: 'assistant', text: turn.text || '', toolCalls: toolCalls.map(({ id, name, input, extra }) => ({ id, name, input: input ?? {}, ...(extra ? { extra } : {}) })), ...(turn.raw ? { raw: turn.raw } : {}) })
        if(turn.text) {
            lastText = turn.text
            onEvent({ type: 'text', text: turn.text })
        }
        if(turn.stop === 'refusal') return { status: 'refused', text: lastText, usage }
        if(!toolCalls.length) return { status: 'done', text: lastText, usage }

        // an answer cut off at its length limit: its tool calls may be truncated, so none runs
        const cutOff = turn.stop === 'max_tokens' || turn.stop === 'length'
        for(const toolCall of toolCalls) {
            let outcome
            if(isStopped()) outcome = { ok: false, error: 'Stopped by the user before it ran.' }
            else if(cutOff) outcome = { ok: false, error: 'Not run: your answer was cut off at its length limit, so this call may be incomplete. Send fewer commands at a time (several runScript calls).' }
            else if(!toolNames.includes(toolCall.name)) outcome = { ok: false, error: `There is no tool "${toolCall.name}" here. The tools: ${toolNames.join(', ')}.` }
            else if(toolCall.error) outcome = { ok: false, error: `${toolCall.name}: ${toolCall.error}. Send the call again with valid JSON arguments.` }
            else {
                const invalid = validate(toolCall.name, toolCall.input ?? {})
                if(invalid) outcome = { ok: false, error: invalid }
                else {
                    onEvent({ type: 'tool', name: toolCall.name, input: toolCall.input ?? {} })
                    try {
                        outcome = await call(toolCall.name, toolCall.input ?? {})
                    } catch (e) {
                        outcome = { ok: false, error: `${toolCall.name} failed: ${e?.message || e}` }
                    }
                }
            }
            const result = toolResultOf(outcome, pictures)
            history.push({ role: 'tool', id: toolCall.id, name: toolCall.name, ok: result.ok, text: result.text, images: result.images })
            onEvent({ type: 'result', name: toolCall.name, ok: result.ok, outcome })
        }
        if(isStopped()) return { status: 'stopped', text: lastText, usage }
    }
    return { status: 'limit', text: lastText, usage }
}
