// Smoke test of the packaged app (`npm run test:smoke` after a build; GitHub Actions on Linux and Windows,
// building.yaml): the app starts, its menus and licences are there, a script of commands builds a movie from a
// structure file as the saved results say, and the movie's frames are drawn (PNG frames, through the same rendering as
// the video export). Pictures and a summary in tests/smoke/out (SMOKE_OUT): uploaded by the workflow.
//
// Run with Playwright's Electron driver (no browser needed). Without a GPU (GitHub's machines; here: SMOKE_ARGS=
// --disable-gpu) the app draws WebGL with SwiftShader by itself (background.js); Linux CI needs --no-sandbox (no setuid
// sandbox in an unpacked build) and a display (xvfb-run).
import { _electron as electron, chromium } from 'playwright'
import { spawn } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'

const root = fileURLToPath(new URL('../..', import.meta.url))
// biomovies' own container for projects (main-process/container.js), to read back what the app saved
const { isContainer, readIndex } = createRequire(import.meta.url)('../../main-process/container.js')
const out = process.env.SMOKE_OUT || path.join(root, 'tests/smoke/out')
mkdirSync(out, { recursive: true })

const EXECUTABLES = {
    linux: 'dist_electron/linux-unpacked/biomovies',
    win32: 'dist_electron/win-unpacked/biomovies.exe',
    darwin: `dist_electron/mac-${process.arch}/biomovies.app/Contents/MacOS/biomovies`
}
const executablePath = path.join(root, EXECUTABLES[process.platform])

const checks = []
const check = (name, ok, detail = '') => {
    checks.push({ name, ok: !!ok, detail })
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
}

// a script of tests/scripts with its files as absolute paths (the menu resolves them from the script's folder)
const scriptWithPaths = (name) => {
    const dir = path.join(root, 'tests/scripts')
    const script = JSON.parse(readFileSync(path.join(dir, `${name}.json`), 'utf8'))
    for(const command of script.commands) {
        for(const key of ['file', 'trajectory']) {
            if(typeof command.input?.[key] === 'string') command.input[key] = path.resolve(dir, command.input[key])
        }
    }
    return script
}

const logLines = []
const log = (line) => logLines.push(line)

// every second until `timeout` ms: the first window with the start screen's dialog, or null
const startScreen = async (app, timeout) => {
    const until = Date.now() + timeout
    while(Date.now() < until) {
        for(const win of app.windows()) {
            if(await win.$('.ss-dialog').catch(() => null)) return win
        }
        await new Promise(resolve => setTimeout(resolve, 1000))
    }
    return null
}

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const userData = mkdtempSync(path.join(os.tmpdir(), 'biomovies-smoke-'))
// the tours' first-launch offer already made (main-process/tours.js): no window over the start screen
writeFileSync(path.join(userData, 'tours.json'), JSON.stringify({ offered: true, done: [] }))
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

