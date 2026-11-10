// A GIF frame's palette (videos/gifPalette.js): the flat colours of a frame (background, a description's box) stay
// exact, so that they do not change from one frame to the next (the blinking description box of 2026-11-10).
import { describe, expect, test } from 'vitest'
import { quantize, applyPalette } from 'gifenc'
import { frequentColors, stablePalette } from '@/modules/videos/gifPalette'

// a 120 x 80 frame: a light background, a grey box (a description's) and a noisy "structure" of many colours
const frame = (seed) => {
    const W = 120, H = 80
    const rgba = new Uint8ClampedArray(W * H * 4)
    let s = seed
    const random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
    for(let y = 0; y < H; y++) {
        for(let x = 0; x < W; x++) {
            const i = (y * W + x) * 4
            let c = [241, 241, 241]
            if(y >= 60 && y < 72 && x >= 30 && x < 90) c = [96, 96, 96]
            else if(x >= 20 && x < 100 && y >= 5 && y < 55) c = [Math.floor(random() * 256), Math.floor(random() * 256), Math.floor(random() * 256)]
            rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; rgba[i + 3] = 255
        }
    }
    return { rgba, W }
}
const isColor = (entry, color) => entry[0] === color[0] && entry[1] === color[1] && entry[2] === color[2]

describe('GIF palette', () => {
    test('the frequent colours are found', () => {
        const { rgba } = frame(1)
        const colors = frequentColors(rgba, { keep: 4 })
        expect(colors[0]).toEqual([241, 241, 241])
        expect(colors.some(c => isColor(c, [96, 96, 96]))).toBe(true)
    })

    test('the box keeps its exact grey in every frame', () => {
        for(const seed of [1, 2, 3, 4, 5, 6]) {
            const { rgba, W } = frame(seed)
            // few colours, so that quantizing alone would merge the grey with the noise
            const palette = stablePalette(rgba, quantize, { colors: 16 })
            expect(palette.length).toBeLessThanOrEqual(16)
            const index = applyPalette(rgba, palette)
            const box = index[66 * W + 60]
            expect(palette[box]).toEqual([96, 96, 96])
            expect(palette[index[0]]).toEqual([241, 241, 241])
        }
    })
})
