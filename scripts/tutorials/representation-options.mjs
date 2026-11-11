// Tutorial 5, "The representation options" (docs/plans/tutorials.md): 1HSG's cards in the right panel. A selection of
// your own, opacity, the styles, the colours, interactions, a card copied to another clip, the sequences.
export default {
    title: 'The representation options',
    subtitle: 'What a clip shows, and how: selections, styles, colours, sequences',
    // 1HSG: the protein as a cartoon by chain, the inhibitor in ball and stick; two clips of 3 s (the second a copy)
    prepare: async (t) => {
        await t.script([
            { name: 'createProject', input: { code: '1HSG' } },
            { name: 'updateRepresentation', input: { clip: 1, representation: 1, selection: 'protein', style: 'cartoon', colorScheme: 'chainid' } },
            { name: 'addRepresentation', input: { clip: 1, selection: 'ligand', style: 'ball+stick' } },
            { name: 'setDuration', input: { item: 1, duration: 3 } },
            { name: 'frameSelection', input: { clip: 1, selection: 'protein' } },
            { name: 'orbit', input: { clip: 1, degrees: 30 } },
            { name: 'addClip', input: { duration: 3, copy: true } },
            { name: 'frameSelection', input: { clip: 2, selection: 'ligand', margin: 8 } }
        ])
        await t.editorReady()
        await t.fitWindow()
        await t.sleep(2500)
    },
    run: async (t) => {
        const { page, sleep } = t
        const card = (n) => page.locator('#controls .block-repr').nth(n)
        const cards = () => page.locator('#controls .block-repr').count()
        const rowKeyframes = async () => {
            const points = await t.keyframes()
            const row = Math.min(...points.map(p => p.row))
            return points.filter(p => p.row === row).sort((a, b) => a.val - b.val)
        }
        const at = (p) => ({ x: p.x, y: p.y })
        const stageBox = async () => {
            const box = await page.locator('#split-stg').boundingBox()
            return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height }
        }
        const aside = async () => { const s = await stageBox(); await t.moveTo({ x: s.x + s.width * 0.38, y: s.y + s.height * 0.38 }, 500) }
        const slide = async (n, fraction) => {
            const slider = card(n).locator('.opacity-slider').first()
            const box = await slider.boundingBox()
            await t.drag(card(n).locator('.opacity-slider .p-slider-handle').first(), { x: box.x + box.width * fraction, y: box.y + box.height / 2 }, 900)
        }

        await t.caption('Each card in the right panel draws a part of the structure')
        let kf = await rowKeyframes()
        await t.click(at(kf[0]), 900)
        await sleep(1500)

        // 1. what it shows
        await t.caption('Selection: what it shows, from a list...')
        await t.click(card(0).locator('.p-dropdown').nth(0), 800)
        await sleep(2200)
        await page.keyboard.press('Escape')
        await sleep(500)
        await t.caption('...or your own: residues, chains, atoms (the ? next to it opens the help)')
        await t.click(page.locator('#controls button:has(.fa-plus)'), 800)
        await sleep(800)
        const mine = (await cards()) - 1
        await t.choose(card(mine).locator('.p-dropdown').nth(0), 'Custom')
        await sleep(500)
        await t.click(card(mine).locator('.text-selection'), 600)
        await t.type('25:A,25:B', 130)
        await page.keyboard.press('Enter')
        await sleep(900)
        await t.choose(card(mine).locator('.p-dropdown').nth(0), 'Spacefill')
        await t.choose(card(mine).locator('.p-dropdown').nth(1), 'Element')
        await sleep(1500)

        // 2. how
        await t.caption('Opacity: see through it')
        await slide(0, 0.45)
        await sleep(1200)
        await slide(0, 1.05)
        await sleep(600)
        await t.caption('The styles: surface, spacefill, licorice, cartoon...')
        for(const style of ['Surface', 'Spacefill', 'Licorice', 'Cartoon']) {
            await t.choose(card(0).locator('.p-dropdown').nth(1), style)
            await sleep(style === 'Cartoon' ? 900 : 2000)
        }
        await t.caption('...and the colours: by hydrophobicity, secondary structure, along the chain...')
        for(const color of ['Hydrophobicity', 'Secondary structure', 'Residue index', 'Chain id']) {
            await t.choose(card(0).locator('.p-dropdown').nth(2), color)
            await sleep(color === 'Chain id' ? 900 : 1900)
        }

        // 3. interactions
        await t.caption('Show interactions: the contacts of a selection, drawn for you')
        await t.click(card(1).locator('.p-inputswitch').last(), 900)
        await sleep(2200)
        await aside()

        // 4. to another clip
        await t.caption('A card to another clip: copy it here...')
        await t.click(card(mine).locator('button:has(.fa-share-from-square)'), 900)
        await sleep(1500)
        await t.caption('...then, in the other clip, paste it with the button next to +')
        kf = await rowKeyframes()
        await t.click(at(kf[kf.length - 1]), 900)
        await sleep(1200)
        await t.click('#controls button:has(.fa-paste)', 900)
        await sleep(1000)
        await t.caption('The card, now in clip 2 too')
        await t.moveTo(card(1), 700)
        await t.wheel(500, 8)
        await sleep(600)
        await t.moveTo(card((await cards()) - 1).locator('.text-selection'), 800)
        await sleep(2200)

        // 5. the sequences
        await t.caption('The sequences: the Sequence button of the tools strip')
        await t.click('#tools button:has(.fa-bars-staggered)', 900)
        await sleep(1500)
        await t.caption('Select a card: its residues are lit in their lane')
        const pasted = (await cards()) - 1
        await t.click(card(pasted).locator('.label-repr').first(), 800)
        await sleep(2000)
        await t.caption('Click a residue to add it, Shift + click another: all of them in between')
        const residue = (n) => page.locator('#sequence-strip .seq-chain[data-chain="A"] .seq-res').nth(n - 1)
        await t.click(residue(27), 900)
        await sleep(900)
        await t.click(residue(30), 900, { shift: true })
        await sleep(1500)
        await t.caption('The card\'s selection is now that list')
        await t.moveTo(card(pasted).locator('.text-selection'), 800)
        await sleep(2500)
        await aside()
        await sleep(1000)

        await t.caption(null)
        await t.title('biomovies tutorial', 'Next: The timeline at a glance', 'biomovies-documentation.readthedocs.io')
        await sleep(3500)
    }
}