// The app started as a user starts it: nothing attached at its start (Playwright attaches from the first instant and
// injects into every new page, which on Windows disturbed the first page); the page looked at through Chromium's
// debugging port once it is there. Whether the start screen came, whether the page has the app's bridge
// (window.ipcRenderer, preload.js), a picture.
const firstStart = async () => {
    const port = 9339
    const dir = mkdtempSync(path.join(os.tmpdir(), 'biomovies-smoke-first-'))
    const child = spawn(executablePath, [`--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], { env, stdio: 'ignore' })
    try {
        let target = null
        for(let i = 0; i < 90 && !target; i++) {
            await sleep(1000)
            const targets = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).catch(() => [])
            target = targets.find(t => t.type === 'page' && t.url.startsWith('file:'))
        }
        if(!target) return { ok: false, detail: 'no page in 90 s' }
        // attached only now, after the page started
        const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
        const page = browser.contexts().flatMap(context => context.pages()).find(p => p.url().startsWith('file:'))
        if(!page) return { ok: false, detail: 'the page not found once attached' }
        const look = () => page.evaluate(() => ({ start: !!document.querySelector('.ss-dialog'), bridge: !!window.ipcRenderer })).catch(() => ({}))
        let seen = {}
        for(let i = 0; i < 60 && !seen.start; i++) {
            seen = await look()
            if(!seen.start) await sleep(1000)
        }
        await page.screenshot({ path: path.join(out, '0-first-start.png') }).catch(() => {})
        await browser.close().catch(() => {})
        return { ok: !!seen.start, detail: `start screen ${seen.start ? 'there' : 'not there'}, the app's bridge ${seen.bridge ? 'there' : 'missing'}` }
    } catch(error) {
        return { ok: false, detail: error.message }
    } finally {
        child.kill('SIGKILL')
        await sleep(2000)
    }
}

let app
try {
    check('the packaged app exists', existsSync(executablePath), executablePath)
    const first = await firstStart()
    check('the start screen, started as a user starts it', first.ok, first.detail)
    app = await electron.launch({
        executablePath,
        args: [`--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
            ...(process.env.SMOKE_ARGS ? process.env.SMOKE_ARGS.split(' ') : [])],
        env,
        timeout: 90000
    })
    // what the app and its pages say, in main.log (uploaded with the pictures)
    const child = app.process()
    child.stdout?.on('data', data => log(`main: ${data}`.trimEnd()))
    child.stderr?.on('data', data => log(`main (stderr): ${data}`.trimEnd()))
    const listen = (win) => {
        win.on('pageerror', error => { console.log(`page error: ${error.message}`); log(`page error (${win.url()}): ${error.stack || error.message}`) })
        win.on('console', message => log(`console ${message.type()} (${win.url()}): ${message.text()}`))
    }
    app.windows().forEach(listen)
    app.on('window', listen)
    // the main process's side (read back on a failure): a preload script that failed, a page's process gone, the
    // console as the main process sees it, each window's preload and whether it is there, the switches started with
    await app.evaluate(({ app: electronApp, BrowserWindow }) => {
        const fs = process.mainModule.require('fs')
        const notes = globalThis.__smokeNotes = [`argv: ${process.argv.join(' ')}`,
            `enable-unsafe-swiftshader: ${electronApp.commandLine.hasSwitch('enable-unsafe-swiftshader')}`]
        const watch = (contents) => {
            contents.on('preload-error', (event, preloadPath, error) => notes.push(`preload-error ${preloadPath}: ${error.stack || error}`))
            contents.on('render-process-gone', (event, details) => notes.push(`render-process-gone: ${JSON.stringify(details)}`))
            contents.on('console-message', (...args) => {
                const message = args[0]?.message ?? args[2]
                notes.push(`console (main's view): ${message}`)
            })
        }
        // the preload as main-process/windows-module.js names it (next to the main bundle's folder)
        const path = process.mainModule.require('path')
        const preload = path.join(path.dirname(process.mainModule.filename), '../preload/preload.js')
        notes.push(`preload: ${preload} (exists: ${fs.existsSync(preload)})`)
        BrowserWindow.getAllWindows().forEach(win => watch(win.webContents))
        electronApp.on('web-contents-created', (event, contents) => watch(contents))
    })

    // the window showing the start screen (not simply the first one opened: on a slow first start it may be another)
    let page = await startScreen(app, 90000)
    // The first page of an app Playwright launched may come without the app's bridge (or not at all): the driver's
    // doing (it attaches from the first instant), not the app's: started as a user starts it, the start screen comes at
    // once (the first check). Seen on GitHub's Windows machine (2026-11-06) and once on its Linux one (0.11.6,
    // 2026-11-23: "Cannot read properties of undefined (reading 'on')", the first module to use the bridge). Wherever
    // the first check passed, a reload stands for the first load; where it did not, a missing start screen fails.
    const driverFirstLoad = first.ok
    if(page || !driverFirstLoad) check('the start screen', !!page, page ? '' : 'not on the first load')
    if(!page) {
        // a failure elsewhere (a user gets no reload), but once more after a reload, to see the rest and what the
        // listeners above say from the start
        log('no start screen: reloading the window once')
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(win => win.webContents.reload()))
        page = await startScreen(app, 60000)
        check(driverFirstLoad ? 'the start screen (test driver, after its reload)' : 'the start screen after a reload', !!page)
    }
    if(!page) throw new Error(`no window showed the start screen: ${app.windows().map(win => win.url()).join(', ') || 'no window'}`)
    await page.screenshot({ path: path.join(out, '1-start.png') })

    const menus = await app.evaluate(({ Menu }) => {
        const menu = Menu.getApplicationMenu()
        const help = menu.items.find(item => item.label === 'Help')
        return { top: menu.items.map(item => item.label), help: help ? help.submenu.items.map(item => item.label).filter(Boolean) : [] }
    })
    // no Debugging menu in the released app (hidden by leaving it out: Linux shows a top-level menu set invisible)
    check('the menus', menus.help.includes('License') && menus.help.includes('Third-Party Licenses') && !menus.top.includes('Debugging'), menus.top.join(', '))

    const licenses = await app.evaluate(() => {
        const fs = process.mainModule.require('fs')
        const dir = process.mainModule.require('path').join(process.resourcesPath, 'licenses')
        return fs.existsSync(dir) ? fs.readdirSync(dir) : []
    })
    check('the licences in the app', ['LICENSE.txt', 'THIRD_PARTY_LICENSES.txt', 'LICENSE.electron.txt', 'LICENSES.chromium.html'].every(name => licenses.includes(name)), licenses.join(', '))

    // a movie from tests/files/test.pdb: two clips, a transition, representations added, changed and removed; every
    // command of that script is meant to succeed (its saved results, *.results.json, are local and not in git)
    const name = 'representations'
    const script = scriptWithPaths(name)
    const outcome = await page.evaluate(script => window.biomovies.script(script), script)
    writeFileSync(path.join(out, `${name}.results.json`), JSON.stringify(outcome, null, 1))
    const failedCommand = outcome.results.find(result => !result.ok)
    check(`the script ${name}`, outcome.ok && outcome.results.length === script.commands.length && !failedCommand,
        outcome.ok ? `${outcome.results.length} of ${script.commands.length} commands` : `${failedCommand?.name || ''}: ${outcome.error}`)
    await page.waitForTimeout(1000)
    await page.screenshot({ path: path.join(out, '2-editor.png') })

    // the movie's frames, drawn as the video export draws them (one frame in 10 of the 720p size)
    const frames = path.join(out, 'frames')
    mkdirSync(frames, { recursive: true })
    await app.evaluate(({ dialog }, folder) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, frames)
    const exported = await page.evaluate(() => window.__exportPngFrames({ size: '720p', every: 10 }))
    const written = readdirSync(frames).filter(file => file.endsWith('.png'))
    check('the movie\'s frames', exported && written.length > 0, `${written.length} PNG frames`)

    // the project saved in biomovies' own format (roadmap item 13): saved as a new file, then over itself after a change
    // (written next to it and renamed over it: on Windows too)
    const saved = path.join(out, 'saved.biomovies')
    await app.evaluate(({ dialog, Menu, BrowserWindow }, file) => {
        dialog.showSaveDialogSync = () => file
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
        const project = Menu.getApplicationMenu().items.find(item => item.label === 'Project')
        project.submenu.items.find(item => item.label === 'Save Project As').click(undefined, BrowserWindow.getAllWindows()[0])
    }, saved)
    const waitFor = async (test, ms) => {
        for(const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(400)) if(test()) return true
        return false
    }
    const entriesOf = (file) => readIndex(file).entries.map(entry => `${entry.role} ${entry.name}`).join(', ')
    const savedAs = await waitFor(() => existsSync(saved) && isContainer(saved), 30000)
    check('the project saved in the new format', savedAs, savedAs ? entriesOf(saved) : 'no file')
    if(savedAs) {
        const before = readFileSync(saved)
        await page.evaluate(() => window.biomovies.run('updateRepresentation', { clip: 1, representation: 1, opacity: 0.5 }))
        await page.waitForTimeout(500)
        await app.evaluate(({ Menu, BrowserWindow }) => {
            const project = Menu.getApplicationMenu().items.find(item => item.label === 'Project')
            project.submenu.items.find(item => item.label === 'Save Project').click(undefined, BrowserWindow.getAllWindows()[0])
        })
        const again = await waitFor(() => isContainer(saved) && !readFileSync(saved).equals(before), 30000)
        const left = readdirSync(out).filter(file => file.endsWith('.saving'))
        check('saved again over itself', again && !left.length, again ? (left.length ? `left behind: ${left.join(', ')}` : entriesOf(saved)) : 'not saved')
    }
} catch(error) {
    check('the run', false, error.message.split('\n')[0])
    // every window as it is, to see what went wrong
    for(const [i, win] of (app ? app.windows() : []).entries()) {
        log(`window ${i + 1}: ${win.url()}`)
        await win.screenshot({ path: path.join(out, `failed-window-${i + 1}.png`) }).catch(() => {})
    }
} finally {
    // ended, not closed: closing asks to save the project the script made (a dialog nobody answers); waited for, so that
    // no window is left behind
    if(app) {
        // what the main process saw (a passing run's notes, to compare with a failing one's)
        const notes = await app.evaluate(() => globalThis.__smokeNotes || []).catch(() => [])
        notes.forEach(note => log(`main's view: ${note}`))
        const child = app.process()
        const exited = new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit', resolve))
        child.kill('SIGKILL')
        await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 10000))])
    }
}

writeFileSync(path.join(out, 'main.log'), logLines.join('\n') + '\n')
const failed = checks.filter(item => !item.ok)
writeFileSync(path.join(out, 'summary.md'), [
    `### Smoke test (${process.platform} ${process.arch}): ${failed.length ? `${failed.length} failed` : 'all passed'}`,
    '',
    ...checks.map(item => `- ${item.ok ? '✅' : '❌'} ${item.name}${item.detail ? `: ${item.detail}` : ''}`)
].join('\n') + '\n')
process.exit(failed.length ? 1 : 0)
