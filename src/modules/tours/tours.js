// The tours (roadmap item 48): one per video tutorial, played inside the app by tourEngine.js. A tour starts from the
// start screen; `prepare(files)`, when it has one, gives the commands that make its project from the files shipped
// with the app (main-process/tours.js: 1HSG, the TRA000005 simulation). Its steps, in order:
// - `target()`: what is lit (an element, a box { left, top, width, height }, or null: the bubble in the middle);
// - `title`, `text` (the bubble's), `menu` (a menu path to name, native menus cannot be lit);
// - `begin(base)`: what the step starts from, kept in `base`; `done(base)`: whether the user did it (asked a few times a
//   second; then ticked, it waits for the bubble's Next); none: just the bubble's Next;
// - `showMe(base)`: biomovies does it (clicks, drags, commands), for a user who would rather watch.
// The tours not written yet are listed with their video only (`steps` absent).
import { KEYS } from '@/modules/common/shortcutKeys'
import { tl, visible, keyframeBox, keyframeAt, rulerBox, rulerPoint, barBox, clips, descriptions, itemCount, sleep, clickAt, dragFrom, press, menu } from '@/modules/tours/tourHelpers'

const DOCS = 'https://biomovies-documentation.readthedocs.io/en/latest/'
const toolButton = (icon) => visible(`.tml-toolbar button:has(.${icon})`)

// whether the timeline played and is paused again (a step's base keeps what it saw)
const playedAndPaused = async (base) => {
    const { isTimelinePlaying } = await import('@/modules/timeline/useTimeline')
    if(isTimelinePlaying()) base.played = true
    return !!base.played && !isTimelinePlaying()
}
// Show me: play, then pause; what it saw playing noted in the step's base (its checks wait while Show me runs)
const playAndPause = async (base, ms) => {
    const { isTimelinePlaying } = await import('@/modules/timeline/useTimeline')
    toolButton('fa-play')?.click()
    await sleep(500)
    if(isTimelinePlaying()) base.played = true
    await sleep(ms)
    toolButton('fa-pause')?.click()
    await sleep(300)
}
const run = async (name, input) => (await import('@/modules/commands/runner')).runCommand(name, input)

