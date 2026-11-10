// The palette of one GIF frame (useExport.js). A GIF frame has 256 colours at most and each frame gets its own; made
// by quantizing alone, the flat colours of the picture (the background, a description's box and text) can land on a
// slightly different entry from one frame to the next, and they blink (a box of (96, 96, 96) shown as (107, 107, 107)
// every few frames: the user's movie.gif, 2026-11-10). So the frame's most frequent exact colours are kept as they are
// in every palette, and the quantizer makes the rest. Pure: checked in node (tests/unit/gifPalette.test.js).

// the `keep` most frequent colours of `rgba` (RGBA bytes), each at least `minShare` of the pixels, as [r, g, b]
export const frequentColors = (rgba, { keep = 8, minShare = 0.002 } = {}) => {
    const counts = new Map()
    const pixels = rgba.length / 4
    for(let i = 0; i < rgba.length; i += 4) {
        const key = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2]
        counts.set(key, (counts.get(key) || 0) + 1)
    }
    return [...counts.entries()]
        .filter(([, count]) => count >= pixels * minShare)
        .sort((a, b) => b[1] - a[1])
        .slice(0, keep)
        .map(([key]) => [(key >> 16) & 255, (key >> 8) & 255, key & 255])
}

// a palette of at most `colors` entries: the frequent colours exact, the rest from `quantize(rgba, n)` (gifenc's)
export const stablePalette = (rgba, quantize, { colors = 256, keep = 8, minShare = 0.002 } = {}) => {
    const fixed = frequentColors(rgba, { keep, minShare })
    const palette = quantize(rgba, colors - fixed.length)
    for(const color of fixed) {
        if(!palette.some(entry => entry[0] === color[0] && entry[1] === color[1] && entry[2] === color[2])) palette.push(color)
    }
    return palette
}
