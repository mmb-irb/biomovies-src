// The camera commands' maths (commands/cameraMath.js), on the stored keyframe matrices.
import { describe, expect, test } from 'vitest'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { cameraMatrix, cameraParts, orbitCamera, zoomCamera, fitDistance } from '@/modules/commands/cameraMath'

const start = cameraMatrix({ translation: new Vector3(-10, 5, 2), rotation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.3), distance: 60 })
const close = (a, b) => a.elements.every((value, i) => Math.abs(value - b.elements[i]) < 1e-6)
const asMatrix = (elements) => new Matrix4().fromArray(elements.elements || elements)

describe('orbit', () => {
    test('a full turn comes back to the start', () => {
        expect(close(asMatrix(orbitCamera(start, 'vertical', 360)), asMatrix(start))).toBe(true)
    })
    test('two quarter turns are a half turn', () => {
        expect(close(asMatrix(orbitCamera(orbitCamera(start, 'horizontal', 90), 'horizontal', 90)), asMatrix(orbitCamera(start, 'horizontal', 180)))).toBe(true)
    })
    test('it keeps the point looked at and the distance', () => {
        const parts = cameraParts(orbitCamera(start, 'view', 45))
        expect(parts.translation.distanceTo(new Vector3(-10, 5, 2))).toBeLessThan(1e-6)
        expect(parts.distance).toBeCloseTo(60, 6)
    })
})

test('zoom 2 halves the distance', () => {
    expect(cameraParts(zoomCamera(start, 2)).distance).toBeCloseTo(30, 6)
})

test('a bigger structure needs a farther camera, more so in perspective', () => {
    expect(fitDistance(20, 'perspective')).toBeGreaterThan(fitDistance(10, 'perspective'))
    expect(fitDistance(10, 'perspective')).toBeGreaterThan(fitDistance(10, 'orthographic'))
})