const timelineTour = {
    id: 'timeline',
    title: 'The timeline at a glance',
    summary: 'Moving around, playing, zooming, selecting, making an item longer, adding one, undoing.',
    minutes: 3,
    video: 'https://youtu.be/FzyCwpzh73k',
    docs: `${DOCS}editor-timeline.html`,
    prepare: (files) => [
        { name: 'createProject', input: { file: files.structure } },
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
    ],
    steps: [
        {
            title: 'The timeline',
            text: 'The movie, from left to right. The top row holds the structure\'s clips: two here, a transition between them and a fade at the end. The row below holds the descriptions, the texts over the movie.',
            target: () => visible('#tml-content')
        },
        {
            title: 'Moving around',
            text: 'Click the ruler, along the top, to move the cursor: the stage shows that moment of the movie.',
            target: rulerBox,
            begin: (base) => { base.time = tl()?.getTime() ?? 0 },
            done: (base) => Math.abs((tl()?.getTime() ?? base.time) - base.time) >= 40,
            showMe: (base) => clickAt(rulerPoint(base.time < 2000 ? 2500 : 1000))
        },
        {
            title: 'Playing',
            text: 'Play the movie (Shift + P), then pause it with the same button.',
            target: () => toolButton('fa-play') || toolButton('fa-pause'),
            done: playedAndPaused,
            showMe: (base) => playAndPause(base, 2000)
        },
        {
            title: 'Zooming',
            text: `Zoom in and out: ${KEYS.ctrl} + scroll over the timeline, or pinch a trackpad. Reset timeline, the round arrow in the toolbar, shows the whole movie again.`,
            target: () => visible('#tml-content'),
            begin: (base) => { base.zoom = tl()?.getZoom() ?? 1 },
            done: (base) => Math.abs((tl()?.getZoom() ?? base.zoom) - base.zoom) > base.zoom * 0.05,
            showMe: async (base) => {
                const { zoomTimelineTo } = await import('@/modules/timeline/timelineZoom')
                const timeline = tl()
                if(timeline) zoomTimelineTo(timeline, base.zoom * 1.8, (timeline._canvas?.clientWidth || 600) / 3)
                await sleep(300)
            }
        },
        {
            title: 'Selecting',
            text: 'Click a keyframe, here the start of the close-up: the right panel shows that clip\'s representations, and the stage its camera.',
            target: () => keyframeBox(0, clips()[1]?.start ?? 0),
            done: () => (tl()?.getSelectedKeyframes().length ?? 0) >= 1,
            showMe: () => clickAt(keyframeAt(0, clips()[1]?.start ?? 0))
        },
        {
            title: 'Selecting several',
            text: 'Shift + click another keyframe, here the movie\'s first: both are selected, to move them together or align their cameras.',
            target: () => keyframeBox(0, 0),
            done: () => (tl()?.getSelectedKeyframes().length ?? 0) >= 2,
            showMe: () => clickAt(keyframeAt(0, 0), { shift: true })
        },
        {
            title: 'Longer or shorter',
            text: 'Drag a keyframe to make an item longer or shorter: drag the end of the description, on the row below, to the right.',
            target: () => keyframeBox(1, descriptions()[0]?.end ?? 0),
            // a single keyframe dragged: the selection of the step before cleared, as a click on the ruler does
            begin: async (base) => {
                const text = descriptions()[0]
                base.end = text ? text.end : 0
                await clickAt(rulerPoint(text ? text.start + 200 : 200))
            },
            done: (base) => (descriptions()[0]?.end ?? base.end) > base.end + 100,
            showMe: async () => {
                const from = keyframeAt(1, descriptions()[0]?.end ?? 0)
                await dragFrom(from, from && { x: from.x + 60, y: from.y })
            }
        },
        {
            title: 'Adding',
            text: '+ New adds to the movie: a clip, a copy of one, a transition, a fade, a description. Add one.',
            target: () => visible('.btn-new'),
            begin: (base) => { base.count = itemCount() },
            done: (base) => itemCount() > base.count,
            showMe: () => run('addClip', { duration: 2 })
        },
        {
            title: 'Undoing',
            text: `Edit > Undo (${KEYS.ctrl}Z) takes changes back, one at a time, and Edit > Redo puts them back. When the cursor is elsewhere, the first Undo takes it to the change.`,
            menu: ['Edit', 'Undo'],
            target: () => null,
            begin: async (base) => { base.count = itemCount() },
            done: (base) => itemCount() < base.count,
            showMe: async (base) => {
                // a first Undo may only take the cursor to the change (roadmap: undo and the cursor, option A)
                for(let i = 0; i < 3 && itemCount() >= base.count; i++) {
                    await menu('Edit', 'Undo')
                    await sleep(700)
                }
            }
        },
        {
            title: 'That is the timeline',
            text: 'The video shows more: splitting and joining items, removing them, aligning cameras, the toolbar\'s buttons.',
            target: () => null,
            last: true
        }
    ]
}

