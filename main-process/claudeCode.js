// The assistant connection (roadmap item 9): Claude Code, signed in with the user's own Claude plan, opencode, with the
// model the user chooses (main-process/opencode.js), or VS Code's Copilot (main-process/vscode.js), makes movies in the editor through biomovies' MCP helper
// (src/mcp/biomovies-mcp.js, built into dist_electron/bundled/mcp and shipped in the app's resources), which they run with
// this app's own binary as node (ELECTRON_RUN_AS_NODE). The helper reaches the app through a private socket in the user's
// folder (a named pipe on Windows), open only while the user has the connection on (Assistant > Connection...;
// remembered in userData/claude-code.json, with whether each assistant gets pictures). Each helper says which assistant
// runs it ('hello'). Each call goes to the renderer (src/modules/commands/claudeCode.js), which runs it and answers here.
// The connection's window is the renderer's (src/components/common/ModalClaudeCode.vue): it asks here for the state,
// which is sent to it when it changes.
const { app, dialog, clipboard, ipcMain } = require('electron')
const { execFile } = require('child_process')
const net = require('net')
const fs = require('fs')
const os = require('os')
const path = require('path')
const shared = require('./shared-vars')
const { lockMenu, unlockMenu } = require('./menuLock')
const opencode = require('./opencode')
const vscode = require('./vscode')
const claudeDesktop = require('./claudeDesktop')
const windowsConnection = require('./windowsConnection')

const isWindows = process.platform === 'win32'

// the name Claude Code knows the tools by (mcp__biomovies__...). The app run from the sources has the same one and the
// same socket: one set of tools in Claude Code, answered by whichever biomovies has the connection on (one at a time)
const SERVER_NAME = 'biomovies'
const socketPath = () => isWindows
    ? `\\\\.\\pipe\\${SERVER_NAME}-claude-code`
    : path.join(app.getPath('userData'), `${SERVER_NAME}-claude-code.sock`)
const stateFile = () => path.join(app.getPath('userData'), 'claude-code.json')
const helperPath = () => app.isPackaged
    ? path.join(process.resourcesPath, 'mcp', 'biomovies-mcp.cjs')
    : path.join(app.getAppPath(), 'dist_electron', 'bundled', 'mcp', 'biomovies-mcp.cjs')

let server = null
// why the connection could not be turned on, if it could not
let startError = null
// each helper connected -> the assistant running it ('Claude Code', 'opencode', 'Copilot', another's name; null until it
// says)
const sockets = new Map()
// a call passed to the renderer -> the helper's socket and its own id for it
const pending = new Map()
let nextCall = 1

const readState = () => {
    try {
        return JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
    } catch (e) {
        return {}
    }
}
// `changes` over what is saved ({ on, pictures: { opencode } })
const writeState = (changes) => {
    try {
        fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), ...changes }))
    } catch (e) {
        console.error(`Claude Code connection: its state could not be saved: ${e.message}`)
    }
}

const send = (socket, message) => {
    if(!socket.destroyed) socket.write(`${JSON.stringify(message)}\n`)
}

// the assistant running a helper, from the name its MCP client gives (the helper's 'hello'; not documented: Claude
// Code's is "claude-code", also in Claude Desktop's Code tab; Claude Desktop's chats and Cowork give another with "claude")
const assistantOf = (client) => {
    if(!client) return null
    if(/claude[-\s]?code/i.test(client)) return 'Claude Code'
    if(/claude/i.test(client)) return 'Claude Desktop'
    if(/opencode/i.test(client)) return 'opencode'
    // VS Code's MCP client is named after it ("Visual Studio Code"): its chat, Copilot
    if(/visual studio code|vscode/i.test(client)) return 'Copilot'
    return String(client)
}
// whether an assistant gets the pictures of screenshot and previewMovie: opencode's models often read text only, so
// not unless the user turns them on (the window); the others do
const picturesFor = (assistant) => assistant === 'opencode' ? readState().pictures?.opencode === true : true

// a call of the helper: { type: 'call', id, name, input }, answered { id, outcome: { ok, result | error }, pictures };
// { type: 'cancel', id }: the user stopped the assistant during that call (the renderer stops it and frees the editor);
// { type: 'hello', client }: the MCP client running the helper
const onMessage = async (socket, message) => {
    if(message?.type === 'hello') {
        sockets.set(socket, assistantOf(message.client))
        sendStatus()
        return
    }
    if(message?.type === 'cancel') {
        for(const [call, item] of pending) {
            if(item.socket === socket && item.id === message.id) mainWindow()?.webContents.send('claude-code-cancel', call)
        }
        return
    }
    if(message?.type !== 'call' || message.id === undefined) return
    // the export drives the timeline frame by frame (background.js 'export-busy'): nothing else may change it meanwhile
    if(shared.exporting) {
        send(socket, { id: message.id, outcome: { ok: false, error: 'biomovies is making a video: wait until it finishes, then try again.' } })
        return
    }
    const win = shared.ensureMainWindow ? await shared.ensureMainWindow() : shared.mainWindow
    if(!win || win.isDestroyed()) {
        send(socket, { id: message.id, outcome: { ok: false, error: 'biomovies has no window open.' } })
        return
    }
    const call = nextCall++
    pending.set(call, { socket, id: message.id })
    win.webContents.send('claude-code-call', { id: call, name: message.name, input: message.input, assistant: sockets.get(socket) || null })
}

