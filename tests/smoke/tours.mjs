// The tours played to the end in the packaged app (roadmap item 48; GitHub Actions' building.yaml, after the smoke
// test, and locally): each tour started, every step's Show me pressed and the step seen done (it then waits for
// Next, it does not go on by itself), the steps without a check passed with Next, the last one finished. A tour broken by a change of the
// interface fails here. Native dialogs are answered (Don't Save when a tour closes the project of the one before).
//   node tests/smoke/tours.mjs [out-folder]   (TOURS=first-movie,point: only those)
import { _electron as electron } from 'playwright'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const EXECUTABLES = {
    darwin: `dist_electron/mac-${process.arch}/biomovies.app/Contents/MacOS/biomovies`,
    linux: 'dist_electron/linux-unpacked/biomovies',
    win32: 'dist_electron/win-unpacked/biomovies.exe'
}
const out = path.resolve(process.argv[2] || path.join(root, 'tests', 'smoke', 'out-tours'))
mkdirSync(out, { recursive: true })
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const userData = mkdtempSync(path.join(process.platform === 'win32' ? os.tmpdir() : '/tmp', 'bmtours-'))
writeFileSync(path.join(userData, 'tours.json'), JSON.stringify({ offered: true, done: [] }))
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

let app = null
const kill = () => {
    try { app?.process().kill('SIGKILL') } catch (e) { /* gone */ }
    try { rmSync(userData, { recursive: true, force: true }) } catch (e) { /* in use */ }
}
for(const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGALRM']) process.on(signal, () => { kill(); process.exit(1) })
const failures = []
const report = (ok, what, detail = '') => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `: ${detail}` : ''}`)
    if(!ok) failures.push(what)
}

try {
    app = await electron.launch({
        executablePath: path.join(root, EXECUTABLES[process.platform]),
        args: [`--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
        env,
        timeout: 90000
    })
    // the window showing the start screen; the first page of an app the test driver launched may come without the app's
    // bridge (the driver's doing, as in smoke.mjs: GitHub's Windows machine, its Linux one too; the 0.12.0 run of this
    // test, 2026-11-24): then once more after a reload, as the smoke test does
    const startScreen = async (tries) => {
        for(let i = 0; i < tries; i++) {
            for(const win of app.windows()) if(await win.$('.ss-dialog').catch(() => null)) return win
            await sleep(500)
        }
        return null
    }
    let page = await startScreen(120)
    if(!page) {
        console.log('no start screen on the first load: reloading the window once')
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(win => win.webContents.reload()))
        page = await startScreen(120)
    }
    if(!page) throw new Error('no start screen')
    await app.evaluate(({ BrowserWindow, dialog }) => {
        BrowserWindow.getAllWindows().forEach(win => { win.setContentSize(1400, 900); win.center() })
        // Close Project's and the tours' questions: close without saving
        dialog.showMessageBox = async (...args) => {
            const options = args.find(arg => arg?.buttons) || { buttons: [] }
            const index = options.buttons.findIndex(label => /Don.t Save|Close It/.test(label))
            return { response: index >= 0 ? index : 1 }
        }
        dialog.showErrorBox = () => {}
    })
    const state = () => page.evaluate(() => window.biomovies.tour.state())
    const waitFor = async (test, ms) => {
        const end = Date.now() + ms
        while(Date.now() < end) {
            const s = await state()
            if(test(s)) return s
            await sleep(300)
        }
        return state()
    }
    // an error in the page fails the test (Help > Tours... with a project open: "An object could not be cloned")
    page.on('pageerror', (e) => report(false, 'the page', e.message))
    // TOURS=first-movie,point: only those (all by default)
    const only = (process.env.TOURS || '').split(',').filter(Boolean)
    const all = await page.evaluate(() => window.biomovies.tour.ids())
    const ids = all.filter(id => !only.length || only.includes(id))
    for(const id of ids) {
        if(id === ids[0]) await page.evaluate((id) => window.biomovies.tour.start(id), id)
        else {
            // the next ones as a user starts them: Help > Tours..., the tour's Start, then, when the tour before left its
            // project open, the question (close it, saved or not), noted here (the dialogs wrapped once)
            const projectOpen = await page.evaluate(() => !!document.querySelector('#tml-content') && !document.querySelector('.ss-dialog'))
            await app.evaluate(({ Menu, dialog }) => {
                global.tourQuestions = []
                if(!global.tourAsk) {
                    global.tourAsk = dialog.showMessageBox
                    dialog.showMessageBox = async (...args) => {
                        global.tourQuestions.push((args.find(arg => arg?.message) || {}).message)
                        return global.tourAsk(...args)
                    }
                }
                const help = Menu.getApplicationMenu().items.find(item => item.label === 'Help')
                help.submenu.items.find(item => item.label === 'Tours…').click()
            })
            await sleep(1000)
            const buttons = await page.$$('.tr-item button')
            report(buttons.length >= ids.length, `Help > Tours… ${projectOpen ? 'with a project open' : 'on the start screen'}`, `${buttons.length} tours to start`)
            await page.evaluate((index) => document.querySelectorAll('.tr-item button')[index]?.click(), all.indexOf(id))
            await sleep(1500)
            const asked = await app.evaluate(() => global.tourQuestions)
            if(projectOpen) report(asked.length === 1 && /tour/.test(asked[0]), `${id} asks before closing the project`, asked.join(' | ') || 'nothing asked')
            else report(!asked.length, `${id} starts at once (no project open)`, asked.join(' | ') || 'nothing asked')
        }
        let s = await waitFor(s => s.id === id && !s.busy, 120000)
        if(s.id !== id || s.error) { report(false, `tour ${id} starts`, s.error || 'did not start'); continue }
        report(true, `tour ${id} starts`, `${s.count} steps`)
        for(let i = 0; i < s.count; i++) {
            s = await waitFor(s => s.index === i && !s.busy, 30000)
            const label = `${id} ${i + 1}/${s.count} ${s.title}`
            if(s.index !== i) { report(false, label, `the tour is at step ${s.index + 1}`); break }
            // Back from the third step: the second one again, shown done (its Show me not asked for again), and it stays
            if(i === 2) {
                await page.evaluate(() => window.biomovies.tour.back())
                await sleep(1500)
                const backed = await state()
                report(backed.index === 1 && backed.done, `${id} Back to step 2`, backed.index !== 1 ? `went on to step ${backed.index + 1}` : backed.done ? 'stays there, done' : 'not shown done')
                await page.evaluate(() => window.biomovies.tour.next())
                s = await waitFor(s => s.index === i && !s.busy, 30000)
            }
            // the light glides to the step's target in a quarter of a second
            await sleep(500)
            await page.screenshot({ path: path.join(out, `${id}-${String(i + 1).padStart(2, '0')}.png`) })
            // what the step lights is a box, not a line (the + New button's wrapper is 0 px high)
            const lit = (await state()).box
            if(lit && (lit.width < 8 || lit.height < 8)) report(false, `${label} lit`, `a flat box, ${Math.round(lit.width)} x ${Math.round(lit.height)} px`)
            if(s.last) {
                await page.evaluate(() => window.biomovies.tour.finish())
                s = await waitFor(s => !s.id, 5000)
                report(!s.id, label, 'finished')
                // a video window the tour left open (its last steps point at it) closed, as the user would
                await page.evaluate(() => document.querySelector('.exp-box .fa-xmark')?.click())
                await sleep(500)
                break
            }
            if(s.waits) {
                await page.evaluate(() => window.biomovies.tour.showMe())
                s = await waitFor(s => (s.done && !s.busy) || s.index !== i || !!s.error, 60000)
                // done: ticked, and it waits for Next
                await sleep(1000)
                s = await state()
                const ok = s.index === i && s.done && !s.error
                report(ok, label, s.error || (s.index !== i ? `went on by itself to step ${s.index + 1}` : s.done ? 'Show me: done, waits for Next' : 'Show me: not seen done'))
                if(!ok) break
                await page.screenshot({ path: path.join(out, `${id}-${String(i + 1).padStart(2, '0')}-done.png`) })
                await page.evaluate(() => window.biomovies.tour.next())
                s = await waitFor(s => s.index > i, 5000)
            } else {
                await page.evaluate(() => window.biomovies.tour.next())
                s = await waitFor(s => s.index > i, 5000)
                report(s.index > i, label, 'Next')
            }
        }
    }
    // a tour whose project is closed (Project > Close Project, Cmd/Ctrl+W) ends with it: its bubble not left over the
    // start screen
    const withProject = ids.find(id => id === 'timeline')
    if(withProject) {
        await page.evaluate((id) => window.biomovies.tour.start(id), withProject)
        await waitFor(s => s.id === withProject && !s.busy, 120000)
        await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('close-project').click())
        for(let i = 0; i < 40 && !(await page.$('.ss-dialog').catch(() => null)); i++) await sleep(500)
        await sleep(1500)
        const s = await state()
        report(!s.id, 'a tour ends when its project is closed', s.id ? `still on step ${s.index + 1}` : 'ended')
    }
} catch (e) {
    report(false, 'the tours', e.message)
} finally {
    kill()
}
console.log(failures.length ? `${failures.length} failed` : 'all the tours played')
process.exit(failures.length ? 1 : 0)
