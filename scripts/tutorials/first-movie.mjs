// Tutorial 1, "Your first movie" (docs/plans/tutorials.md): the Getting started walkthrough, cut short. 1HSG from its
// code; the clip made longer, its representations, the camera at its two keyframes; a copy after it as a close-up of
// the inhibitor, the protein faded; a transition between them, a fade out; played; exported.
export default {
    title: 'Your first movie',
    subtitle: 'A structure, two clips, a transition and a video',
    run: async (t) => {
        const { page, sleep } = t
        const card = (n) => page.locator('#controls .block-repr').nth(n)
        const stageBox = async () => {
            const box = await page.locator('#split-stg').boundingBox()
            return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height }
        }
        // the structure's row of the timeline (its first row), and its keyframes in time order
        let row = null
        const rowKeyframes = async () => {
            const points = await t.keyframes()
            if(row === null) row = Math.min(...points.map(p => p.row))
            return points.filter(p => p.row === row).sort((a, b) => a.val - b.val)
        }
        const at = (p) => ({ x: p.x, y: p.y })
        // the pointer off the structure (Mol* lights what is under it)
        const aside = async () => { const s = await stageBox(); await t.moveTo({ x: s.x + s.width * 0.38, y: s.y + s.height * 0.38 }, 500) }
        const newItem = async (label) => {
            await t.click('.btn-new .p-splitbutton-menubutton', 700)
            await sleep(400)
            await t.click(page.locator('.p-menuitem-link').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }), 500)
            await sleep(700)
        }

        // 1. the structure
        await t.caption('Start from a PDB code: New project from structure code')
        await t.click('#btn-new-code', 900)
        await sleep(400)
        await t.click('.ss-code input', 500)
        await t.type('1HSG', 160)
        await sleep(300)
        await t.click('.ss-code button[type="submit"]', 600)
        await t.fast(8, async () => {
            await t.editorReady()
            await t.fitWindow()
            await sleep(1500)
        })
        await t.caption('One clip of 1 second, every atom in ball and stick')
        await t.moveTo('#split-stg', 800)
        await sleep(1300)

        // 2. a longer clip
        await t.caption('Drag the last keyframe of the clip to make it longer')
        let kf = await rowKeyframes()
        const unit = kf[1].val - kf[0].val
        const fourSeconds = await t.timelineX(kf[0].val + unit * 4)
        await t.drag(at(kf[1]), { x: fourSeconds.x, y: kf[1].y }, 1300)
        await sleep(500)

        // 3. what it shows
        await t.caption('The right panel: what the clip shows')
        await t.choose(card(0).locator('.p-dropdown').nth(0), 'Protein')
        await t.choose(card(0).locator('.p-dropdown').nth(1), 'Cartoon')
        await t.choose(card(0).locator('.p-dropdown').nth(2), 'Chain id')
        await sleep(500)
        await t.caption('+ adds a representation: here, the inhibitor')
        await t.click(page.locator('#controls button:has(.fa-plus)'), 800)
        await sleep(800)
        let cards = await page.locator('#controls .block-repr').count()
        await t.choose(card(cards - 1).locator('.p-dropdown').nth(0), 'Ligand')
        await sleep(800)

        // 4. the camera
        await t.caption('Click the first keyframe, then turn and zoom: the view the clip starts with')
        kf = await rowKeyframes()
        await t.click(at(kf[0]), 900)
        await sleep(400)
        let stage = await stageBox()
        await t.drag({ x: stage.x - 120, y: stage.y + 20 }, { x: stage.x + 60, y: stage.y - 30 }, 1400)
        await t.moveTo({ x: stage.x, y: stage.y }, 500)
        await t.wheel(-24, 3)
        await aside()
        await sleep(600)
        await t.caption('The last keyframe: where the camera ends, here a quarter of a turn further')
        kf = await rowKeyframes()
        await t.click(at(kf[kf.length - 1]), 900)
        await sleep(400)
        await t.drag({ x: stage.x - 150, y: stage.y }, { x: stage.x + 150, y: stage.y }, 1600)
        await aside()
        await sleep(600)
        await t.caption('Play: the camera goes from one view to the other')
        await t.click('.tml-toolbar button:has(.fa-backward-fast)', 900)
        await sleep(300)
        await t.click('.tml-toolbar button:has(.fa-play)', 600)
        await sleep(4700)

        // 5. a close-up after it
        await t.caption('Double-click the clip to select it, then + New > Cloned Clip After')
        kf = await rowKeyframes()
        await t.click({ x: (kf[0].x + kf[1].x) / 2, y: kf[0].y }, 900, { double: true })
        await sleep(500)
        await newItem('Cloned Clip After')
        await sleep(600)
        await t.caption('The copy comes selected: drag it a little to the right, to leave room for a transition')
        kf = await rowKeyframes()
        const second = kf.slice(-2)
        const gap = (await t.timelineX(second[0].val + unit * 0.5)).x - second[0].x
        const middle = { x: (second[0].x + second[1].x) / 2, y: second[0].y }
        await t.drag(middle, { x: middle.x + gap, y: middle.y }, 1000)
        await sleep(600)

        await t.caption('Its first keyframe: the bullseye of the inhibitor card frames it')
        kf = await rowKeyframes()
        const clip2 = kf.slice(-2)
        await t.click(at(clip2[0]), 900)
        await sleep(600)
        cards = await page.locator('#controls .block-repr').count()
        await t.click(card(cards - 1).locator('button:has(.fa-bullseye)'), 900)
        await sleep(1200)
        await t.caption('Its last keyframe: framed too, from another side')
        await t.click(at(clip2[1]), 900)
        await sleep(600)
        await t.click(card(cards - 1).locator('button:has(.fa-bullseye)'), 900)
        await sleep(800)
        stage = await stageBox()
        await t.drag({ x: stage.x - 100, y: stage.y }, { x: stage.x + 100, y: stage.y - 20 }, 1300)
        await aside()
        await sleep(500)
        await t.caption('The protein faded, so that the inhibitor stands out')
        const slider = card(0).locator('.opacity-slider').first()
        const box = await slider.boundingBox()
        const handle = card(0).locator('.opacity-slider .p-slider-handle').first()
        await t.drag(handle, { x: box.x + box.width * 0.3, y: box.y + box.height / 2 }, 1000)
        await sleep(900)

        // 6. a transition and a fade
        await t.caption('Click the last keyframe of clip 1, Shift+click the first of clip 2: + New > Transition')
        kf = await rowKeyframes()
        await t.click(at(kf[1]), 900)
        await sleep(300)
        await t.click(at(kf[2]), 700, { shift: true })
        await sleep(400)
        await newItem('Transition')
        await sleep(800)
        await t.caption('The last keyframe of clip 2: + New > Fade Out')
        kf = await rowKeyframes()
        await t.click(at(kf[kf.length - 1]), 900)
        await sleep(400)
        await newItem('Fade Out')
        await sleep(800)

        // 7. the movie
        await t.caption('The movie')
        await t.click('.tml-toolbar button:has(.fa-backward-fast)', 900)
        await sleep(300)
        await t.click('.tml-toolbar button:has(.fa-play)', 700)
        await sleep(9800)

        // 8. the video
        await t.caption('Create Video > New Movie: up to 4K, in 3D, or an animated GIF')
        await t.menu('Create Video', 'New Movie')
        await sleep(1200)
        await t.click('.exp-box button[type="submit"]', 900)
        await t.fast(6, async () => {
            await page.locator('.exp-box button', { hasText: 'Save' }).first().waitFor({ state: 'visible', timeout: 300000 })
            await sleep(800)
        })
        await t.caption('Done: watch it here, then Save…')
        await sleep(4500)
        await t.caption(null)
        await t.title('biomovies tutorial', 'Next: Point at what matters', 'biomovies-documentation.readthedocs.io')
        await sleep(3500)
    }
}
