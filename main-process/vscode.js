// VS Code's Copilot (its chat in agent mode, with the model the user picks there) as the third assistant of the
// connection (main-process/claudeCode.js): VS Code runs biomovies' MCP helper as Claude Code does, from the user's MCP
// configuration (`mcp.json` in VS Code's user folder, `servers.biomovies`). Added with VS Code's own command line (`code
// --add-mcp`, which writes that file, replacing an older entry of the same name: checked on a throwaway user folder);
// without it, the window shows the lines to paste. VS Code asks the user to trust the server the first time it starts.
const { execFile } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { vscodeCliOf } = require('./windowsConnection')

const isWindows = process.platform === 'win32'
const isMac = process.platform === 'darwin'
const SERVER_NAME = 'biomovies'

// VS Code's user folder (the default profile's)
const userDir = () => {
    if(isMac) return path.join(os.homedir(), 'Library', 'Application Support', 'Code', 'User')
    if(isWindows) return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Code', 'User')
    return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Code', 'User')
}
const configFile = () => path.join(userDir(), 'mcp.json')

// VS Code's command line: inside the app, where its installers put it, or on the PATH
const findCode = () => {
    const candidates = isMac
        ? ['/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code', path.join(os.homedir(), 'Applications', 'Visual Studio Code.app', 'Contents', 'Resources', 'app', 'bin', 'code')]
        : isWindows
            ? [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'bin', 'code.cmd'), path.join(process.env.ProgramFiles || '', 'Microsoft VS Code', 'bin', 'code.cmd')]
            : ['/usr/bin/code', '/usr/share/code/bin/code', '/snap/bin/code']
    for(const dir of (process.env.PATH || '').split(path.delimiter)) candidates.push(path.join(dir, isWindows ? 'code.cmd' : 'code'))
    return candidates.find(file => file && fs.existsSync(file)) || null
}

// the entry (`helper`: { command, args, env }, as Claude Code's)
const entryOf = (helper) => ({ type: 'stdio', command: helper.command, args: helper.args, env: helper.env })
const snippet = (helper) => JSON.stringify({ servers: { [SERVER_NAME]: entryOf(helper) } }, null, 2)

// VS Code's files may have comments and trailing commas: left out to read them (never to write them)
const readJsonc = (text) => JSON.parse(text
    .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (match, string) => string || '')
    .replace(/,(\s*[}\]])/g, '$1'))

// 'added' (its command and helper exist), 'gone' (a copy of biomovies no longer there), 'missing', or 'absent' (no VS
// Code on this computer)
const setupState = () => {
    let entry = null
    try {
        entry = readJsonc(fs.readFileSync(configFile(), 'utf8')).servers?.[SERVER_NAME] || null
    } catch (e) {
        entry = null
    }
    if(!entry) return findCode() || fs.existsSync(userDir()) ? 'missing' : 'absent'
    const files = [entry.command, ...(entry.args || []).filter(arg => /biomovies-mcp\.cjs$/.test(arg))]
    return files.every(file => file && fs.existsSync(file)) ? 'added' : 'gone'
}

// how to run `code <args>`: on Windows not code.cmd (a .cmd runs only through cmd, which breaks the JSON's quotes) but
// what it runs, VS Code's own Node (Code.exe as Node) on its cli.js (windowsConnection.js); null when code.cmd is not
// as expected
const codeCommand = (code, args) => {
    if(!isWindows) return { file: code, args, env: process.env }
    let cli = null
    try {
        cli = vscodeCliOf(fs.readFileSync(code, 'utf8'), code)
    } catch (e) {
        cli = null
    }
    if(!cli || !fs.existsSync(cli.exe) || !fs.existsSync(cli.cli)) return null
    return { file: cli.exe, args: [cli.cli, ...args], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', VSCODE_DEV: '' } }
}

// `code --add-mcp`: { ok, message }
const addToVSCode = (helper) => new Promise((resolve) => {
    const code = findCode()
    const paste = 'Paste these lines into VS Code\'s MCP configuration instead (in VS Code: MCP: Open User Configuration):'
    if(!code) return resolve({ ok: false, message: `VS Code's command line was not found. ${paste}` })
    const definition = JSON.stringify({ name: SERVER_NAME, ...entryOf(helper) })
    const command = codeCommand(code, ['--add-mcp', definition])
    if(!command) return resolve({ ok: false, message: `VS Code's command line (${code}) is not as biomovies expects. ${paste}` })
    execFile(command.file, command.args, { timeout: 60000, env: command.env }, (error, stdout, stderr) => {
        const said = `${stdout}${stderr}`.trim()
        if(error) return resolve({ ok: false, message: `VS Code did not take it (${said || error.message}). ${paste}` })
        // done only when its file says so: a VS Code older than 1.99 does not know --add-mcp, warns and ends as if it
        // had worked (seen on Windows, 2026-11-13)
        if(setupState() !== 'added') return resolve({ ok: false, message: `VS Code answered${said ? ` "${said}"` : ' nothing'}, but biomovies is not in its MCP configuration (${configFile()}): VS Code 1.99 or later adds it (Help > About says yours). ${paste}` })
        resolve({ ok: true, message: 'Done. In VS Code, open the chat in Agent mode: biomovies\' tools are among its tools (VS Code asks you to trust the server the first time it starts it).' })
    })
})

module.exports = { setupState, addToVSCode, snippet }
