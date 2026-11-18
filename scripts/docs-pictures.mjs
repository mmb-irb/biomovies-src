// The pictures of the documentation (the docs repo, docs/source/_static/pictures), taken from the packaged app in
// the dark theme: it is started with a user folder of its own (nothing of the user's is touched), each state is built
// with the editor's commands (window.biomovies, commands/runner.js) or the menus, and each picture is a screenshot of
// the window or of one of its parts. Retake them after a change to the interface: build the app, then
//   node scripts/docs-pictures.mjs [folder] [names...]
// (folder: default ../docs/docs/source/_static/pictures; names: only those pictures). Needs the internet (PDB 1HSG).
// The app is ended with SIGKILL at the end, so that it never asks to save (the smoke test does the same).

import { _electron as electron } from 'playwright'
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { EXAMPLE } from '../src/modules/commands/guide.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = path.resolve(process.argv[2] || path.join(root, '../docs/docs/source/_static/pictures'))
const only = new Set(process.argv.slice(3))
mkdirSync(out, { recursive: true })

const EXECUTABLES = {
    darwin: `dist_electron/mac-${process.arch}/biomovies.app/Contents/MacOS/biomovies`,
    linux: 'dist_electron/linux-unpacked/biomovies',
    win32: 'dist_electron/win-unpacked/biomovies.exe'
}
const WIDTH = 1600
const HEIGHT = 960
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const files = path.join(root, 'tests/files')

const taken = []
let app
let page
const wanted = (name) => !only.size || only.has(name)
const fitWindow = () => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows().forEach(win => {
    win.unmaximize(); win.setContentSize(w, h); win.center()
}), [WIDTH, HEIGHT])
// the app started with a user folder of its own, until `work` is done; ended with SIGKILL (it never asks to save)
const session = async (title, work) => {
    console.log(title)
    // a short folder: the assistant connection's socket lives in it, and macOS limits a socket's path to 104 bytes
    const userData = mkdtempSync(path.join(process.platform === 'win32' ? os.tmpdir() : '/tmp', 'bmdocs-'))
    // the tours' first-launch offer already made (main-process/tours.js): no window over the start screen
    writeFileSync(path.join(userData, 'tours.json'), JSON.stringify({ offered: true, done: [] }))
    app = await electron.launch({
        executablePath: path.join(root, EXECUTABLES[process.platform]),
        args: [`--user-data-dir=${userData}`, '--force-device-scale-factor=1'],
        env,
        timeout: 90000
    })
    page = null
    try {
        for(let i = 0; i < 120 && !page; i++) {
            for(const win of app.windows()) if(await win.$('.ss-dialog').catch(() => null)) page = win
            if(!page) await sleep(500)
        }
        if(!page) throw new Error('no start screen')
        await fitWindow()
        await sleep(1500)
        await work()
    } finally {
        try { app.process().kill('SIGKILL') } catch(e) { /* already gone */ }
        await sleep(1000)
    }
}
// a picture of the window, or of the element `selector` (with `pad` px around it)
const shot = async (name, selector = null, pad = 0, square = 0) => {
    if(!wanted(name)) return
    // no tooltip left from a click
    await page.mouse.move(WIDTH / 2, 2)
    await sleep(800)
    const file = path.join(out, `${name}.png`)
    if(!selector) await page.screenshot({ path: file })
    else {
        const box = await page.locator(selector).first().boundingBox()
        if(!box) throw new Error(`${name}: ${selector} is not on screen`)
        const clip = square
            ? { x: box.x + (box.width - square) / 2, y: box.y + (box.height - square) / 2, width: square, height: square }
            : { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + 2 * pad, height: box.height + 2 * pad }
        await page.screenshot({ path: file, clip })
    }
    taken.push(name)
    console.log(`  ${name}.png`)
}
// a menu entry, by its labels from the top ('Project', 'Apply Template…')
const menu = (...labels) => app.evaluate(({ Menu }, labels) => {
    let items = Menu.getApplicationMenu().items
    let item = null
    for(const label of labels) {
        item = items.find(entry => entry.label === label)
        if(!item) throw new Error(`no menu entry ${labels.join(' > ')}`)
        items = item.submenu ? item.submenu.items : []
    }
    item.click()
}, labels)
const run = (name, input = {}) => page.evaluate(([name, input]) => window.biomovies.run(name, input), [name, input])
const script = async (commands) => {
    const outcome = await page.evaluate(script => window.biomovies.script(script), { biomoviesScript: 1, commands })
    if(!outcome.ok) throw new Error(`script: ${outcome.error}`)
    return outcome
}
// the cursor at `time` (s): the screenshot command puts it there
const cursorAt = async (time) => { await run('screenshot', { time }); await sleep(600) }
const press = (key) => page.keyboard.press(key)

