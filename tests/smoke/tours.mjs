// The tours played to the end in the packaged app (roadmap item 48; GitHub Actions' building.yaml, after the smoke
// test, and locally): each tour started, every step's Show me pressed and the step seen done (it then waits for
// Next, it does not go on by itself), the steps without a check passed with Next, the last one finished. A tour broken by a change of the
// interface fails here. Native dialogs are answered (Don't Save when a tour closes the project of the one before).
//   node tests/smoke/tours.mjs [out-folder]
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
    let page = null
    for(let i = 0; i < 120 && !page; i++) {
        for(const win of app.windows()) if(await win.$('.ss-dialog').catch(() => null)) page = win
        if(!page) await sleep(500)
    }
    if(!page) throw new Error('no start screen')
    await app.evaluate(({ BrowserWindow, dialog }) => {
        BrowserWindow.getAllWindows().forEach(win => { win.setContentSize(1400, 900); win.center() })
        dialog.showMessageBox = async () => ({ response: 1 })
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
    const ids = await page.evaluate(() => window.biomovies.tour.ids())
    for(const id of ids) {
        await page.evaluate((id) => window.biomovies.tour.start(id), id)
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
} catch (e) {
    report(false, 'the tours', e.message)
} finally {
    kill()
}
console.log(failures.length ? `${failures.length} failed` : 'all the tours played')
process.exit(failures.length ? 1 : 0)
