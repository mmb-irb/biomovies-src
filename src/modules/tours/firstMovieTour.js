// The tour "Your first movie" (roadmap item 48; the video tutorial 1, docs/plans/tutorials.md): from the start screen,
// a structure (1HSG), a longer clip, its representations, the camera, playing, a copy as a close-up of the inhibitor,
// a transition, a fade, the video window. Its project is the one the user makes (no prepare): Show me opens the 1HSG
// shipped with the app (no download).
import { visible, keyframeBox, keyframeAt, rulerPoint, barBox, clips, movieItems, sleep, clickAt, dragFrom, menu, card, cardButton, cameraOf } from '@/modules/tours/tourHelpers'
import { DOCS, run, movie, clipOf, playedAndPaused, playAndPause } from '@/modules/tours/tourCommon'

const clip = (n) => clips()[n - 1] || null
// the inhibitor's card in clip `n` (its index among the cards), when the clip has one
const ligandCard = async (n) => {
    const reps = clipOf(await movie(), n)?.representations || []
    return reps.findIndex(rep => rep.selection === 'ligand')
}

export default {
    id: 'first-movie',
    title: 'Your first movie',
    summary: 'A structure, its representations, the camera, a close-up, a transition, a fade, the video.',
    minutes: 5,
    video: 'https://youtu.be/xTcXmQOIebw',
    docs: `${DOCS}get-started.html`,
    steps: [
        {
            title: 'A structure',
            text: 'New project from structure code: type a PDB code, here 1HSG (the HIV-1 protease and an inhibitor), and Open. Or press Show me: it opens a copy of 1HSG that comes with biomovies.',
            target: () => visible('.ss-code') || visible('#btn-new-code'),
            done: () => clips().length >= 1 && !!visible('#tml-content'),
            showMe: async () => {
                const files = await window.ipcRenderer.invoke('tour-files')
                await run('createProject', { file: files.structure })
            }
        },
        {
            title: 'A longer clip',
            text: 'The project starts with one clip of 1 second. Drag its last keyframe, the diamond at its end, to the right: about 4 seconds.',
            target: () => keyframeBox(0, clip(1)?.end ?? 0),
            begin: (base) => { base.end = clip(1)?.end ?? 0 },
            done: (base) => (clip(1)?.end ?? base.end) > base.end + 200,
            showMe: async () => {
                const from = keyframeAt(0, clip(1)?.end ?? 0)
                const to = rulerPoint(4000)
                await dragFrom(from, from && to && { x: to.x, y: from.y })
                if((clip(1)?.end ?? 0) < 2000) await run('setDuration', { item: 1, duration: 4 })
            }
        },
        {
            title: 'What the clip shows',
            text: 'The right panel: the clip\'s representations, one card each. In this one, choose Protein in Selection, then Cartoon, coloured by Chain id.',
            target: () => card(0),
            done: async () => {
                const rep = clipOf(await movie(), 1)?.representations?.[0]
                return rep?.selection === 'protein' && rep?.style === 'cartoon'
            },
            showMe: () => run('updateRepresentation', { clip: 1, representation: 1, selection: 'protein', style: 'cartoon', colorScheme: 'chainid' })
        },
        {
            title: 'One more',
            text: '+ adds a representation: choose Ligand in its Selection, the inhibitor, drawn in ball and stick.',
            target: () => visible('#controls button:has(.fa-plus)'),
            done: async () => (clipOf(await movie(), 1)?.representations || []).some(rep => rep.selection === 'ligand'),
            showMe: () => run('addRepresentation', { clip: 1, selection: 'ligand', style: 'ball+stick' })
        },
        {
            title: 'The camera',
            text: 'A clip\'s camera goes from the view at its first keyframe to the view at its last. Click the last keyframe, then drag on the stage to turn the structure (scroll to zoom): where the camera ends.',
            target: () => keyframeBox(0, clip(1)?.end ?? 0),
            begin: (base) => { base.camera = cameraOf(1) },
            done: (base) => cameraOf(1) !== base.camera,
            showMe: async () => {
                await clickAt(keyframeAt(0, clip(1)?.end ?? 0))
                await sleep(500)
                await run('orbit', { clip: 1, degrees: 90 })
            }
        },
        {
            title: 'Play it',
            text: 'Back to the start (the player\'s first button), then Play (Shift + P): the camera goes from one view to the other. Then pause it with the same button.',
            target: () => visible('.tml-toolbar button:has(.fa-play)') || visible('.tml-toolbar button:has(.fa-pause)'),
            done: playedAndPaused,
            showMe: (base) => playAndPause(base, 3000)
        },
        {
            title: 'A copy after it',
            text: 'Double-click the clip to select it, then + New > Cloned Clip After: a copy that starts where this one ends.',
            target: () => visible('.btn-new'),
            done: () => clips().length >= 2,
            showMe: () => run('addClip', { copy: true })
        },
        {
            title: 'A close-up',
            text: 'Click the first keyframe of the copy, clip 2, then the bullseye on the inhibitor\'s card: the camera frames it. Its last keyframe too, from another side if you like.',
            target: () => keyframeBox(0, clip(2)?.start ?? 0),
            begin: (base) => { base.camera = cameraOf(2) },
            done: (base) => cameraOf(2) !== base.camera,
            showMe: async (base) => {
                await clickAt(keyframeAt(0, clip(2)?.start ?? 0))
                await sleep(800)
                const index = await ligandCard(2)
                cardButton(index, 'fa-bullseye')?.click()
                await sleep(800)
                if(cameraOf(2) === base.camera) await run('frameSelection', { clip: 2, selection: 'ligand', margin: 7 })
            }
        },
        {
            title: 'The protein faded',
            text: 'Still in clip 2, the protein\'s card: Opacity down to about 30, so that the inhibitor stands out.',
            target: () => card(0),
            done: async () => (clipOf(await movie(), 2)?.representations?.[0]?.opacity ?? 1) < 0.9,
            showMe: () => run('updateRepresentation', { clip: 2, representation: 1, opacity: 0.3 })
        },
        {
            title: 'A transition',
            text: 'Click the last keyframe of clip 1, Shift + click the first of clip 2, then + New > Transition: the camera flies from one clip to the other. No room for it? Drag clip 2 a little to the right first.',
            target: () => barBox(0, clip(1)?.end ?? 0, clip(2)?.start ?? 0),
            done: () => movieItems().transitions.length >= 1,
            showMe: () => run('addTransition', { from: 1, duration: 0.5 })
        },
        {
            title: 'A fade to end',
            text: 'Click the last keyframe of clip 2, then + New > Fade Out.',
            target: () => keyframeBox(0, clip(2)?.end ?? 0),
            done: () => movieItems().fades.length >= 1,
            showMe: () => run('addFade', { clip: 2, side: 'out', duration: 0.5 })
        },
        {
            title: 'The video',
            text: 'Create Video > New Movie: the video window.',
            menu: ['Create Video', 'New Movie'],
            target: () => null,
            done: () => !!visible('.exp-box'),
            showMe: () => menu('Create Video', 'New Movie')
        },
        {
            title: 'That is your first movie',
            text: 'Choose its size (up to 4K), 3D or an animated GIF, then Create video; save it when it is done. Keep the project too: Project > Save Project.',
            target: () => visible('.exp-box'),
            last: true
        }
    ]
}