const label = { clip: 3, at: '25:A', text: 'Asp25' }
const STYLES = ['cartoon', 'backbone', 'tube', 'ball+stick', 'licorice', 'line', 'spacefill', 'surface']
const styleName = (style) => `style-${style.replace('+', '-')}`

try {
    await session('start screen and the 1HSG movie', async () => {
        await shot('start-screen')
        if(wanted('templates-window')) {
            await page.click('#btn-import-template')
            await sleep(2500)
            await shot('templates-window')
            await press('Escape')
            await sleep(500)
        }
        // the in-app assistant's settings (the window's first tab), with no key: as a new user sees them
        if(wanted('assistant-settings')) {
            await menu('Assistant', 'Connection…')
            await sleep(1500)
            await page.click('.cc-tabs button >> nth=0')
            await sleep(1200)
            await shot('assistant-settings', '.cc-box', 16)
            await page.click('.cc-box .cc-end button')
            await sleep(500)
        }
        if(wanted('connection-window')) {
            await menu('Assistant', 'Connection…')
            await sleep(1500)
            // the other apps' assistants
            await page.click('.cc-tabs button >> nth=1')
            await sleep(800)
            await page.click('.cc-switch >> nth=0')
            await sleep(1500)
            await shot('connection-window', '.cc-box', 16)
            await page.click('.cc-switch >> nth=0')
            await sleep(800)
            await page.click('.cc-box .cc-end button')
            await sleep(500)
        }

        // the in-app assistant's panel beside the start dialog, with a model on this computer chosen (no key needed)
        await page.evaluate(() => window.ipcRenderer.invoke('assistant-save', { provider: 'local', baseURL: 'http://localhost:11434/v1', model: 'qwen3:14b', pictures: false }))
        if(wanted('assistant-start')) {
            await menu('Assistant', 'Assistant Panel')
            await sleep(1500)
            await shot('assistant-start')
            await page.click('.ap-head .fa-xmark')
            await sleep(500)
        }

        await script(EXAMPLE.filter(command => command.name !== 'previewMovie'))
        await run('addLabel', label)
        await fitWindow()
        // the right column on Clips (the start screen's panel left it on the Assistant tab)
        await page.click('.ctrl-tabs button >> nth=0').catch(() => {})
        await sleep(2500)
        // clip 2 (the close-up): the panel shows its representations
        await cursorAt(8)
        await shot('editor')
        await shot('right-panel', '#controls')
        await shot('timeline', '#timeline')
        await shot('timeline-toolbar', '.tml-toolbar')
        await shot('tools-strip', '#tools', 6)

        // clip 3 with its distance and label
        await cursorAt(15)
        await shot('stage', '#split-stg')

        // the sequences under the stage, the ligand's card selected
        if(wanted('sequence-strip')) {
            await page.click('#tools .p-button >> nth=11')
            await sleep(1000)
            await page.locator('#controls .block-repr').nth(1).click({ position: { x: 150, y: 12 } }).catch(() => {})
            await sleep(1500)
            await shot('sequence-strip', '#split-stg')
            await page.click('#tools .p-button >> nth=11')
            await sleep(1000)
        }

        // the title of clip 1, at its start and at its end; a description's settings in the panel
        await cursorAt(1.2)
        await shot('description-start', '#split-stg')
        await cursorAt(4.6)
        await shot('description-end', '#split-stg')
        if(wanted('description-panel')) {
            await run('updateDescription', { description: 2, text: 'Indinavir fills the active site' })
            await sleep(300)
            await shot('description-panel', '#controls')
        }

        // the in-app assistant's panel in the editor (the right column's Assistant tab), then back to Clips
        if(wanted('assistant-panel')) {
            await menu('Assistant', 'Assistant Panel')
            await sleep(1500)
            await shot('assistant-panel', '#split-ctrl')
            await page.click('.ctrl-tabs button >> nth=0')
            await sleep(800)
        }

        // the export window
        if(wanted('export-window')) {
            await menu('Create Video', 'New Movie')
            await sleep(2000)
            await shot('export-window', '.exp-box', 16)
            await press('Escape')
            await sleep(800)
        }

        // the styles, one picture each: clip 1 without its title and its ligand, the protein in each style
        if(STYLES.some(style => wanted(styleName(style)))) {
            await run('removeItem', { item: 'description 1' })
            await run('updateRepresentation', { clip: 1, representation: 2, opacity: 0 })
            await run('frameSelection', { clip: 1, selection: 'protein', margin: 12, keyframe: 'both' })
            for(const style of STYLES) {
                await run('updateRepresentation', { clip: 1, representation: 1, style, colorScheme: 'chainid' })
                await cursorAt(0.04)
                await shot(styleName(style), '#split-stg', 0, 560)
            }
        }
    })

    await session('a trajectory', async () => {
        await script([
            { name: 'createProject', input: { file: path.join(files, 'top.pdb'), trajectory: path.join(files, 'traj.netcdf') } },
            { name: 'setScene', input: { background: '#101820' } },
            { name: 'updateRepresentation', input: { clip: 1, representation: 1, selection: 'protein', style: 'cartoon', colorScheme: 'sstruc' } },
            { name: 'setDuration', input: { item: 1, duration: 4 } },
            { name: 'setTrajectory', input: { clip: 1, play: true, fit: true } },
            { name: 'addClip', input: { duration: 4, copy: true } },
            { name: 'addTransition', input: { from: 1, duration: 1 } }
        ])
        await fitWindow()
        await sleep(2000)
        await cursorAt(1)
        if(wanted('trajectory-window')) {
            await page.click('.trj-menu button')
            await sleep(1500)
            await shot('trajectory-window')
        }
    })

    // the tours (get-started.md, Tours): their window, a step with its lit target, the same step done
    if(['tours-window', 'tour-step', 'tour-step-done'].some(wanted)) await session('the tours', async () => {
        const state = () => page.evaluate(() => window.biomovies.tour.state())
        const waitFor = async (test, ms) => {
            const end = Date.now() + ms
            while(Date.now() < end) {
                if(test(await state())) return
                await sleep(300)
            }
            throw new Error('the tour did not get there')
        }
        await menu('Help', 'Tours…')
        await sleep(1500)
        await shot('tours-window', '.tr-box', 16)
        await press('Escape')
        await sleep(500)
        // the timeline tour at its second step (Moving around: the ruler lit)
        await page.evaluate(() => window.biomovies.tour.start('timeline'))
        await waitFor(s => s.id === 'timeline' && !s.busy, 120000)
        await fitWindow()
        await sleep(1500)
        await page.evaluate(() => window.biomovies.tour.next())
        await waitFor(s => s.index === 1 && !s.busy, 30000)
        await sleep(1200)
        await shot('tour-step')
        await page.evaluate(() => window.biomovies.tour.showMe())
        await waitFor(s => s.done && !s.busy, 30000)
        await sleep(1000)
        await shot('tour-step-done', '.tour-bubble', 12)
    })
} catch(error) {
    console.error(`failed: ${error.message}`)
    await page?.screenshot({ path: path.join(out, '_failure.png') }).catch(() => {})
    process.exitCode = 1
} finally {
    console.log(`${taken.length} pictures in ${out}`)
}