const templatesTour = {
    id: 'templates',
    title: 'A simulation movie from a template',
    summary: 'A ready-made movie applied to a simulation: its title, its trajectory, playing it.',
    minutes: 3,
    video: 'https://youtu.be/v7sYMJRjmrQ',
    docs: `${DOCS}templates.html`,
    steps: [
        {
            title: 'Templates',
            text: 'New project from template: ready-made movies, made for a structure of yours.',
            // the templates window when it is open (come back with Back), else the start screen's item
            target: () => visible('.tp-box') || visible('#btn-import-template'),
            done: async () => (await import('@/modules/templates/templateWindow')).templateWindow.visible || !!visible('.ss-col-template'),
            showMe: () => press('#btn-import-template')
        },
        {
            title: 'Structure and trajectory',
            text: 'Choose Structure and trajectory: a whole movie for a simulation, a title, the trajectory while the camera turns, an ending, a fade. Its preview plays on the right. Then Use this template.',
            target: () => visible('.tp-list .tp-item', 'Structure and trajectory') || visible('.tp-box'),
            done: () => !!visible('.ss-col-template'),
            showMe: async () => {
                await press('.tp-list .tp-item', 'Structure and trajectory')
                await sleep(500)
                await press('.tp-box button', 'Use this template')
            }
        },
        {
            title: 'Its structure and trajectory',
            text: 'Now the structure and its trajectory: files on your computer, or a simulation from MDposit. For this tour, press Show me: it uses a small simulation that comes with biomovies.',
            target: () => visible('#btn-template-files'),
            done: () => clips().length >= 2 && descriptions().length >= 1,
            showMe: () => window.ipcRenderer.invoke('template-source', { kind: 'files', tour: true })
        },
        {
            title: 'A whole movie',
            text: 'The template made the movie: a title, the trajectory played while the camera turns, the ending played backwards, a fade. Undo takes it back to the structure alone.',
            target: () => visible('#tml-content')
        },
        {
            title: 'Your texts',
            text: 'Its texts are placeholders: click the title\'s keyframe on the descriptions\' row, then write yours in the right panel.',
            target: () => keyframeBox(1, descriptions()[0]?.start ?? 0),
            // the timeline taken to the title (the template left it at the movie's end, the title's keyframe off screen)
            begin: async (base) => {
                const title = descriptions()[0]
                base.text = title?.props?.text ?? ''
                if(title) await (await import('@/modules/commands/context')).refreshMoment(title.start)
            },
            done: (base) => (descriptions()[0]?.props?.text ?? base.text) !== base.text,
            showMe: () => run('updateDescription', { description: 1, text: 'My simulation' })
        },
        {
            title: 'The trajectory',
            text: 'Clip 2 plays the trajectory. Click its first keyframe, then open its trajectory settings: the button next to Play trajectory for this clip, in the right panel.',
            target: () => barBox(0, clips()[1]?.start ?? 0, clips()[1]?.end ?? 0),
            done: async () => (await import('@/modules/timeline/trajectoryWindow')).trajectoryWindow.open,
            showMe: async () => {
                await clickAt(keyframeAt(0, clips()[1]?.start ?? 0))
                await sleep(800)
                if(!await press('.trj-menu button')) (await import('@/modules/timeline/trajectoryWindow')).openTrajectoryWindow()
            }
        },
        {
            title: 'Which frames, how fast',
            text: 'Which frames the clip plays, and how fast: drag the range\'s handles, or change the step. Too short a clip for its frames? Fit the clip.',
            target: () => visible('.trj-window'),
            begin: async (base) => { base.trajectory = JSON.stringify(await trajectoryOf(2)) },
            done: async (base) => JSON.stringify(await trajectoryOf(2)) !== base.trajectory,
            showMe: () => run('setTrajectory', { clip: 2, step: 2 })
        },
        {
            title: 'Playing',
            text: 'Play the movie, then pause it.',
            target: () => toolButton('fa-play') || toolButton('fa-pause'),
            done: playedAndPaused,
            showMe: (base) => playAndPause(base, 3000)
        },
        {
            title: 'That is a template',
            text: 'The video also shows a simulation from MDposit and fitting a clip to its frames. Templates of your own: Project > Export Project As Template.',
            target: () => null,
            last: true
        }
    ]
}

// how clip `n` plays the trajectory now (describeTimeline's)
const trajectoryOf = async (n) => {
    const outcome = await run('describeTimeline', {})
    return outcome.ok ? outcome.result.structures?.[0]?.clips?.[n - 1]?.trajectory ?? null : null
}

// the six, in the videos' order; those without steps are not written yet (their video only)
export const TOURS = [
    { id: 'first-movie', title: 'Your first movie', summary: 'A structure, two clips, a transition, a video.', video: 'https://youtu.be/xTcXmQOIebw', docs: `${DOCS}get-started.html` },
    { id: 'point', title: 'Point at what matters', summary: 'Residues around a ligand, interactions, labels, distances, texts.', video: 'https://youtu.be/kFp-J5Ems3M', docs: `${DOCS}editor-stage.html` },
    templatesTour,
    { id: 'assistant', title: 'Ask the assistant', summary: 'A movie from a request in your words.', video: 'https://youtu.be/xLoqBcUJVDI', docs: `${DOCS}ai-assistants.html` },
    { id: 'representations', title: 'The representation options', summary: 'Selections, styles, colours, sequences.', video: 'https://youtu.be/3frD4YCwcus', docs: `${DOCS}representations.html` },
    timelineTour
]

export const tourById = (id) => TOURS.find(tour => tour.id === id && tour.steps) || null