// one message per line
const onConnection = (socket) => {
    sockets.set(socket, null)
    sendStatus()
    let buffer = ''
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => {
        buffer += chunk
        let end
        while((end = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, end)
            buffer = buffer.slice(end + 1)
            if(!line.trim()) continue
            let message
            try {
                message = JSON.parse(line)
            } catch (e) {
                continue
            }
            onMessage(socket, message)
        }
    })
    socket.on('close', () => {
        sockets.delete(socket)
        for(const [call, item] of pending) if(item.socket === socket) pending.delete(call)
        sendStatus()
    })
    socket.on('error', () => {})
}

// Resolves to whether the connection is on. A socket file left by a biomovies that did not close is removed; one that
// another biomovies is listening on is not.
const start = () => new Promise((resolve) => {
    if(server) return resolve(true)
    startError = null
    const file = socketPath()
    // a socket's path has a limit (104 bytes on macOS, 108 on Linux, the last one a NUL): longer, listen fails with a bare
    // "EINVAL" (found with a user folder deep in /var/folders, 2026-11-10); said in words instead
    const limit = process.platform === 'darwin' ? 103 : 107
    if(!isWindows && Buffer.byteLength(file) > limit) {
        startError = `the path of biomovies' settings folder is too long for the connection (${Buffer.byteLength(file)} characters, at most ${limit}): ${path.dirname(file)}`
        return resolve(false)
    }
    const listen = (retry) => {
        const candidate = net.createServer(onConnection)
        candidate.once('error', (e) => {
            if(e.code === 'EADDRINUSE' && retry && !isWindows) {
                const probe = net.createConnection(file)
                probe.once('connect', () => {
                    probe.destroy()
                    startError = 'another biomovies has it on'
                    resolve(false)
                })
                probe.once('error', () => {
                    try { fs.unlinkSync(file) } catch (err) { /* already gone */ }
                    listen(false)
                })
                return
            }
            startError = e.code === 'EADDRINUSE' ? 'another biomovies has it on' : e.message
            resolve(false)
        })
        candidate.listen(file, () => {
            server = candidate
            // only this user's programs (the folder is the user's too)
            if(!isWindows) {
                try { fs.chmodSync(file, 0o600) } catch (e) { /* the folder's permissions still apply */ }
            }
            sendStatus()
            resolve(true)
        })
    }
    listen(true)
})

const stop = () => {
    if(!server) return
    for(const socket of sockets.keys()) socket.destroy()
    sockets.clear()
    pending.clear()
    server.close()
    server = null
    if(!isWindows) {
        try { fs.unlinkSync(socketPath()) } catch (e) { /* already gone */ }
    }
    sendStatus()
}

// how Claude Code starts the helper (its MCP configuration)
const helperConfig = () => ({
    type: 'stdio',
    command: process.execPath,
    args: [helperPath(), '--socket', socketPath()],
    env: { ELECTRON_RUN_AS_NODE: '1' }
})
const quoted = (text) => `'${text.replace(/'/g, '\'\\\'\'')}'`
// the command to paste into a terminal: on Windows without JSON (cmd breaks its quotes; windowsConnection.js)
const setupCommand = () => isWindows
    ? windowsConnection.claudeAddCommand(SERVER_NAME, helperConfig())
    : `claude mcp add-json --scope user ${SERVER_NAME} ${quoted(JSON.stringify(helperConfig()))}`

