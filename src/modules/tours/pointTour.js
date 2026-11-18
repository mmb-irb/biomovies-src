// The tour "Point at what matters" (roadmap item 48; the video tutorial 2, docs/plans/tutorials.md): from the movie of
// the first tour (made by commands from the 1HSG shipped with the app), the close-up made clearer: the residues around
// the inhibitor, its interactions, a label, a distance, a text; then the video window, for a part of the movie as a GIF.
import { KEYS } from '@/modules/common/shortcutKeys'
import { visible, keyframeBox, keyframeAt, clips, descriptions, clickAt, menu, card, selectedBetween } from '@/modules/tours/tourHelpers'
import { DOCS, run, movie, clipOf, countOf, allReps } from '@/modules/tours/tourCommon'

const clip = (n) => clips()[n - 1] || null
// the inhibitor's own card in clip 2 (not the one around it): its number (1: the first), or 0
const ligandNumber = async () => (clipOf(await movie(), 2)?.representations || []).find(rep => rep.selection === 'ligand' && !rep.within)?.number || 0

export default {
    id: 'point',
    title: 'Point at what matters',
    summary: 'Residues around a ligand, interactions, labels, distances, texts.',
    minutes: 4,
    video: 'https://youtu.be/kFp-J5Ems3M',
    docs: `${DOCS}editor-stage.html`,
    // the first tour's movie: an overview of the protein, a transition, a close-up of the inhibitor, a fade
    prepare: (files) => [
        { name: 'createProject', input: { file: files.structure } },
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
    ],
    steps: [
        {
            title: 'The movie',
            text: 'The movie of the first tour: an overview of the HIV-1 protease, a transition, then a close-up of its inhibitor with the protein faded. This tour makes the close-up clearer.',
            target: () => visible('#tml-content')
        },
        {
            title: 'The close-up',
            text: 'Click the last keyframe of clip 2, the close-up: the stage shows it, and the right panel its cards.',
            target: () => keyframeBox(0, clip(2)?.end ?? 0),
            // a keyframe at either edge of clip 2: its last one overlaps the fade's first, its first the transition's last,
            // and a click there may pick the other one (it shows clip 2 all the same)
            done: () => !!clip(2) && selectedBetween(clip(2).start - 100, clip(2).end + 100),
            showMe: () => clickAt(keyframeAt(0, clip(2)?.end ?? 0))
        },
        {
            title: 'The residues around it',
            text: '+ adds a card. In its Selection choose Custom and type ligand, then press the round button next to it: everything within a distance of the inhibitor (5 Å, whole residues). Line, coloured by Element, reads well.',
            target: () => visible('#controls button:has(.fa-plus)'),
            done: async () => (await allReps()).some(rep => rep.within),
            showMe: () => run('addRepresentation', { clip: 2, selection: 'ligand', within: { distance: 5, wholeResidues: true }, style: 'line', colorScheme: 'element' })
        },
        {
            title: 'Its interactions',
            text: 'On the inhibitor\'s card, Show interactions: hydrogen bonds and other contacts, drawn for you.',
            target: () => card(1),
            done: async () => (await allReps()).some(rep => rep.interactions),
            showMe: async () => {
                const number = await ligandNumber()
                if(number) await run('updateRepresentation', { clip: 2, representation: number, interactions: true })
            }
        },
        {
            title: 'A label',
            text: `${KEYS.alt} + Shift + click an atom on the stage: a label with the name of its residue. Try one of the aspartates next to the inhibitor.`,
            target: () => visible('#split-stg'),
            begin: async (base) => { base.count = countOf(await movie(), 'labels') },
            done: async (base) => countOf(await movie(), 'labels') > base.count,
            showMe: () => run('addLabel', { clip: 2, at: '25:A.CG', text: 'Asp25' })
        },
        {
            title: 'A distance',
            text: `${KEYS.alt} + click two atoms: the distance between them, in Å.`,
            target: () => visible('#split-stg'),
            begin: async (base) => { base.count = countOf(await movie(), 'measurements') },
            done: async (base) => countOf(await movie(), 'measurements') > base.count,
            showMe: () => run('addMeasurement', { clip: 2, atoms: ['ligand', '25:B.CG'] })
        },
        {
            title: 'A text over the movie',
            text: '+ New > Description: a text, for as long as its keyframes say. Its text, and where it goes on the screen, in the right panel.',
            target: () => visible('.btn-new'),
            begin: (base) => { base.count = descriptions().length },
            done: (base) => descriptions().length > base.count,
            showMe: () => run('addDescription', { clip: 2, text: 'Indinavir in the active site' })
        },
        {
            title: 'Only the close-up',
            text: 'Create Video > New Movie. GIF, and A part of the movie, from clip 2 to clip 2: only the close-up, for your slides.',
            menu: ['Create Video', 'New Movie'],
            target: () => null,
            done: () => !!visible('.exp-box'),
            showMe: () => menu('Create Video', 'New Movie')
        },
        {
            title: 'That is pointing at what matters',
            text: 'Create video makes the GIF. Labels and distances belong to their clip, and fade with it in its transitions; a description\'s keyframes, on its row, say when it shows.',
            target: () => visible('.exp-box'),
            last: true
        }
    ]
}
