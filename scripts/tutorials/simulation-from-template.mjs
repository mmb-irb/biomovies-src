// Tutorial 3, "A simulation movie from a template" (docs/plans/tutorials.md): the ready-made template Structure and
// trajectory on an MDposit simulation (MD-A00008: 1APQ, 772 atoms, the one its preview was made on, a quick download);
// the movie played, its title written, the trajectory clip's frames and speed in the trajectory window, the clip fitted.
const SELECT_ALL = process.platform === 'darwin' ? 'Meta+A' : 'Control+A'

export default {
    title: 'A simulation movie from a template',
    subtitle: 'A ready-made movie, an MDposit simulation, the trajectory window',
    run: async (t) => {
        const { page, sleep } = t
        const rowKeyframes = async (row) => (await t.keyframes()).filter(p => p.row === row).sort((a, b) => a.val - b.val)
        const at = (p) => ({ x: p.x, y: p.y })
        const play = async (ms) => {
            await t.click('.tml-toolbar button:has(.fa-backward-fast)', 800)
            await sleep(300)
            await t.click('.tml-toolbar button:has(.fa-play)', 600)
            await sleep(ms)
        }

        // 1. the templates
        await t.caption('New project from template: ready-made movies')
        await t.click('#btn-import-template', 900)
        await sleep(1200)
        await t.caption('Structure and trajectory: a whole movie in one go, for a simulation')
        await t.click(page.locator('.tp-item').filter({ hasText: 'Structure and trajectory' }), 800)
        await sleep(4500)
        await t.click(page.locator('.tp-foot button').filter({ hasText: 'Use this template' }), 900)
        await sleep(1000)

        // 2. the simulation
        await t.caption('Any simulation of the MDposit database, by its accession')
        await t.click('#btn-new-mdposit', 900)
        await sleep(500)
        await t.click('.mdp-row input', 500)
        await t.type('MD-A00008', 140)
        await t.click('.mdp-row button[type="submit"]', 600)
        await page.locator('.mdp-details').waitFor({ state: 'visible', timeout: 60000 })
        await sleep(1200)
        await t.caption('200 of its frames, evenly spaced: a small download')
        await t.moveTo('.mdp-estimate', 700)
        await sleep(1800)
        await t.click('.mdp-details button[type="submit"]', 800)
        // the download, the editor and the template's script: done when its notice says it was applied
        await t.fast(8, async () => {
            await t.editorReady()
            await t.fitWindow()
            await page.locator('.p-toast-summary').filter({ hasText: 'applied' }).first().waitFor({ state: 'visible', timeout: 300000 })
            await sleep(1500)
        })

        // 3. the movie
        await t.caption('The template applied: undo goes back to the structure alone')
        await sleep(2500)
        // its notice closed: it covers the edge of the toolbar
        await t.click('.p-toast-icon-close', 700)
        await sleep(600)
        await t.caption('A title, the trajectory while the camera turns, an ending played backwards, a fade')
        await t.moveTo('#split-stg', 700)
        await play(13800)

        // 4. the title
        // the timeline followed the cursor to the end: back to the start
        await t.click('.tml-toolbar button:has(.fa-backward-fast)', 800)
        await sleep(800)
        await t.caption('The texts are placeholders: click the title, write yours')
        let texts = await rowKeyframes(1)
        // its last keyframe (the first is at 0 s, under the cursor)
        await t.click(at(texts[1]), 900)
        await sleep(700)
        const text = page.locator('#controls input[placeholder="Description"]').first()
        // the caption out of the way: there, the title is at the top of the picture
        await t.caption(null)
        await t.click(text, 700)
        await page.keyboard.press(SELECT_ALL)
        await t.type('Complement C1r in motion', 80)
        await page.keyboard.press('Enter')
        await sleep(1200)

        // 5. the trajectory clip
        await t.caption('Clip 2 plays the trajectory: its trajectory window says which frames, and how fast')
        let kf = await rowKeyframes(0)
        await t.click(at(kf[2]), 900)
        await sleep(700)
        await t.click('.trj-menu .collapse-button', 800)
        await sleep(900)
        const head = await page.locator('.trj-head').boundingBox()
        await t.drag({ x: head.x + head.width * 0.3, y: head.y + head.height / 2 }, { x: head.x + head.width * 0.3 - 40, y: head.y + head.height / 2 + 70 }, 900)
        await sleep(600)
        await t.caption('Range: drag a handle to see its frame on the stage')
        const slider = await page.locator('.trj-slider').boundingBox()
        const handles = page.locator('.trj-slider .p-slider-handle')
        await t.drag(handles.nth(0), { x: slider.x + slider.width * 0.2, y: slider.y + slider.height / 2 }, 1400)
        await sleep(600)
        await t.drag(handles.nth(1), { x: slider.x + slider.width * 0.8, y: slider.y + slider.height / 2 }, 1400)
        await sleep(900)
        await t.caption('Step 1: every frame of the range, slower')
        await t.click(page.locator('.trj-stepper').first().locator('.p-inputnumber-button-down'), 800)
        await sleep(1500)
        await t.caption('Too short now for its frames: Fit the clip, moving what follows')
        await t.moveTo('.trj-status', 700)
        await sleep(1500)
        // clip 3 follows it: the clips after it are moved later, which a dialog asks first
        await t.answerDialog('Move and fit', () => t.click(page.locator('.trj-actions button').filter({ hasText: 'Fit the clip' }), 900))
        await sleep(2500)
        await t.click('.trj-close', 700)
        await sleep(600)

        // 6. played again
        await t.caption('The movie, with its title and the new frames')
        kf = await rowKeyframes(0)
        await play(Math.round((kf[kf.length - 1].val - kf[0].val) + 1500))
        await t.caption(null)
        await t.title('biomovies tutorial', 'Next: Ask the assistant', 'biomovies-documentation.readthedocs.io')
        await sleep(3500)
    }
}
