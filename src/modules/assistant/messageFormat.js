// The in-app assistant's conversation (roadmap item 9, part 4, step 2) in a form of its own, put into each provider's
// format for each request (the user can change provider between two requests):
//   { role: 'user', text }
//   { role: 'assistant', text, toolCalls: [{ id, name, input, extra? }], raw?: { anthropic: content blocks } }
// (`extra`: a provider's own data on a call, sent back with it: Gemini's thought signature)
//   { role: 'tool', id, name, ok, text, images: [{ data, mediaType }] }   (one per tool call, in order)
// Anthropic's own content blocks are kept as they came (`raw`) and sent back unchanged: its API needs its thinking
// blocks back as they were. A tool's pictures go only when `pictures` (the user's switch); else a note says so.
// No imports: the main process (main-process/assistant.js) and node (tests/unit/assistantLoop.test.js) use it.

export const NO_PICTURE = 'not sent: the assistant in biomovies gets no pictures (its settings). Rely on the measurements (focus, issues) and on describeTimeline.'

// A command's outcome ({ ok, result | error }, as the runner gives it) as the text and pictures the model gets: the
// result as JSON, its pictures (screenshot's and previewMovie's, also in a runScript's results) taken out
const withoutImage = (result, pictures, images) => {
    if(!result || typeof result !== 'object' || !result.image?.data) return result
    const rest = { ...result }
    if(pictures) {
        images.push({ data: result.image.data, mediaType: result.image.mediaType || 'image/png' })
        delete rest.image
    } else rest.image = NO_PICTURE
    return rest
}
export const toolResultOf = (outcome, pictures) => {
    const images = []
    let result = outcome?.result
    result = Array.isArray(result?.results)
        ? { ...result, results: result.results.map(item => item.result ? { ...item, result: withoutImage(item.result, pictures, images) } : item) }
        : withoutImage(result, pictures, images)
    const ok = !!outcome?.ok
    const text = ok
        ? JSON.stringify(result ?? null)
        : `${outcome?.error || 'It failed.'}${result ? `\n${JSON.stringify(result)}` : ''}`
    return { ok, text, images }
}

// The tools (the commands' definitions: { name, description, input_schema }) in each format
export const toolsForOpenAI = (tools) => tools.map(tool => ({
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.input_schema }
}))
export const toolsForAnthropic = (tools) => tools.map(tool => ({ name: tool.name, description: tool.description, input_schema: tool.input_schema }))

// OpenAI chat completions: the system message first; a tool's result as a `tool` message (text only: most servers take
// no pictures there), the pictures of a turn's tool calls in one user message after them
export const toOpenAIMessages = (system, history) => {
    const messages = system ? [{ role: 'system', content: system }] : []
    let pending = []
    const flushImages = () => {
        if(!pending.length) return
        messages.push({ role: 'user', content: [
            { type: 'text', text: 'The pictures returned by the tool calls above, in order.' },
            ...pending.map(image => ({ type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.data}` } }))
        ] })
        pending = []
    }
    for(const entry of history) {
        if(entry.role !== 'tool') flushImages()
        if(entry.role === 'user') messages.push({ role: 'user', content: entry.text })
        else if(entry.role === 'assistant') {
            const message = { role: 'assistant', content: entry.text || '' }
            if(entry.toolCalls?.length) {
                message.tool_calls = entry.toolCalls.map(call => ({ id: call.id, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.input ?? {}) }, ...(call.extra ? { extra_content: call.extra } : {}) }))
                // some servers refuse an empty string beside tool calls
                if(!message.content) message.content = null
            }
            messages.push(message)
        } else if(entry.role === 'tool') {
            messages.push({ role: 'tool', tool_call_id: entry.id, content: entry.text })
            pending.push(...(entry.images || []))
        }
    }
    flushImages()
    return messages
}

// Anthropic Messages: the assistant's turns as their own blocks (`raw`) when there are, else rebuilt; the results of a
// turn's tool calls together in one user message (tool_result blocks, their pictures inside them)
export const toAnthropicMessages = (history) => {
    const messages = []
    let results = []
    const flushResults = () => {
        if(!results.length) return
        messages.push({ role: 'user', content: results })
        results = []
    }
    for(const entry of history) {
        if(entry.role !== 'tool') flushResults()
        if(entry.role === 'user') messages.push({ role: 'user', content: entry.text })
        else if(entry.role === 'assistant') {
            if(entry.raw?.anthropic) messages.push({ role: 'assistant', content: entry.raw.anthropic })
            else {
                const content = []
                if(entry.text) content.push({ type: 'text', text: entry.text })
                for(const call of entry.toolCalls || []) content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.input ?? {} })
                messages.push({ role: 'assistant', content: content.length ? content : [{ type: 'text', text: '…' }] })
            }
        } else if(entry.role === 'tool') {
            const content = [{ type: 'text', text: entry.text }]
            for(const image of entry.images || []) content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } })
            results.push({ type: 'tool_result', tool_use_id: entry.id, content, ...(entry.ok ? {} : { is_error: true }) })
        }
    }
    flushResults()
    return messages
}

// The history without its pictures (for a model that refused them): each turn's pictures dropped, a note in place
export const withoutPictures = (history) => history.map(entry => entry.role === 'tool' && entry.images?.length
    ? { ...entry, images: [], text: `${entry.text}\n(${entry.images.length} picture${entry.images.length === 1 ? '' : 's'} ${NO_PICTURE})` }
    : entry)
