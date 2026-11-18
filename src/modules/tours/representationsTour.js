// The tour "The representation options" (roadmap item 48; the video tutorial 5, docs/plans/tutorials.md): 1HSG's cards
// in the right panel (its project made by commands from the 1HSG shipped with the app): a selection of your own,
// opacity, styles, colours, interactions, a card copied to another clip, the sequence and picking residues in it.
import { tl, visible, keyframeAt, clips, sleep, clickAt, press, card, cards, cardButton, centre } from '@/modules/tours/tourHelpers'
import { DOCS, run, movie, clipOf, allReps, repsSignature } from '@/modules/tours/tourCommon'

const clip = (n) => clips()[n - 1] || null
const repsOf = async (n) => clipOf(await movie(), n)?.representations || []
// every card's selection, all clips together (picking residues in the sequence changes one)
const selections = async () => JSON.stringify(((await movie())?.structures?.[0]?.clips || []).map(c => c.representations.map(rep => rep.selection)))

export default {
    id: 'representations',
    title: 'The representation options',
    summary: 'Selections, opacity, styles, colours, interactions, copying a card, the sequence.',
    minutes: 4,
    video: 'https://youtu.be/3frD4YCwcus',
    docs: `${DOCS}representations.html`,
    // 1HSG: the protein as a cartoon by chain, the inhibitor in ball and stick; two clips of 3 s, the second a copy
    // framing the inhibitor
    prepare: (files) => [
        { name: 'createProject', input: { file: files.structure } },
        { name: 'updateRepresentation', input: { clip: 1, representation: 1, selection: 'protein', style: 'cartoon', colorScheme: 'chainid' } },
        { name: 'addRepresentation', input: { clip: 1, selection: 'ligand', style: 'ball+stick' } },
        { name: 'setDuration', input: { item: 1, duration: 3 } },
        { name: 'frameSelection', input: { clip: 1, selection: 'protein' } },
        { name: 'orbit', input: { clip: 1, degrees: 30 } },
        { name: 'addClip', input: { duration: 3, copy: true } },
        { name: 'frameSelection', input: { clip: 2, selection: 'ligand', margin: 8 } }
    ],
    steps: [
        {
            title: 'The cards',
            text: 'Each card in the right panel draws a part of the structure, in a style and a colour: here the protein, and the inhibitor. A clip shows all its cards at once.',
            target: () => visible('#controls'),
            // the cursor in clip 1: the panel shows its cards (the project was left at clip 2)
            begin: async () => (await import('@/modules/commands/context')).refreshMoment(0)
        },
        {
            title: 'Your own selection',
            text: 'Selection says what a card draws: from a list (Protein, Ligand, Water…) or Custom, your own. Press + for a new card, choose Custom and type 25:A,25:B, the two catalytic aspartates. The ? next to it explains residues, chains and atoms.',
            target: () => visible('#controls button:has(.fa-plus)'),
            begin: async (base) => { base.count = (await allReps()).length },
            done: async (base) => (await allReps()).length > base.count,
            showMe: () => run('addRepresentation', { clip: 1, selection: '25:A,25:B', style: 'spacefill', colorScheme: 'element' })
        },
        {
            title: 'Opacity',
            text: 'The protein\'s card: Opacity down, to see through it.',
            target: () => card(0),
            begin: async (base) => { base.opacity = await repsSignature('opacity') },
            done: async (base) => await repsSignature('opacity') !== base.opacity,
            showMe: () => run('updateRepresentation', { clip: 1, representation: 1, opacity: 0.5 })
        },
        {
            title: 'Styles',
            text: 'Its Representation: cartoon, surface, spacefill, licorice, ball and stick, backbone, line. Try another one.',
            target: () => card(0),
            begin: async (base) => { base.style = await repsSignature('style') },
            done: async (base) => await repsSignature('style') !== base.style,
            showMe: () => run('updateRepresentation', { clip: 1, representation: 1, style: 'surface' })
        },
        {
            title: 'Colours',
            text: 'Its Color: by chain, by element, by hydrophobicity, along the chain, one colour of your own… Try another one.',
            target: () => card(0),
            begin: async (base) => { base.color = await repsSignature('colorScheme') },
            done: async (base) => await repsSignature('colorScheme') !== base.color,
            showMe: () => run('updateRepresentation', { clip: 1, representation: 1, colorScheme: 'hydrophobicity' })
        },
        {
            title: 'Interactions',
            text: 'On the inhibitor\'s card, Show interactions: its contacts with the protein, drawn as dashed lines.',
            target: () => card(1),
            done: async () => (await allReps()).some(rep => rep.interactions),
            showMe: async () => {
                const number = (await repsOf(1)).find(rep => rep.selection === 'ligand')?.number
                if(number) await run('updateRepresentation', { clip: 1, representation: number, interactions: true })
            }
        },
        {
            title: 'To another clip',
            text: 'A card to another clip: its copy button (the arrow in a box, at its top), then click a keyframe of clip 2 and paste it with the button next to +.',
            target: () => cardButton(cards().length - 1, 'fa-share-from-square') || card(cards().length - 1),
            begin: async (base) => { base.count = (await allReps()).length },
            done: async (base) => (await allReps()).length > base.count,
            showMe: async (base) => {
                cardButton(cards().length - 1, 'fa-share-from-square')?.click()
                await sleep(500)
                await clickAt(keyframeAt(0, clip(2)?.start ?? 0))
                await sleep(800)
                await press('#controls button:has(.fa-paste)')
                await sleep(500)
                if((await allReps()).length <= base.count) {
                    const last = (await repsOf(1)).at(-1)
                    if(last) {
                        const { number, id, ...copy } = last
                        await run('addRepresentation', { clip: 2, ...copy })
                    }
                }
            }
        },
        {
            title: 'The sequence',
            text: 'The Sequence button, in the tools strip on the left: the chains\' sequences under the stage.',
            target: () => visible('#tools button:has(.fa-bars-staggered)'),
            done: () => !!visible('#sequence-strip'),
            showMe: () => press('#tools button:has(.fa-bars-staggered)')
        },
        {
            title: 'Pick residues',
            text: 'Click a card\'s name to select it: its residues light up in its lane. Click a residue in the sequence to add it, Shift + click another for all of them in between: the card\'s selection becomes that list.',
            target: () => visible('#sequence-strip'),
            begin: async (base) => { base.selections = await selections() },
            done: async (base) => await selections() !== base.selections,
            showMe: async (base) => {
                const last = cards().length - 1
                card(last)?.querySelector('.label-repr')?.click()
                await sleep(600)
                const residue = (n) => document.querySelectorAll('#sequence-strip .seq-chain[data-chain="A"] .seq-res')[n - 1]
                await clickAt(centre(residue(27)))
                await sleep(400)
                await clickAt(centre(residue(30)), { shift: true })
                await sleep(600)
                if(await selections() === base.selections) {
                    // the clip at the cursor, whose cards the panel shows
                    const time = tl()?.getTime() ?? 0
                    const n = clips().findIndex(item => time >= item.start && time <= item.end) + 1 || 1
                    const count = (await repsOf(n)).length
                    await run('updateRepresentation', { clip: n, representation: count, selection: '27-30:A' })
                }
            }
        },
        {
            title: 'That is a card',
            text: 'The video also shows the selection list and every style and colour scheme one after the other. All the options are in the documentation.',
            target: () => visible('#controls'),
            last: true
        }
    ]
}
