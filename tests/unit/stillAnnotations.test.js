// Labels and measurements that skip transitions and fades (transitions/stillAnnotations.js; the user, 2026-11-23: a
// checkbox per label, distance and angle, checked by default): their copies in the transitions and fades are kept at
// zero; every other copy fades as before. And what describeTimeline says of them.
import { describe, expect, test } from 'vitest'
import { fadesWithClip, stillSources, copyFactor } from '@/modules/transitions/stillAnnotations'
import { describeLabel, describeMeasurement } from '@/modules/commands/describeTimeline'

const entries = [
    { id: 'clip-1', type: 'clip', labels: [{ id: 'l1', properties: { text: 'A' } }, { id: 'l2', properties: { text: 'B', transitions: false } }], others: [{ id: 'd1', kind: 'dist', properties: { transitions: false } }, { id: 'd2', kind: 'dist', properties: {} }] },
    { id: 'trans-1', type: 'trans', labels: [{ id: 'l2c', copy_of: 'l2', properties: { text: 'B', transitions: false } }], others: [{ id: 'd1c', copy_of: 'd1', properties: {} }] },
    { id: 'clip-2', type: 'clip', labels: [{ id: 'l3', properties: { transitions: true } }], others: [] }
]

describe('labels and measurements that skip transitions and fades', () => {
    test('by default (no setting, every older project) they fade with their clip', () => {
        expect(fadesWithClip({})).toBe(true)
        expect(fadesWithClip(undefined)).toBe(true)
        expect(fadesWithClip({ transitions: true })).toBe(true)
        expect(fadesWithClip({ transitions: false })).toBe(false)
    })
    test('the clips\' labels and measurements set not to fade, not their copies', () => {
        expect([...stillSources(entries)].sort()).toEqual(['d1', 'l2'])
        expect(stillSources([]).size).toBe(0)
    })
    test('their copies kept hidden; the others fade as before', () => {
        const still = stillSources(entries)
        expect(copyFactor('l2', still, 0.6)).toBe(0)
        expect(copyFactor('d1', still, 1)).toBe(0)
        expect(copyFactor('l1', still, 0.6)).toBe(0.6)
        expect(copyFactor(undefined, still, 0.3)).toBe(0.3)
    })
    test('describeTimeline says it only when one does not fade', () => {
        expect(describeLabel({ id: 'l1', properties: { selection: '25:A.CG/0', text: 'A' } }, 1).transitions).toBeUndefined()
        expect(describeLabel({ id: 'l2', properties: { selection: '25:A.CG/0', text: 'B', transitions: false } }, 2).transitions).toBe(false)
        const measurement = (properties) => describeMeasurement({ id: 'd1', kind: 'dist', dist: 3.2, properties: { atomPair: [['25:A.CG/0', '25:B.CG/0']], ...properties } }, 1)
        expect(measurement({}).transitions).toBeUndefined()
        expect(measurement({ transitions: false }).transitions).toBe(false)
    })
})
