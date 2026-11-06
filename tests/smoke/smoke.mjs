// Smoke test of the packaged app (`npm run test:smoke` after a build; GitHub Actions on Linux and Windows,
// building.yaml): the app starts, its menus and licences are there, a script of commands builds a movie from a
// structure file as the saved results say, and the movie's frames are drawn (PNG frames, through the same rendering as
// the video export). Pictures and a summary in tests/smoke/out (SMOKE_OUT): uploaded by the workflow.
//
// Run with Playwright's Electron driver (no browser needed); on a machine without a GPU Chromium draws WebGL with
// SwiftShader (--enable-unsafe-swiftshader), and Linux CI needs --no-sandbox and a display (xvfb-run).
import { _electron as electron } from 'playwright'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

const root = fileURLToPath(new URL('../..', import.meta.url))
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

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const userData = mkdtempSync(path.join(os.tmpdir(), 'biomovies-smoke-'))
let app
try {
    check('the packaged app exists', existsSync(executablePath), executablePath)
    app = await electron.launch({
        executablePath,
        args: [`--user-data-dir=${userData}`, '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
        env,
        timeout: 90000
    })
    const page = await app.firstWindow()
    page.on('pageerror', error => console.log(`page error: ${error.message}`))

    await page.waitForSelector('.ss-dialog', { timeout: 90000 })
    check('the start screen', true)
    await page.screenshot({ path: path.join(out, '1-start.png') })

    const menus = await app.evaluate(({ Menu }) => {
        const menu = Menu.getApplicationMenu()
        const help = menu.items.find(item => item.label === 'Help')
        return { top: menu.items.map(item => item.label), help: help ? help.submenu.items.map(item => item.label).filter(Boolean) : [] }
    })
    check('the menus', menus.help.includes('License') && menus.help.includes('Third-Party Licenses'), menus.top.join(', '))

    const licenses = await app.evaluate(() => {
        const fs = process.mainModule.require('fs')
        const dir = process.mainModule.require('path').join(process.resourcesPath, 'licenses')
        return fs.existsSync(dir) ? fs.readdirSync(dir) : []
    })
    check('the licences in the app', ['LICENSE.txt', 'THIRD_PARTY_LICENSES.txt', 'LICENSE.electron.txt', 'LICENSES.chromium.html'].every(name => licenses.includes(name)), licenses.join(', '))

    // a movie from tests/files/test.pdb: two clips, a transition, representations added, changed and removed
    const name = 'representations'
    const expected = JSON.parse(readFileSync(path.join(root, `tests/scripts/${name}.results.json`), 'utf8'))
    const outcome = await page.evaluate(script => window.biomovies.script(script), scriptWithPaths(name))
    writeFileSync(path.join(out, `${name}.results.json`), JSON.stringify(outcome, null, 1))
    // the saved results (a run from the menu) do not list createProject
    const steps = (results) => results.filter(result => result.name !== 'createProject').map(result => `${result.name}:${result.ok}`)
    const got = steps(outcome.results)
    const want = steps(expected.results)
    check(`the script ${name}`, outcome.ok === expected.ok && JSON.stringify(got) === JSON.stringify(want),
        outcome.ok ? `${got.length} commands` : outcome.error)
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
} catch(error) {
    check('the run', false, error.message.split('\n')[0])
} finally {
    // ended, not closed: closing asks to save the project the script made (a dialog nobody answers)
    if(app) app.process().kill('SIGKILL')
}

const failed = checks.filter(item => !item.ok)
writeFileSync(path.join(out, 'summary.md'), [
    `### Smoke test (${process.platform} ${process.arch}): ${failed.length ? `${failed.length} failed` : 'all passed'}`,
    '',
    ...checks.map(item => `- ${item.ok ? '✅' : '❌'} ${item.name}${item.detail ? `: ${item.detail}` : ''}`)
].join('\n') + '\n')
process.exit(failed.length ? 1 : 0)
