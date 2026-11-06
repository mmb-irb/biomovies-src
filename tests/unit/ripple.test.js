// Ripple editing of the timeline (timeline/ripple.js): time opened or taken out at a point moves what comes after it.
import { describe, expect, test } from 'vitest'
import { warpTime, planDescriptionsWarp, toSteps, STEP } from '@/modules/timeline/ripple'

describe('warpTime', () => {
    test('opening time moves what is at or after the point', () => {
        expect(warpTime(999, 1000, 400)).toBe(999)
        expect(warpTime(1000, 1000, 400)).toBe(1400)
        expect(warpTime(3000, 1000, 400)).toBe(3400)
    })
    test('taking time out moves what is after it earlier, and what was inside to its start', () => {
        expect(warpTime(500, 1000, -400)).toBe(500)
        expect(warpTime(800, 1000, -400)).toBe(600)
        expect(warpTime(1000, 1000, -400)).toBe(600)
        expect(warpTime(3000, 1000, -400)).toBe(2600)
    })
})

describe('planDescriptionsWarp', () => {
    test('descriptions after the point move with it', () => {
        const { kept, removed } = planDescriptionsWarp([{ id: 'a', start: 0, end: 800 }, { id: 'b', start: 2000, end: 3000 }], 1000, 400)
        expect(kept).toEqual([{ id: 'a', start: 0, end: 800 }, { id: 'b', start: 2400, end: 3400 }])
        expect(removed).toEqual([])
    })
    test('a description cut to less than two steps is removed', () => {
        const { kept, removed } = planDescriptionsWarp([{ id: 'a', start: 1000, end: 1040 + STEP }, { id: 'b', start: 3000, end: 4000 }], 2000, -1000)
        expect(removed).toEqual(['a'])
        expect(kept).toEqual([{ id: 'b', start: 2000, end: 3000 }])
    })
    test('two descriptions the cut makes meet keep a step between them', () => {
        const { kept } = planDescriptionsWarp([{ id: 'a', start: 0, end: 1200 }, { id: 'b', start: 1600, end: 3000 }], 1600, -400)
        expect(kept[0].end).toBeLessThanOrEqual(kept[1].start - STEP)
    })
})

test('toSteps puts seconds on the timeline\'s 40 ms grid', () => {
    expect(toSteps(1)).toBe(1000)
    expect(toSteps(0.05)).toBe(40)
    expect(toSteps(1.234)).toBe(1240)
})
