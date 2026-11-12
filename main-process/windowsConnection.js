// What the assistants' connection does differently on Windows (main-process/claudeCode.js, vscode.js,
// claudeDesktop.js), kept apart from Electron so that it is checked in node on any system (tests/unit/windows.test.js).
// The paths are Windows' (path.win32) whatever the system running it.
//
// - Since Node 18.20 a .cmd runs only through cmd (a shell), and cmd breaks a JSON argument's quotes: so no JSON on a
//   Windows command line. VS Code's code.cmd is skipped (its own Node, Code.exe, runs its cli.js directly), and Claude
//   Code gets `claude mcp add` with plain arguments instead of `add-json`, also in the command shown to copy (in cmd
//   and in PowerShell, double-quoted paths are taken as they are).
// - Claude Desktop from the Microsoft Store is a packaged app: Windows keeps its %APPDATA% files in its package's own
//   folder (%LOCALAPPDATA%\Packages\<its package>\LocalCache\Roaming).
const path = require('path')

const win = path.win32

// code.cmd runs `"%~dp0..\Code.exe" "%~dp0..\resources\app\out\cli.js" %*` with ELECTRON_RUN_AS_NODE=1 (VS Code's
// resources/win32/bin/code.cmd): the exe and the cli.js it names, from the folder of code.cmd, or null
const vscodeCliOf = (cmdText, cmdFile) => {
    const match = /"%~dp0([^"]+\.exe)"\s+"%~dp0([^"]*cli\.js)"/i.exec(cmdText || '')
    if(!match) return null
    const dir = win.dirname(cmdFile)
    return { exe: win.resolve(dir, match[1]), cli: win.resolve(dir, match[2]) }
}

// `claude mcp add` for the helper (`helper`: { command, args, env }): Claude Code's options before the name (--env takes
// several values: --scope after it ends them), the helper's command after `--`
const claudeAddArgs = (name, helper) => [
    'mcp', 'add', '--transport', 'stdio',
    ...Object.entries(helper.env || {}).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
    '--scope', 'user',
    name, '--', helper.command, ...helper.args
]

// an argument for cmd and PowerShell: as it is when plain, else in double quotes (paths with spaces, the pipe's name;
// `--` too: PowerShell drops a bare one when it runs npm's claude.ps1). A double quote inside cannot be passed this way
// (none of ours has one)
const quoteArg = (arg) => {
    const text = String(arg)
    if(text.includes('"')) throw new Error(`An argument with a double quote: ${text}`)
    return text !== '--' && /^[\w\-.:=\\/]+$/.test(text) && !text.startsWith('\\\\') ? text : `"${text}"`
}

// the command to paste into a Windows terminal (cmd or PowerShell)
const claudeAddCommand = (name, helper) => ['claude', ...claudeAddArgs(name, helper)].map(quoteArg).join(' ')

// the Store's Claude Desktop: the Roaming\Claude folder of a package of Claude's (`packages`: the names in
// %LOCALAPPDATA%\Packages; `exists`: whether a folder is there), or null
const storeClaudeDir = (localAppData, packages, exists) => {
    if(!localAppData) return null
    for(const name of packages.filter(name => /claude/i.test(name)).sort()) {
        const dir = win.join(localAppData, 'Packages', name, 'LocalCache', 'Roaming', 'Claude')
        if(exists(dir)) return dir
    }
    return null
}

module.exports = { vscodeCliOf, claudeAddArgs, quoteArg, claudeAddCommand, storeClaudeDir }
