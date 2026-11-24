// Smooth trajectories (roadmap item 49, 0.12.0): a smoothed clip's place in its trajectory keeps its fraction
// (timeline/trajectoryFrames.js), split into a frame and how far to the next (timeline/frameBlend.js framePart), the
// atoms placed between the two (blendCoordinates; molstar/smoothModel.js draws it). The setting through setTrajectory
// and describeTimeline.
import { describe, expect, test } from 'vitest'
import { fitFrameAt, fitFramePosition, clipFrame } from '@/modules/timeline/trajectoryFrames'
import { framePart, blendCoordinates } from '@/modules/timeline/frameBlend'
import { trajectoryChanges } from '@/modules/commands/trajectoryInput'
import { describeTimelineData } from '@/modules/commands/describeTimeline'

// a clip from 0 ms: frames 1 to 11, one frame every 4 timeline steps (0.16 s)
const fit = { range: [1, 11], step: 1, timeout: 4, frameCount: 20 }
const at = (steps) => steps * 40

describe('where a smoothed clip is in its trajectory', () => {
    test('the fraction kept: a quarter of the way at each movie frame, where whole frames hold and jump', () => {
        expect([0, 1, 2, 3, 4, 5].map(s => fitFramePosition(fit, 0, at(s)))).toEqual([1, 1.25, 1.5, 1.75, 2, 2.25])
        // the frames without it: whole, held, then a jump (rounded: at the half)
        expect([0, 1, 2, 3, 4].map(s => fitFrameAt(fit, 0, at(s)))).toEqual([1, 1, 2, 2, 2])
    })
    test('from the clip\'s start, clamped to the range\'s end; in reverse from its last frame to its first', () => {
        expect(fitFramePosition(fit, at(10), at(12))).toBe(1.5)
        expect(fitFramePosition(fit, 0, at(400))).toBe(11)
        const reverse = { ...fit, bounce: true }
        expect([0, 1, 2].map(s => fitFramePosition(reverse, 0, at(s)))).toEqual([11, 10.75, 10.5])
        expect(fitFramePosition(reverse, 0, at(400))).toBe(1)
        // several frames per step: in between them too
        expect(fitFramePosition({ ...fit, step: 2 }, 0, at(2))).toBe(2)
    })
    test('clipFrame: smoothed only when asked; a clip that does not play: the first frame of its range', () => {
        expect(clipFrame(fit, { playing: true, clipStart: 0, time: at(1), smooth: true })).toBe(1.25)
        expect(clipFrame(fit, { playing: true, clipStart: 0, time: at(1) })).toBe(1)
        expect(clipFrame({ ...fit, range: [3, 11] }, { playing: false, clipStart: 0, time: at(9), smooth: true })).toBe(3)
    })
})

describe('a frame between two frames', () => {
    test('the frame before it and how far to the next; whole frames and the ends with no fraction', () => {
        expect(framePart(9.25, 20)).toEqual({ index: 9, fraction: 0.25 })
        expect(framePart(9, 20)).toEqual({ index: 9, fraction: 0 })
        expect(framePart(19, 20)).toEqual({ index: 19, fraction: 0 })
        expect(framePart(25.5, 20)).toEqual({ index: 19, fraction: 0 })
        expect(framePart(-2, 20)).toEqual({ index: 0, fraction: 0 })
        // a hair from a whole frame: that frame
        expect(framePart(4.9999999, 20)).toEqual({ index: 5, fraction: 0 })
        expect(framePart(4.0000001, 20)).toEqual({ index: 4, fraction: 0 })
        expect(framePart(NaN, 20)).toEqual({ index: 0, fraction: 0 })
    })
    test('each atom that far along the straight line', () => {
        const a = Float32Array.from([0, 10, -4])
        const b = Float32Array.from([4, 10, 4])
        expect([...blendCoordinates(a, b, 0.25)]).toEqual([1, 10, -2])
        expect([...blendCoordinates(a, b, 0)]).toEqual([0, 10, -4])
    })
})

describe('the setting', () => {
    const trajectory = { status: true, settingsFit: { ...fit } }
    test('setTrajectory takes smooth; a clip\'s settings say it', () => {
        const on = trajectoryChanges({ smooth: true }, trajectory)
        expect(on.changes).toEqual({ smooth: true })
        expect(on.settings.smooth).toBe(true)
        expect(trajectoryChanges({ smooth: false, reverse: true }, trajectory).changes).toEqual({ bounce: true, smooth: false })
    })
    test('describeTimeline says whether a clip is smoothed (false when the project never set it)', () => {
        const project = (settingsFit) => ({
            settings: { isTraj: true },
            representations: [{ id: 'c1', type: 'clip', list: [], trajectory: { status: true, settingsFit } }],
            storedRepresentations: [{ id: 'c1', keyframes: [{ val: 0 }, { val: 2000 }] }]
        })
        expect(describeTimelineData(project({ ...fit })).structures[0].clips[0].trajectory.smooth).toBe(false)
        expect(describeTimelineData(project({ ...fit, smooth: true })).structures[0].clips[0].trajectory.smooth).toBe(true)
    })
})
