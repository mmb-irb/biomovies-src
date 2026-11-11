// Tutorial 2, "Point at what matters" (docs/plans/tutorials.md): from tutorial 1's movie (built off camera by
// commands), the close-up made clearer: the residues around the inhibitor, its interactions, a label, a distance, a
// description over the clip; then only the close-up exported as a GIF.
const SELECT_ALL = process.platform === 'darwin' ? 'Meta+A' : 'Control+A'

export default {
    title: 'Point at what matters',
    subtitle: 'Residues around a ligand, interactions, labels, distances and texts',
    // tutorial 1's movie: a 4 s overview of the protein turning, a transition, a 4 s close-up of the inhibitor with
    // the protein faded, a fade out
    prepare: async (t) => {
        await t.script([
            { name: 'createProject', input: { code: '1HSG' } },
            { name: 'updateRepresentation', input: { clip: 1, representation: 1, selection: 'protein', style: 'cartoon', colorScheme: 'chainid' } },
            { name: 'addRepresentation', input: { clip: 1, selection: 'ligand', style: 'ball+stick' } },
            { name: 'setDuration', input: { item: 1, duration: 4 } },
            { name: 'frameSelection', input: { clip: 1, selection: 'protein' } },
            { name: 'orbit', input: { clip: 1, degrees: 90 } },
            { name: 'addClip', input: { duration: 4, copy: true } },
            { name: 'addTransition', input: { from: 1, duration: 0.5 } },
            { name: 'updateRepresentation', input: { clip: 2, representation: 1, opacity: 0.3 } },
            { name: 'frameSelection', input: { clip: 2, selection: 'ligand', margin: 7 } },
            { name: 'orbit', input: { clip: 2, degrees: 40 } },
            { name: 'addFade', input: { clip: 2, side: 'out', duration: 0.5 } }
        ])
        await t.editorReady()
        await t.fitWindow()
        await t.sleep(2500)
    },
    run: async (t) => {
        const { page, sleep } = t
        const card = (n) => page.locator('#controls .block-repr').nth(n)
        const cards = () => page.locator('#controls .block-repr').count()
        const stageBox = async () => {
            const box = await page.locator('#split-stg').boundingBox()
            return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height }
        }
        const aside = async () => { const s = await stageBox(); await t.moveTo({ x: s.x + s.width * 0.38, y: s.y + s.height * 0.38 }, 500) }
        // the keyframes of a row (0: the structure, 1: the descriptions), in time order; the one nearest a time (ms)
        const rowKeyframes = async (row) => (await t.keyframes()).filter(p => p.row === row).sort((a, b) => a.val - b.val)
        const nearest = (points, val) => points.reduce((best, p) => Math.abs(p.val - val) < Math.abs(best.val - val) ? p : best)
        const at = (p) => ({ x: p.x, y: p.y })
        const newItem = async (label) => {
            await t.click('.btn-new .p-splitbutton-menubutton', 700)
            await sleep(400)
            await t.click(page.locator('.p-menuitem-link').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }), 500)
            await sleep(700)
        }

        await t.caption('The movie from tutorial 1: an overview, then a close-up of the inhibitor')
        await t.moveTo('#split-stg', 800)
        await sleep(2200)

        // the close-up, at its last keyframe
        await t.caption('Click the last keyframe of the close-up: the panel shows what it draws')
        let kf = await rowKeyframes(0)
        await t.click(at(nearest(kf, 8500)), 900)
        await sleep(1200)

        // the residues around the inhibitor
        await t.caption('+ and Custom: a selection of your own, here the inhibitor ("ligand")')
        await t.click(page.locator('#controls button:has(.fa-plus)'), 800)
        await sleep(800)
        let last = (await cards()) - 1
        await t.choose(card(last).locator('.p-dropdown').nth(0), 'Custom')
        await sleep(500)
        await t.click(card(last).locator('.text-selection'), 600)
        await t.type('ligand', 120)
        await page.keyboard.press('Enter')
        await sleep(800)
        await t.caption('The bullseye next to it: everything within a distance of it, whole residues')
        await t.click(card(last).locator('.switch-sel').last(), 800)
        await sleep(900)
        await t.click(card(last).locator('.p-inputswitch').first(), 700)
        await sleep(500)
        // the distance from 10 Å (its default) to 5 Å: the slider goes from 1 to 50
        const distance = card(last).locator('.opacity-slider').first()
        const range = await distance.boundingBox()
        await t.drag(card(last).locator('.opacity-slider .p-slider-handle').first(), { x: range.x + range.width * (4 / 49), y: range.y + range.height / 2 }, 900)
        await sleep(600)
        await t.choose(card(last).locator('.p-dropdown').nth(0), 'Line')
        await t.choose(card(last).locator('.p-dropdown').nth(1), 'Element')
        await sleep(1200)

        // interactions
        await t.caption('Show interactions on the inhibitor card: hydrogen bonds and other contacts')
        await t.click(card(1).locator('.p-inputswitch').last(), 900)
        await sleep(2200)

        // a label and a distance
        await aside()
        await t.caption('Alt + Shift + click an atom: a label with the name of its residue')
        const asp = await t.atomPoint('25:A.CG')
        await t.click(asp, 900, { alt: true, shift: true })
        await sleep(500)
        await aside()
        await sleep(2200)
        await t.caption('Alt + click two atoms: the distance between them')
        const a = await t.atomPoint('ligand')
        const b = await t.atomPoint('25:B.CG')
        await t.click(a, 900, { alt: true })
        await sleep(400)
        await t.click(b, 900, { alt: true })
        await sleep(1800)
        await aside()

        // a description over the close-up
        await t.caption('+ New > Description: a text over the movie')
        await newItem('Description')
        await sleep(600)
        await t.caption('Drag its keyframes to the close-up\'s times')
        kf = await rowKeyframes(1)
        await t.drag(at(kf[kf.length - 1]), { x: (await t.timelineX(8500)).x, y: kf[0].y }, 1300)
        await sleep(300)
        kf = await rowKeyframes(1)
        await t.drag(at(kf[0]), { x: (await t.timelineX(4500)).x, y: kf[0].y }, 1300)
        await sleep(500)
        await t.caption('Its text, and where it goes on the screen, in the panel')
        kf = await rowKeyframes(1)
        await t.click(at(kf[0]), 700)
        await sleep(600)
        const text = page.locator('#controls input[placeholder="Description"]').first()
        await t.click(text, 700)
        await page.keyboard.press(SELECT_ALL)
        await t.type('Indinavir in the active site', 70)
        await page.keyboard.press('Enter')
        await sleep(1200)

        // played
        await t.caption('The close-up now')
        await t.click(at(nearest(await rowKeyframes(0), 4500)), 800)
        await sleep(300)
        await t.click('.tml-toolbar button:has(.fa-play)', 700)
        await sleep(4600)

        // a GIF of the close-up
        await t.caption('Create Video > New Movie > GIF, only a part: from clip 2 to clip 2')
        await t.menu('Create Video', 'New Movie')
        await sleep(1200)
        await t.click(page.locator('.exp-box button').filter({ hasText: /^\s*GIF\s*$/ }), 800)
        await sleep(500)
        await t.click('.exr-switch .p-inputswitch', 700)
        await sleep(800)
        for(const field of await page.locator('.exr-line input').all()) {
            await t.click(field, 700)
            await page.keyboard.press(SELECT_ALL)
            await t.type('2', 150)
            await page.keyboard.press('Enter')
            await sleep(500)
        }
        await sleep(900)
        await t.click('.exp-box button[type="submit"]', 900)
        await t.fast(6, async () => {
            await page.locator('.exp-box button', { hasText: 'Save' }).first().waitFor({ state: 'visible', timeout: 300000 })
            await sleep(800)
        })
        await t.caption('A GIF for your slides: Save…')
        await sleep(4000)
        await t.caption(null)
        await t.title('biomovies tutorial', 'Next: A simulation movie from a template', 'biomovies-documentation.readthedocs.io')
        await sleep(3500)
    }
}
