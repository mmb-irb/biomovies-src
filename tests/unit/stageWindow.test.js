// The stage's window and the memory saving mode (structure/stageWindow.js).
import { describe, expect, test } from 'vitest'
import { itemSpans, itemIndexAt, windowIds, savingNeeded, structureCopies, planWindowMove, SAVING_REPRESENTATIONS, SAVING_ATOM_COPIES } from '@/modules/structure/stageWindow'

// clip 1, transition 1, clip 2, fade 1, clip 3, one second each, from 0
const representations = [
    { id: 'c1', type: 'clip' }, { id: 't1', type: 'transition', init: 'c1', end: 'c2' }, { id: 'c2', type: 'clip' },
    { id: 'f1', type: 'transition', init: 'c2', end: null }, { id: 'c3', type: 'clip' }
]
const stored = representations.map((entry, i) => ({ id: entry.id, keyframes: [{ val: i * 1000 }, { val: i * 1000 + 1000 }] }))
const items = itemSpans(representations, stored)

describe('itemSpans', () => {
    test('items in time order, numbered by kind', () => {
        expect(items.map(item => `${item.kind} ${item.number}`)).toEqual(['clip 1', 'transition 1', 'clip 2', 'fade 1', 'clip 3'])
    })
    test('an item without its two keyframes is left out', () => {
        expect(itemSpans(representations, stored.slice(1))).toHaveLength(4)
    })
})

describe('the window', () => {
    test('the item at a time; between items the next; after the last the last', () => {
        expect(itemIndexAt(items, 500)).toBe(0)
        expect(itemIndexAt(items, 4500)).toBe(4)
        expect(itemIndexAt(items, 9000)).toBe(4)
        expect(itemIndexAt([], 0)).toBe(-1)
    })
    test('the item at the cursor, one before and two after', () => {
        expect([...windowIds(items, 2500)]).toEqual(['t1', 'c2', 'f1', 'c3'])
        expect([...windowIds(items, 0)]).toEqual(['c1', 't1', 'c2'])
    })
    test('a move removes the items leaving and draws those entering, not those staying', () => {
        const index = { reprs: new Map([['r1', { parentId: 'c1' }], ['r2', { parentId: 'c3' }], ['r3', { parentId: 'c2' }]]) }
        const plan = planWindowMove(index, new Set(['c1', 'c2']), new Set(['c2', 'c3']), new Set(['r1', 'r3']))
        expect(plan.leaving).toEqual(['c1'])
        expect(plan.entering).toEqual(['c3'])
        expect(plan.create.map(r => r.name)).toEqual(['r2'])
    })
})

describe('the memory saving mode', () => {
    test('a transition draws two copies of the structure, a clip and a fade one', () => {
        expect(structureCopies(items)).toBe(6)
    })
    test('on above the representations limit', () => {
        expect(savingNeeded({ representations: SAVING_REPRESENTATIONS, atoms: 1000, items })).toBe(false)
        expect(savingNeeded({ representations: SAVING_REPRESENTATIONS + 1, atoms: 1000, items })).toBe(true)
    })
    test('on above the atoms counted over every copy', () => {
        expect(savingNeeded({ representations: 10, atoms: SAVING_ATOM_COPIES / 6, items })).toBe(false)
        expect(savingNeeded({ representations: 10, atoms: SAVING_ATOM_COPIES / 6 + 1, items })).toBe(true)
    })
})