// Claude Code's command line: on the PATH, where its installers put it (on Windows its own installer's claude.exe, or
// npm's claude.cmd), or the one of its VS Code extension (the newest)
const findClaude = () => {
    const exe = isWindows ? 'claude.exe' : 'claude'
    const home = os.homedir()
    const dirs = [
        ...(process.env.PATH || '').split(path.delimiter),
        path.join(home, '.local', 'bin'),
        path.join(home, '.claude', 'local'),
        ...(isWindows ? [path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm')] : ['/opt/homebrew/bin', '/usr/local/bin'])
    ]
    for(const name of isWindows ? [exe, 'claude.cmd'] : [exe]) {
        for(const dir of dirs) {
            const file = dir && path.join(dir, name)
            if(file && fs.existsSync(file)) return file
        }
    }
    for(const editor of ['.vscode', '.vscode-insiders', '.cursor', '.windsurf']) {
        const root = path.join(home, editor, 'extensions')
        let names = []
        try {
            names = fs.readdirSync(root).filter(name => name.startsWith('anthropic.claude-code-'))
        } catch (e) {
            continue
        }
        names.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
        for(const name of names) {
            const file = path.join(root, name, 'resources', 'native-binary', exe)
            if(fs.existsSync(file)) return file
        }
    }
    return null
}

// a .cmd (npm's claude.cmd) runs only through cmd since Node 18.20: its arguments quoted for it
const run = (file, args) => new Promise((resolve) => {
    const cmd = isWindows && /\.cmd$/i.test(file)
    execFile(cmd ? `"${file}"` : file, cmd ? args.map(windowsConnection.quoteArg) : args, { timeout: 30000, shell: cmd }, (error, stdout, stderr) => resolve({ error, output: `${stdout}${stderr}`.trim() }))
})

// Whether Claude Code has the biomovies tools, from its configuration (the user's: ~/.claude.json, where `claude mcp
// add-json --scope user` writes): 'added', 'missing', or 'gone' (they run a copy of biomovies that is no longer there,
// e.g. moved or deleted; any copy that is there works with any other: the socket is the same). Read when the window
// opens: the file can be large.
const claudeConfigFile = () => process.env.CLAUDE_CONFIG_DIR
    ? path.join(process.env.CLAUDE_CONFIG_DIR, '.claude.json')
    : path.join(os.homedir(), '.claude.json')
const setupState = () => {
    let entry = null
    try {
        entry = JSON.parse(fs.readFileSync(claudeConfigFile(), 'utf8')).mcpServers?.[SERVER_NAME] || null
    } catch (e) {
        return 'missing'
    }
    if(!entry) return 'missing'
    const files = [entry.command, ...(entry.args || []).filter(arg => /biomovies-mcp\.cjs$/.test(arg))]
    return files.every(file => file && fs.existsSync(file)) ? 'added' : 'gone'
}

// gives Claude Code the helper (for the user's every session: scope user), replacing an older one of the same name, and
// turns the connection on: { ok, message, setup }
const addToClaudeCode = async () => {
    const claude = findClaude()
    if(!claude) return { ok: false, message: 'Claude Code\'s command line was not found.', setup: setups() }
    await run(claude, ['mcp', 'remove', '--scope', 'user', SERVER_NAME])
    // on Windows without JSON (windowsConnection.js), the same entry
    const { error, output } = await run(claude, isWindows
        ? windowsConnection.claudeAddArgs(SERVER_NAME, helperConfig())
        : ['mcp', 'add-json', '--scope', 'user', SERVER_NAME, JSON.stringify(helperConfig())])
    if(error) return { ok: false, message: `Claude Code did not take it: ${output || error.message}`, setup: setups() }
    // done only when its configuration says so (a program that is not Claude Code, or an old one, may end without an
    // error and add nothing): what answered, and what it said
    if(setupState() !== 'added') return { ok: false, message: `${claude} answered${output ? ` "${output}"` : ' nothing'}, but biomovies is not in Claude Code's configuration (${claudeConfigFile()}). Run the command below in a terminal where the claude command works instead.`, setup: setups() }
    if(!server && await start()) writeState({ on: true })
    return { ok: true, message: 'Done. Start a new Claude Code session to use biomovies there.', setup: setups() }
}

// the same for opencode (main-process/opencode.js), which writes its own configuration: { ok, message, setup }
const addToOpencode = async () => {
    const result = opencode.addToOpencode(helperConfig())
    if(result.ok && !server && await start()) writeState({ on: true })
    return { ...result, setup: setups() }
}

// the same for Claude Desktop (main-process/claudeDesktop.js): { ok, message, retry?, setup }
const addToClaudeDesktop = async () => {
    const result = claudeDesktop.addToClaudeDesktop(helperConfig())
    if(result.ok && !server && await start()) writeState({ on: true })
    return { ...result, setup: setups() }
}

// the same for VS Code (main-process/vscode.js), with its own command line: { ok, message, setup }
const addToVSCode = async () => {
    const result = await vscode.addToVSCode(helperConfig())
    if(result.ok && !server && await start()) writeState({ on: true })
    return { ...result, setup: setups() }
}

// whether each assistant has the biomovies tools (claudeCode: see setupState; opencode.js, vscode.js setupState)
const setups = () => ({ claudeCode: setupState(), claudeDesktop: claudeDesktop.setupState(), opencode: opencode.setupState(), vscode: vscode.setupState() })

// what the connection's window shows: on, the sessions connected by assistant ({ 'Claude Code': 1, opencode: 2 }; one
// that has not said which yet counts as Claude Code's, as helpers older than this one), why it could not be turned on,
// the setup command and lines, whether opencode gets pictures
const status = () => {
    const assistants = {}
    for(const assistant of sockets.values()) {
        const name = assistant || 'Claude Code'
        assistants[name] = (assistants[name] || 0) + 1
    }
    return {
        on: !!server,
        sessions: sockets.size,
        assistants,
        error: server ? null : startError,
        command: setupCommand(),
        opencodeSnippet: opencode.snippet(helperConfig()),
        claudeDesktopSnippet: claudeDesktop.snippet(helperConfig()),
        vscodeSnippet: vscode.snippet(helperConfig()),
        pictures: { opencode: picturesFor('opencode') }
    }
}
const mainWindow = () => shared.mainWindow && !shared.mainWindow.isDestroyed() ? shared.mainWindow : null
const sendStatus = () => mainWindow()?.webContents.send('claude-code-status', status())

// Assistant > Claude Code Connection...: the renderer's window (a window is made if there is none)
const showConnectionWindow = async () => {
    const win = shared.ensureMainWindow ? await shared.ensureMainWindow() : mainWindow()
    if(win && !win.isDestroyed()) win.webContents.send('show-claude-code', { ...status(), setup: setups() })
}

// Assistant > Save the Assistant's Commands as Script...: the renderer gives what Claude Code ran (claudeCode.js)
const saveClaudeCodeScript = () => {
    if(shared.mainWindow && !shared.mainWindow.isDestroyed()) shared.mainWindow.webContents.send('claude-code-get-script')
}

const registerClaudeCodeHandlers = () => {
    ipcMain.handle('claude-code-result', (event, { id, outcome }) => {
        const item = pending.get(id)
        if(!item) return
        pending.delete(id)
        send(item.socket, { id: item.id, outcome, pictures: picturesFor(sockets.get(item.socket)) })
    })
    ipcMain.handle('claude-code-save-script', async (event, script) => {
        const parent = shared.mainWindow && !shared.mainWindow.isDestroyed() ? shared.mainWindow : undefined
        if(!script) {
            await dialog.showMessageBox(parent, { type: 'info', title: 'Assistant', buttons: ['Ok'], message: 'No assistant has run any command on this project.' })
            return null
        }
        const { canceled, filePath } = await dialog.showSaveDialog(parent, {
            title: 'Save the assistant\'s commands as script',
            defaultPath: 'assistant.json',
            filters: [{ name: 'biomovies script', extensions: ['json'] }]
        })
        if(canceled || !filePath) return null
        fs.writeFileSync(filePath, JSON.stringify(script, null, 4))
        return filePath
    })
    // the connection's window (ModalClaudeCode.vue)
    ipcMain.handle('claude-code-status', () => status())
    ipcMain.handle('claude-code-turn', async (event, on) => {
        // remembered only when it changed (when another biomovies has it on, this one stays off, and so does the choice)
        if(!on) {
            stop()
            writeState({ on: false })
        } else if(await start()) writeState({ on: true })
        else sendStatus()
        return status()
    })
    ipcMain.handle('claude-code-add', () => addToClaudeCode())
    ipcMain.handle('claude-code-copy', () => clipboard.writeText(setupCommand()))
    ipcMain.handle('claude-desktop-add', () => addToClaudeDesktop())
    ipcMain.handle('claude-desktop-copy', () => clipboard.writeText(claudeDesktop.snippet(helperConfig())))
    ipcMain.handle('opencode-add', () => addToOpencode())
    ipcMain.handle('opencode-copy', () => clipboard.writeText(opencode.snippet(helperConfig())))
    ipcMain.handle('vscode-add', () => addToVSCode())
    ipcMain.handle('vscode-copy', () => clipboard.writeText(vscode.snippet(helperConfig())))
    // the window's switch: opencode gets the pictures or only their measurements (from its next call on)
    ipcMain.handle('assistant-pictures', (event, on) => {
        writeState({ pictures: { ...(readState().pictures || {}), opencode: !!on } })
        sendStatus()
        return status()
    })
    // the renderer works on a request of Claude Code's (claudeCode.js): the editor's menu is locked meanwhile; sent again
    // after each call, for a menu replaced meanwhile (a project Claude Code created)
    ipcMain.on('claude-code-busy', (event, busy) => {
        if(busy) lockMenu('claude-code')
        else unlockMenu('claude-code')
    })
    app.on('will-quit', stop)
    if(readState().on) start()
}

module.exports = { showConnectionWindow, saveClaudeCodeScript, registerClaudeCodeHandlers }
