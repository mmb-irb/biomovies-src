// Tutorial 6, "The timeline at a glance" (docs/plans/tutorials.md, editor-timeline.md): a movie of two clips, a
// transition, a fade and a description (made off camera by commands); moving around, selecting, moving and resizing,
// + New, the toolbar.
export default {
    title: 'The timeline at a glance',
    subtitle: 'Moving around, selecting, moving and resizing, the toolbar',
    // clip 1 (0-3 s) the protein turning, a transition, clip 2 (3 s) a close-up of the inhibitor, a fade out; a
    // description over clip 1
    prepare: async (t) => {
        await t.script([
            { name: 'createProject', input: { code: '1HSG' } },
            { name: 'updateRepresentation', input: { clip: 1, representation: 1, selection: 'protein', style: 'cartoon', colorScheme: 'chainid' } },
            { name: 'addRepresentation', input: { clip: 1, selection: 'ligand', style: 'ball+stick' } },
            { name: 'setDuration', input: { item: 1, duration: 3 } },
            { name: 'frameSelection', input: { clip: 1, selection: 'protein' } },
            { name: 'orbit', input: { clip: 1, degrees: 60 } },
            { name: 'addClip', input: { duration: 3, copy: true } },
            { name: 'addTransition', input: { from: 1, duration: 0.5 } },
            { name: 'updateRepresentation', input: { clip: 2, representation: 1, opacity: 0.3 } },
            { name: 'frameSelection', input: { clip: 2, selection: 'ligand', margin: 7 } },
            { name: 'orbit', input: { clip: 2, degrees: 30 } },
            { name: 'addFade', input: { clip: 2, side: 'out', duration: 0.5 } },
            { name: 'addDescription', input: { clip: 1, text: 'HIV-1 protease' } }
        ])
        await t.editorReady()
        await t.fitWindow()
        await t.sleep(2500)
    },
    run: async (t) => {
        const { page, sleep } = t
        const points = async (row) => (await t.keyframes()).filter(p => p.row === row).sort((a, b) => a.val - b.val)
        const near = (list, val) => list.reduce((best, p) => Math.abs(p.val - val) < Math.abs(best.val - val) ? p : best)
        const at = (p) => ({ x: p.x, y: p.y })
        // a point of a row at a time (ms): on its bar
        const onRow = async (row, val) => ({ x: (await t.timelineX(val)).x, y: (await points(row))[0].y })
        const tool = (icon) => `.tml-toolbar button:has(.${icon})`

        // 1. what is there
        await t.caption('The timeline: clips, a transition between them, a fade, and a description')
        for(const [row, val] of [[0, 1500], [0, 3250], [0, 5000], [0, 6750], [1, 1500]]) {
            await t.moveTo(await onRow(row, val), 900)
            await sleep(700)
        }

        // 2. moving around
        await t.caption('Click the ruler to move the cursor: the stage shows that moment')
        await t.click(await t.timelineX(2000), 900)
        await sleep(1000)
        await t.click(await t.timelineX(3500), 900)
        await sleep(1200)
        await t.caption('Play and pause (Shift + P)')
        await t.click(tool('fa-play'), 800)
        await sleep(1800)
        await t.click(tool('fa-pause'), 600)
        await sleep(800)
        await t.caption('Zoom: Ctrl + scroll over the timeline, or pinch a trackpad')
        await t.moveTo(await onRow(0, 3250), 800)
        await t.badge('Ctrl + scroll', 'key', 2400)
        await page.keyboard.down('Control')
        await t.wheel(-520, 13)
        await page.keyboard.up('Control')
        await sleep(1500)
        await t.caption('Reset timeline: the whole movie again, the cursor at the start')
        await t.click(tool('fa-rotate-right'), 900)
        await sleep(1500)

        // 3. selecting
        await t.caption('Click a keyframe to select it; Shift + click adds another')
        let kf = await points(0)
        await t.click(at(kf[0]), 900)
        await sleep(700)
        await t.click(at(near(kf, 3000)), 800, { shift: true })
        await sleep(1200)
        await t.caption('Double-click an item: all of it selected')
        await t.click(await onRow(0, 5000), 900, { double: true })
        await sleep(1500)

        // 4. moving and resizing
        await t.caption('Drag a keyframe to make an item longer or shorter')
        let text = await points(1)
        await t.drag(at(text[text.length - 1]), { x: (await t.timelineX(4500)).x, y: text[0].y }, 1200)
        await sleep(900)
        await t.caption('Drag a selected item to move it')
        await t.click(await onRow(1, 2000), 900, { double: true })
        await sleep(500)
        // not where the double click took the cursor (a drag there moves the cursor)
        const from = await onRow(1, 2700)
        await t.drag(from, { x: (await t.timelineX(3000)).x, y: from.y }, 1200)
        await sleep(1200)

        // 5. + New
        await t.caption('+ New: clips, clones, transitions, fades, descriptions, next to what is selected')
        await t.click('.btn-new .p-splitbutton-menubutton', 900)
        await sleep(2800)
        await page.keyboard.press('Escape')
        await sleep(600)

        // 6. the toolbar
        await t.caption('Split: double-click a clip where it must be cut, then the scissors')
        // a double click selects the clip and takes the cursor there
        await t.click(await onRow(0, 5000), 900, { double: true })
        await sleep(700)
        await t.click(tool('fa-scissors'), 900)
        await sleep(1500)
        await t.caption('Remove: select an item, double-click the bin')
        await t.click(await onRow(1, 3500), 900, { double: true })
        await sleep(500)
        await t.click(tool('fa-trash-can'), 900, { double: true })
        await sleep(1500)
        await t.caption('Edit > Undo, one step at a time: the description...')
        await t.menu('Edit', 'Undo')
        await sleep(1800)
        // the cursor elsewhere: a first press takes it to the change, the next one undoes it
        await t.caption('...then the split: a first press takes the cursor to it, the next one undoes it')
        await t.menu('Edit', 'Undo')
        await sleep(1800)
        await t.menu('Edit', 'Undo')
        await sleep(2000)
        // the cameras of several keyframes
        await t.caption('Align: the last keyframe of the close-up, Shift + click the first of the movie...')
        kf = await points(0)
        await t.click(at(near(kf, 6500)), 900)
        await sleep(1200)
        await t.click(at(kf[0]), 800, { shift: true })
        await sleep(800)
        await t.caption('...Align with the first: both get the camera of the first (also: with the last, with the cursor\'s)')
        await t.click(page.locator(tool('fa-layer-group')).first(), 900)
        await sleep(2500)
        await t.caption('The player: first frame, a frame back, play, a frame on, last frame')
        for(const icon of ['fa-backward-fast', 'fa-forward-step', 'fa-forward-step', 'fa-backward-step', 'fa-forward-fast']) {
            await t.click(tool(icon), 600)
            await sleep(500)
        }
        await t.click(tool('fa-backward-fast'), 600)
        await sleep(300)
        await t.click(tool('fa-play'), 600)
        await sleep(7800)

        await t.caption(null)
        await t.title('biomovies tutorials', 'More in the documentation', 'biomovies-documentation.readthedocs.io')
        await sleep(3500)
    }
}
