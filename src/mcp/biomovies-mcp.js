// biomovies' MCP helper (roadmap item 9): Claude Code runs it as a stdio MCP server, with biomovies' own binary as node
// (ELECTRON_RUN_AS_NODE; the configuration comes from Assistant > Claude Code Connection..., main-process/claudeCode.js).
// It lists the editor's commands as tools (commands/definitions.js, with the assistant's own: beginRequest, runScript,
// and getGuide, answered here) and passes each call to the running biomovies through the socket given as --socket. The
// tools are listed even when biomovies is closed: a call then says so. With them, two prompts, Claude Code's commands
// /biomovies:movie and /biomovies:paper (commands/guide.js PROMPTS), answered here. Built into one file by
// scripts/build-mcp.mjs.
import net from 'net'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ListToolsRequestSchema, CallToolRequestSchema, ListPromptsRequestSchema, GetPromptRequestSchema, McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js'
import { COMMANDS, ASSISTANT_TOOLS } from '../modules/commands/definitions.js'
import { INSTRUCTIONS, GUIDE, PROMPTS } from '../modules/commands/guide.js'

// set by scripts/build-mcp.mjs
// eslint-disable-next-line no-undef
const VERSION = typeof __BIOMOVIES_VERSION__ === 'string' ? __BIOMOVIES_VERSION__ : '0.0.0'

const argument = (name) => {
    const i = process.argv.indexOf(name)
    return i > 0 ? process.argv[i + 1] : null
}
const socketPath = argument('--socket')

const NOT_OPEN = 'biomovies is not open, or its Claude Code connection is off. Ask the user to open biomovies and turn the connection on (Assistant > Claude Code Connection...), then try again.'
const CLOSED = 'biomovies closed the connection before answering (it was closed, or the connection was turned off): what the call did may be done or not; describeTimeline tells.'

const TOOLS = [
    {
        name: 'getGuide',
        description: 'How to make a movie in biomovies: what a movie is made of, how to work, what makes a good molecular movie, the rules of the commands, and a complete example. Call it before building or changing a movie for the first time.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {} },
        annotations: { readOnlyHint: true }
    },
    ...[...ASSISTANT_TOOLS, ...COMMANDS].map(tool => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.input_schema,
        ...(tool.name.startsWith('describe') ? { annotations: { readOnlyHint: true } } : {})
    }))
]

// the connection to biomovies: made when the helper starts, tried again every few seconds while biomovies is closed or
// its connection off (so that biomovies' connection window counts this session), and at once by a call
let connection = null
let connecting = null
// the MCP client running this helper ('claude-code', 'opencode'...), told to biomovies on each connection: its window
// counts the sessions by assistant, and whether pictures are sent depends on it
let clientName = null
const hello = (socket) => {
    if(socket && !socket.destroyed && clientName) socket.write(`${JSON.stringify({ type: 'hello', client: clientName })}\n`)
}
let retrying = null
const waiting = new Map()
let nextId = 1
const RETRY = 5000

const connect = () => new Promise((resolve) => {
    if(!socketPath) return resolve(null)
    const socket = net.createConnection(socketPath)
    let settled = false
    let buffer = ''
    socket.setEncoding('utf8')
    socket.once('connect', () => {
        settled = true
        hello(socket)
        resolve(socket)
    })
    socket.on('error', () => {
        if(!settled) {
            settled = true
            resolve(null)
        }
    })
    socket.on('data', (chunk) => {
        buffer += chunk
        let end
        while((end = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, end)
            buffer = buffer.slice(end + 1)
            let message
            try {
                message = JSON.parse(line)
            } catch (e) {
                continue
            }
            const answer = waiting.get(message.id)
            if(answer) {
                waiting.delete(message.id)
                answer(message.outcome, message.pictures !== false)
            }
        }
    })
    socket.on('close', () => {
        if(connection === socket) connection = null
        for(const [id, answer] of waiting) {
            waiting.delete(id)
            answer({ ok: false, error: CLOSED }, true)
        }
        retryLater()
    })
})

const getConnection = async () => {
    if(connection && !connection.destroyed) return connection
    if(!connecting) {
        connecting = connect().then(socket => {
            connection = socket
            connecting = null
            return socket
        })
    }
    return connecting
}

