// The tours' definitions (modules/tours/tours.js, roadmap item 48): six, one per video tutorial, with their video and
// documentation; those written so far have steps that each say something and point somewhere, a step that waits for
// the user has a Show me, and the last one finishes. Playing them in the app: tests/smoke/tours.mjs.
import { describe, expect, test, vi } from 'vitest'

vi.mock('@/modules/tours/tourHelpers', () => {
    const none = () => null
    return { tl: none, visible: none, keyframeBox: none, keyframeAt: none, rulerBox: none, rulerPoint: none, barBox: none, clips: () => [], descriptions: () => [], itemCount: () => 0, sleep: async () => {}, clickAt: async () => {}, dragFrom: async () => {}, press: async () => true, menu: async () => ({ ok: true }) }
})
const { TOURS, tourById } = await import('@/modules/tours/tours')

describe('the tours', () => {
    test('six, one per video tutorial, each with its video and its documentation page', () => {
        expect(TOURS.map(tour => tour.id)).toEqual(['first-movie', 'point', 'templates', 'assistant', 'representations', 'timeline'])
        for(const tour of TOURS) {
            expect(tour.video).toMatch(/^https:\/\/youtu\.be\//)
            expect(tour.docs).toMatch(/^https:\/\/biomovies-documentation\.readthedocs\.io\/en\/latest\/[a-z-]+\.html$/)
        }
    })
    test('the timeline and templates tours written: steps that say something and point somewhere', () => {
        for(const id of ['timeline', 'templates']) {
            const tour = tourById(id)
            expect(tour.steps.length).toBeGreaterThan(5)
            for(const step of tour.steps) {
                expect(step.title).toBeTruthy()
                expect(step.text.length).toBeGreaterThan(20)
                expect(typeof step.target).toBe('function')
                // a step that waits for the user can be shown
                if(step.done) expect(typeof step.showMe).toBe('function')
            }
            expect(tour.steps.at(-1).last).toBe(true)
            expect(tour.steps.filter(step => step.last)).toHaveLength(1)
        }
    })
    test('the timeline tour makes its project from the 1HSG shipped with the app', () => {
        const commands = tourById('timeline').prepare({ structure: '/app/tours/1hsg.cif' })
        expect(commands[0]).toEqual({ name: 'createProject', input: { file: '/app/tours/1hsg.cif' } })
    })
    test('the others: their video only, for now (no tour to start)', () => {
        for(const id of ['first-movie', 'point', 'assistant', 'representations']) expect(tourById(id)).toBeNull()
    })
})
