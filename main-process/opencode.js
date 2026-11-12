// opencode (opencode.ai: an assistant in the terminal, with the model the user chooses: DeepSeek, Qwen, GLM...) as the
// second assistant of the connection (main-process/claudeCode.js): it runs biomovies' MCP helper as Claude Code does,
// from its global configuration (~/.config/opencode/opencode.json, or under $XDG_CONFIG_HOME; JSON or JSONC, merged
// with the project's), entry `mcp.biomovies`. Written by "Add to opencode" only when the file is plain JSON (a copy of it
// kept first); with comments, the window shows the lines to paste instead.
const fs = require('fs')
const os = require('os')
const path = require('path')

const isWindows = process.platform === 'win32'
const SERVER_NAME = 'biomovies'
// a call may download a structure or build a whole movie: opencode's own limit is 30 s
const TIMEOUT = 10 * 60 * 1000

const configDir = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'opencode')
const configFile = () => path.join(configDir(), 'opencode.json')

// opencode on this computer: its installer's place, the PATH, Homebrew's; or its configuration folder
const installed = () => {
    // on Windows its installer's opencode.exe, or npm's opencode.cmd
    const names = isWindows ? ['opencode.exe', 'opencode.cmd'] : ['opencode']
    const dirs = [path.join(os.homedir(), '.opencode', 'bin'), ...(process.env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin']
    return dirs.some(dir => dir && names.some(name => fs.existsSync(path.join(dir, name)))) || fs.existsSync(configDir())
}

// how opencode starts the helper (`helper`: { command, args, env }, as Claude Code's)
const entryOf = (helper) => ({
    type: 'local',
    command: [helper.command, ...helper.args],
    environment: helper.env,
    enabled: true,
    timeout: TIMEOUT
})

// the lines to paste into opencode.json when biomovies cannot write it
const snippet = (helper) => JSON.stringify({ mcp: { [SERVER_NAME]: entryOf(helper) } }, null, 2)

const readConfig = () => {
    const text = fs.readFileSync(configFile(), 'utf8')
    return JSON.parse(text)
}

// 'added' (its command and helper exist), 'gone' (a copy of biomovies no longer there), 'missing', or 'absent' (no
// opencode on this computer)
const setupState = () => {
    let entry = null
    try {
        entry = readConfig().mcp?.[SERVER_NAME] || null
    } catch (e) {
        entry = null
    }
    if(!entry) return installed() ? 'missing' : 'absent'
    const files = (entry.command || []).filter(arg => arg === entry.command[0] || /biomovies-mcp\.cjs$/.test(arg))
    return files.length && files.every(file => fs.existsSync(file)) ? 'added' : 'gone'
}

// writes the entry, replacing an older one, the rest of the file as it was: { ok, message }
const addToOpencode = (helper) => {
    const file = configFile()
    let config = { $schema: 'https://opencode.ai/config.json' }
    if(fs.existsSync(file)) {
        try {
            config = readConfig()
        } catch (e) {
            return { ok: false, message: `biomovies cannot edit ${file} (${e.message}: it may have comments). Paste these lines into it instead:` }
        }
        try {
            fs.copyFileSync(file, `${file}.biomovies-backup`)
        } catch (e) {
            return { ok: false, message: `biomovies could not keep a copy of ${file} before editing it (${e.message}). Paste these lines into it instead:` }
        }
    }
    config.mcp = { ...(config.mcp || {}), [SERVER_NAME]: entryOf(helper) }
    try {
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`)
    } catch (e) {
        return { ok: false, message: `biomovies could not write ${file} (${e.message}). Paste these lines into it instead:` }
    }
    return { ok: true, message: `Done (in ${file}; the file as it was is next to it, .biomovies-backup). Start a new opencode session to use biomovies there.` }
}

module.exports = { setupState, addToOpencode, snippet }