const keepConnected = async () => {
    retrying = null
    if(!await getConnection()) retryLater()
}
const retryLater = () => {
    if(!retrying) retrying = setTimeout(keepConnected, RETRY)
}

// `signal`: aborted when the assistant cancels the call (the user stopped it): biomovies is told, and stops it.
// Resolves to { outcome, pictures } (whether this assistant gets the pictures: biomovies says)
const callBiomovies = async (name, input, signal) => {
    const socket = await getConnection()
    if(!socket) return { outcome: { ok: false, error: NOT_OPEN }, pictures: true }
    const id = nextId++
    return new Promise((resolve) => {
        waiting.set(id, (outcome, pictures) => resolve({ outcome, pictures }))
        socket.write(`${JSON.stringify({ type: 'call', id, name, input })}\n`)
        signal?.addEventListener('abort', () => {
            if(!socket.destroyed) socket.write(`${JSON.stringify({ type: 'cancel', id })}\n`)
        }, { once: true })
    })
}

// An answer as MCP content: the result as JSON text, its pictures (screenshot's and previewMovie's, also in a
// runScript's results) as images the assistant looks at; without `pictures` (an assistant whose model reads text only:
// opencode, unless the user turned them on in biomovies' window), a note in their place (`image`), the measurements kept
const NO_PICTURE = 'not sent: this assistant gets text only (biomovies, Assistant > Connection). Rely on the measurements (focus, issues) and on describeTimeline.'
const toContent = ({ outcome, pictures }) => {
    const images = []
    const withoutImage = (result) => {
        if(!result || typeof result !== 'object' || !result.image?.data) return result
        if(pictures) images.push(result.image)
        const rest = { ...result }
        if(pictures) delete rest.image
        else rest.image = NO_PICTURE
        return rest
    }
    let result = outcome?.result
    result = Array.isArray(result?.results)
        ? { ...result, results: result.results.map(item => item.result ? { ...item, result: withoutImage(item.result) } : item) }
        : withoutImage(result)
    const ok = !!outcome?.ok
    const text = ok
        ? JSON.stringify(result ?? null)
        : `${outcome?.error || 'It failed.'}${result ? `\n${JSON.stringify(result)}` : ''}`
    return {
        content: [
            { type: 'text', text },
            ...images.map(image => ({ type: 'image', data: image.data, mimeType: image.mediaType || 'image/png' }))
        ],
        ...(ok ? {} : { isError: true })
    }
}

const main = async () => {
    const server = new Server({ name: 'biomovies', version: VERSION }, { capabilities: { tools: {}, prompts: {} }, instructions: INSTRUCTIONS })
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }))
    server.setRequestHandler(ListPromptsRequestSchema, async () => ({
        prompts: PROMPTS.map(({ name, description, arguments: args }) => ({ name, description, arguments: args }))
    }))
    server.setRequestHandler(GetPromptRequestSchema, async (request) => {
        const prompt = PROMPTS.find(item => item.name === request.params.name)
        if(!prompt) throw new McpError(ErrorCode.InvalidParams, `There is no prompt "${request.params.name}".`)
        // an argument not given, or given empty, is left out
        const args = Object.fromEntries(Object.entries(request.params.arguments || {}).map(([key, value]) => [key, String(value ?? '').trim()]).filter(([, value]) => value))
        return { description: prompt.description, messages: [{ role: 'user', content: { type: 'text', text: prompt.text(args) } }] }
    })
    server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
        const { name, arguments: input } = request.params
        if(name === 'getGuide') return { content: [{ type: 'text', text: GUIDE }] }
        if(!TOOLS.some(tool => tool.name === name)) return { content: [{ type: 'text', text: `There is no tool "${name}".` }], isError: true }
        return toContent(await callBiomovies(name, input ?? {}, extra?.signal))
    })
    // the client is known once it has introduced itself: biomovies is told (now, and on every new connection)
    server.oninitialized = () => {
        clientName = server.getClientVersion()?.name || null
        hello(connection)
    }
    await server.connect(new StdioServerTransport())
    // Claude Code closed the session: the open connection to biomovies would keep the helper running
    process.stdin.once('end', () => process.exit(0))
    process.stdin.once('close', () => process.exit(0))
    keepConnected()
}

main().catch((e) => {
    process.stderr.write(`biomovies MCP helper: ${e.stack || e.message}\n`)
    process.exit(1)
})
