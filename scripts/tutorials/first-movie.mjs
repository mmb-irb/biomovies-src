// Tutorial 1, "Your first movie" (docs/plans/tutorials.md): for now its opening only, the sample of how the
// tutorials look (2026-11-10): 1HSG from its code, the clip made longer, its representation, a second one, the first
// keyframe's view.
export default {
    title: 'Your first movie',
    subtitle: 'A structure, its representations and the camera',
    run: async (t) => {
        const { page, sleep } = t
        await t.caption('Start from a PDB code: New project from structure code')
        await t.click('#btn-new-code', 900)
        await sleep(500)
        await t.click('.ss-code input', 500)
        await t.type('1HSG', 160)
        await sleep(400)
        await t.click('.ss-code button[type="submit"]', 600)
        await t.fast(8, async () => {
            await t.editorReady()
            await t.fitWindow()
            await sleep(1500)
        })

        await t.caption('One clip of 1 second, every atom in ball and stick')
        await t.moveTo('#split-stg', 800)
        await sleep(1400)

        await t.caption('Drag the last keyframe of the clip to make it longer')
        const points = await t.keyframes()
        const firstRow = Math.min(...points.map(p => p.row))
        const clip = points.filter(p => p.row === firstRow).sort((a, b) => a.val - b.val)
        const first = clip[0]
        const last = clip[clip.length - 1]
        const fiveSeconds = await t.timelineX(first.val + (last.val - first.val) * 5)
        await t.drag({ x: last.x, y: last.y }, { x: fiveSeconds.x, y: last.y }, 1300)
        await sleep(600)

        await t.caption('The right panel: what the clip shows')
        const card = (n) => page.locator('#controls .block-repr').nth(n)
        await t.choose(card(0).locator('.p-dropdown').nth(0), 'Protein')
        await t.choose(card(0).locator('.p-dropdown').nth(1), 'Cartoon')
        await sleep(700)

        await t.caption('+ adds a representation: here, the inhibitor')
        await t.click(page.locator('#controls button:has(.fa-plus)'), 800)
        await sleep(900)
        const cards = await page.locator('#controls .block-repr').count()
        await t.choose(card(cards - 1).locator('.p-dropdown').nth(0), 'Ligand')
        await sleep(900)

        await t.caption('The first keyframe: turn the structure to the view the clip starts with')
        const again = (await t.keyframes()).filter(p => p.row === firstRow).sort((a, b) => a.val - b.val)
        await t.click({ x: again[0].x, y: again[0].y }, 900)
        await sleep(500)
        const stage = await page.locator('#split-stg').boundingBox()
        const cx = stage.x + stage.width / 2
        const cy = stage.y + stage.height / 2
        await t.drag({ x: cx - 120, y: cy }, { x: cx + 160, y: cy + 40 }, 1800)
        await sleep(1500)
    }
}
