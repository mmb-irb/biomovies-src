// A transition between two clips that label the same atom: its two copies of the label drawn as one, on its way from
// the first clip's place to the second's (molstar/calloutTwins.js; the user, 2026-11-20: HOH 207 A shown twice and
// jumping during the transition, then jumping at its end once moved in clip 2).
import { describe, expect, test } from 'vitest'
import { calloutLook, pairTwins, between } from '@/modules/molstar/calloutTwins'

const look = calloutLook({ text: 'HOH 207 A', size: 100, color: '#ffffff', background: '#808080', opaque: true })
const copy = (origin, alpha, other = {}) => ({ entry: 'trans-1', atom: '207:A.O/0', origin, incoming: origin === 'clip-2', look, alpha, ...other })

describe('a label in both clips of a transition', () => {
    test('alike: drawn once, the two fades added (it stays fully shown), on its way as far as the transition is', () => {
        const twins = pairTwins([copy('clip-1', 0.7), copy('clip-2', 0.3)])
        expect(twins[0].alpha).toBe(1)
        expect(twins[0].partner).toBe(1)
        expect(twins[0].t).toBeCloseTo(0.3)
        expect(twins[1]).toEqual({ skip: true })
        expect(pairTwins([copy('clip-1', 0.2), copy('clip-2', 0.3)])[0].alpha).toBeCloseTo(0.5)
    })
    test('the way goes from the first clip\'s place to the second\'s, whichever copy is drawn first', () => {
        // the incoming copy drawn first: t is the way from its place to the outgoing one's
        const twins = pairTwins([copy('clip-2', 0.25), copy('clip-1', 0.75)])
        expect(twins[0].partner).toBe(1)
        expect(twins[0].t).toBeCloseTo(0.75)
        // at the transition's start and end
        expect(pairTwins([copy('clip-1', 1), copy('clip-2', 0)])[0].t).toBe(0)
        expect(pairTwins([copy('clip-1', 0), copy('clip-2', 1)])[0].t).toBe(1)
        expect(between([0, 0], [100, 40], 0.25)).toEqual([25, 10])
    })
    test('moved in one clip (another place, the same look): still one label', () => {
        // the look leaves out where it goes
        const base = { text: 'A', size: 100, color: '#fff', background: '#000', opaque: true }
        expect(calloutLook({ ...base, placement: 'fixed', offset: { x: 0.1, y: 0.2 } })).toBe(calloutLook(base))
        expect(calloutLook({ ...base, gap: 0.1 })).toBe(calloutLook(base))
    })
    test('another look (its text, colour, size): both drawn, each with its fade, the second where the first is', () => {
        const other = calloutLook({ text: 'Water 207', size: 100, color: '#ffffff', background: '#808080', opaque: true })
        const twins = pairTwins([copy('clip-1', 0.6), copy('clip-2', 0.4, { look: other })])
        expect(twins[0]).toEqual({ alpha: 0.6, partner: 1, t: 0.4 })
        expect(twins[1]).toEqual({ alpha: 0.4, partner: 0, t: 0.4, follows: true })
    })
    test('not paired: two labels on one atom in the same clip, labels in a clip, other atoms, other transitions', () => {
        expect(pairTwins([copy('clip-1', 1), copy('clip-1', 1)])).toEqual([{ alpha: 1 }, { alpha: 1 }])
        expect(pairTwins([copy(null, 1, { entry: 'clip-1' }), copy(null, 1, { entry: 'clip-1' })])).toEqual([{ alpha: 1 }, { alpha: 1 }])
        expect(pairTwins([copy('clip-1', 1), copy('clip-2', 1, { atom: '25:A.CG/0' })])).toEqual([{ alpha: 1 }, { alpha: 1 }])
        expect(pairTwins([copy('clip-1', 1), copy('clip-2', 1, { entry: 'trans-2' })])).toEqual([{ alpha: 1 }, { alpha: 1 }])
    })
    test('the look: text, size, colours, background', () => {
        const base = { text: 'A', size: 100, color: '#fff', background: '#000', opaque: true }
        for(const change of [{ text: 'B' }, { size: 120 }, { color: '#f00' }, { background: '#111' }, { opaque: false }]) {
            expect(calloutLook({ ...base, ...change })).not.toBe(calloutLook(base))
        }
    })
})
