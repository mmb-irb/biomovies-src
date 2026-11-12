// The assistants' connection on Windows (main-process/windowsConnection.js), checked here on any system: no JSON on a
// Windows command line (cmd breaks its quotes), VS Code's code.cmd skipped, the Store's Claude Desktop folder.
import { describe, expect, test } from 'vitest'
import windowsConnection from '../../main-process/windowsConnection.js'

const { vscodeCliOf, claudeAddArgs, quoteArg, claudeAddCommand, storeClaudeDir } = windowsConnection

const HELPER = {
    command: 'C:\\Program Files\\biomovies\\biomovies.exe',
    args: ['C:\\Program Files\\biomovies\\resources\\mcp\\biomovies-mcp.cjs', '--socket', '\\\\.\\pipe\\biomovies-claude-code'],
    env: { ELECTRON_RUN_AS_NODE: '1' }
}

describe('VS Code on Windows', () => {
    test('code.cmd as VS Code ships it: its Code.exe and cli.js', () => {
        const text = '@echo off\r\nsetlocal\r\nset VSCODE_DEV=\r\nset ELECTRON_RUN_AS_NODE=1\r\n"%~dp0..\\Code.exe" "%~dp0..\\resources\\app\\out\\cli.js" %*\r\nIF %ERRORLEVEL% NEQ 0 EXIT /b %ERRORLEVEL%\r\nendlocal\r\n'
        expect(vscodeCliOf(text, 'C:\\Users\\Ana\\AppData\\Local\\Programs\\Microsoft VS Code\\bin\\code.cmd')).toEqual({
            exe: 'C:\\Users\\Ana\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
            cli: 'C:\\Users\\Ana\\AppData\\Local\\Programs\\Microsoft VS Code\\resources\\app\\out\\cli.js'
        })
    })
    test('a versioned folder before resources, VS Code Insiders: found too', () => {
        const text = '"%~dp0..\\Code - Insiders.exe" "%~dp0..\\1a2b3c\\resources\\app\\out\\cli.js" %*'
        expect(vscodeCliOf(text, 'D:\\VS\\bin\\code-insiders.cmd')).toEqual({ exe: 'D:\\VS\\Code - Insiders.exe', cli: 'D:\\VS\\1a2b3c\\resources\\app\\out\\cli.js' })
    })
    test('anything else: null (the window shows the lines to paste)', () => {
        expect(vscodeCliOf('@echo off\r\nnode something.js %*', 'C:\\x\\code.cmd')).toBeNull()
        expect(vscodeCliOf('', 'C:\\x\\code.cmd')).toBeNull()
    })
})

describe('Claude Code on Windows', () => {
    test('claude mcp add with plain arguments: --env closed by --scope, the helper after --', () => {
        expect(claudeAddArgs('biomovies', HELPER)).toEqual([
            'mcp', 'add', '--transport', 'stdio', '--env', 'ELECTRON_RUN_AS_NODE=1', '--scope', 'user',
            'biomovies', '--', HELPER.command, ...HELPER.args
        ])
    })
    test('the command to paste: no JSON, no single quotes, the paths and -- in double quotes', () => {
        const command = claudeAddCommand('biomovies', HELPER)
        expect(command).toBe('claude mcp add --transport stdio --env ELECTRON_RUN_AS_NODE=1 --scope user biomovies "--" "C:\\Program Files\\biomovies\\biomovies.exe" "C:\\Program Files\\biomovies\\resources\\mcp\\biomovies-mcp.cjs" --socket "\\\\.\\pipe\\biomovies-claude-code"')
        expect(command).not.toMatch(/[{}']/)
    })
    test('quoting: plain words as they are, a double quote refused', () => {
        expect(quoteArg('mcp')).toBe('mcp')
        expect(quoteArg('C:\\biomovies\\biomovies.exe')).toBe('C:\\biomovies\\biomovies.exe')
        expect(quoteArg('a b')).toBe('"a b"')
        expect(quoteArg('--')).toBe('"--"')
        expect(() => quoteArg('say "hi"')).toThrow(/double quote/)
    })
})

describe('Claude Desktop from the Microsoft Store', () => {
    const LOCAL = 'C:\\Users\\Ana\\AppData\\Local'
    test('its package\'s Roaming\\Claude folder, when there', () => {
        const there = new Set([`${LOCAL}\\Packages\\Claude_pzs8sxrjxfjjc\\LocalCache\\Roaming\\Claude`])
        expect(storeClaudeDir(LOCAL, ['Microsoft.WindowsCalculator_8wekyb3d8bbwe', 'Claude_pzs8sxrjxfjjc'], dir => there.has(dir)))
            .toBe(`${LOCAL}\\Packages\\Claude_pzs8sxrjxfjjc\\LocalCache\\Roaming\\Claude`)
    })
    test('installed from claude.ai (no package, or a package not used yet): null, so %APPDATA%\\Claude', () => {
        expect(storeClaudeDir(LOCAL, ['Microsoft.WindowsCalculator_8wekyb3d8bbwe'], () => true)).toBeNull()
        expect(storeClaudeDir(LOCAL, ['Claude_pzs8sxrjxfjjc'], () => false)).toBeNull()
        expect(storeClaudeDir('', ['Claude_pzs8sxrjxfjjc'], () => true)).toBeNull()
    })
})
