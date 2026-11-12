// Claude Desktop (Anthropic's app: its chats, Cowork and its Code tab) as an assistant of the connection
// (main-process/claudeCode.js): it runs biomovies' MCP helper from its own configuration,
// claude_desktop_config.json (macOS: ~/Library/Application Support/Claude; Windows: %APPDATA%\Claude, or for the
// Microsoft Store's app its package's own copy of it, %LOCALAPPDATA%\Packages\<package>\LocalCache\Roaming\Claude), entry
// `mcpServers.biomovies` ({ command, args, env }). Its Code tab reads that file too (and prefers it to Claude Code's for
// the same name). Written by "Add to Claude Desktop" only when the file is plain JSON (a copy of it kept first) and
// Claude Desktop is not running (it keeps its preferences in the same file, and may write it while it runs); it reads
// it when it starts.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { storeClaudeDir } = require('./windowsConnection')

const isWindows = process.platform === 'win32'
const SERVER_NAME = 'biomovies'

// the Store's app (packaged): Windows keeps its %APPDATA% files in its package's folder, where it reads them
const storeDir = () => {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    let packages = []
    try {
        packages = fs.readdirSync(path.join(local, 'Packages'))
    } catch (e) {
        return null
    }
    return storeClaudeDir(local, packages, (dir) => fs.existsSync(dir))
}
const configDir = () => isWindows
    ? storeDir() || path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Claude')
    : path.join(os.homedir(), 'Library', 'Application Support', 'Claude')
const configFile = () => path.join(configDir(), 'claude_desktop_config.json')

// Claude Desktop on this computer: its folder of settings, or the app
const installed = () => fs.existsSync(configDir()) || (!isWindows && fs.existsSync('/Applications/Claude.app'))

// Claude Desktop open now (its process, "Claude"); unknown counts as not open
const running = () => {
    try {
        if(isWindows) return /claude\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq claude.exe'], { encoding: 'utf8' }))
        execFileSync('pgrep', ['-x', 'Claude'], { stdio: 'ignore' })
        return true
    } catch (e) {
        return false
    }
}

// how Claude Desktop starts the helper (`helper`: { command, args, env }, as Claude Code's, without its `type`)
const entryOf = (helper) => ({ command: helper.command, args: helper.args, env: helper.env })

// the lines to paste into claude_desktop_config.json when biomovies cannot write it
const snippet = (helper) => JSON.stringify({ mcpServers: { [SERVER_NAME]: entryOf(helper) } }, null, 2)

const readConfig = () => JSON.parse(fs.readFileSync(configFile(), 'utf8'))

// 'added' (its command and helper exist), 'gone' (a copy of biomovies no longer there), 'missing', or 'absent' (no
// Claude Desktop on this computer)
const setupState = () => {
    let entry = null
    try {
        entry = readConfig().mcpServers?.[SERVER_NAME] || null
    } catch (e) {
        entry = null
    }
    if(!entry) return installed() ? 'missing' : 'absent'
    const files = [entry.command, ...(entry.args || []).filter(arg => /biomovies-mcp\.cjs$/.test(arg))].filter(Boolean)
    return files.length > 1 && files.every(file => fs.existsSync(file)) ? 'added' : 'gone'
}

// writes the entry, replacing an older one, the rest of the file as it was: { ok, message, retry? } (`retry`: nothing to
// paste, press Add again once Claude Desktop is closed)
const addToClaudeDesktop = (helper) => {
    if(running()) {
        return { ok: false, retry: true, message: `Claude Desktop is open: quit it completely (${isWindows ? 'File > Exit, or Quit from its icon in the taskbar\'s corner' : 'Claude > Quit, or Cmd+Q'}) and press Add again. It keeps its own settings in the same file and may write it while it runs.` }
    }
    const file = configFile()
    let config = {}
    if(fs.existsSync(file)) {
        try {
            config = readConfig()
        } catch (e) {
            return { ok: false, message: `biomovies cannot edit ${file} (${e.message}). Paste these lines into it instead (Claude Desktop: Settings > Developer > Edit Config):` }
        }
        try {
            fs.copyFileSync(file, `${file}.biomovies-backup`)
        } catch (e) {
            return { ok: false, message: `biomovies could not keep a copy of ${file} before editing it (${e.message}). Paste these lines into it instead:` }
        }
    }
    config.mcpServers = { ...(config.mcpServers || {}), [SERVER_NAME]: entryOf(helper) }
    try {
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`)
    } catch (e) {
        return { ok: false, message: `biomovies could not write ${file} (${e.message}). Paste these lines into it instead:` }
    }
    return { ok: true, message: `Done (in ${file}; the file as it was is next to it, .biomovies-backup). Open Claude Desktop: biomovies is in its chats, Cowork and Code tab (a session on this computer).` }
}

module.exports = { setupState, addToClaudeDesktop, snippet }
