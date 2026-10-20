// Colours of the timeline (decided 2026-10-20, see docs/plans/melodic-frolicking-naur.md, "timeline look"). Pure: no
// Vue, no storage, so structureStorage.js (the panel borders) and timelineLook.js (the bars) share it.
//
// Each structure has a base hue; its clips take five tones of it in their order along the row (so neighbours always
// differ, and a structure reads as one family next to the others). Computed when needed, never stored: a split, a
// join or a re-association cannot leave a stale colour, and projects saved with the old random colours get these.

// one per structure row, in order (only one structure per project for now)
export const BASE_HUES = [148, 212, 34, 300, 8]
// the five tones of a hue: hue shift, saturation, lightness
const TONES = [
    { h: 0, s: 34, l: 64 },
    { h: -12, s: 30, l: 52 },
    { h: 10, s: 30, l: 72 },
    { h: -6, s: 36, l: 58 },
    { h: 15, s: 28, l: 68 }
]
// a little darker on the light theme's light rows
const LIGHT_THEME_SHIFT = -6

// transitions and fades are drawn this much slimmer than clips, at the top and at the bottom (timelineLook.js, and
// the keyframe signs of keyframeGlyphs.js, which fill the same height)
export const JOINT_INSET = 3

const hslToRgb = (h, s, l) => {
    s /= 100
    l /= 100
    const k = n => (n + h / 30) % 12
    const a = s * Math.min(l, 1 - l)
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
    return [f(0), f(8), f(4)].map(v => Math.round(v * 255))
}
const toHex = (rgb) => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

// the colour of the clip at `position` (0, 1, 2... along the row) of structure `structureIndex`
export const clipColor = (structureIndex, position, theme = 'dark') => {
    const tone = TONES[((position % TONES.length) + TONES.length) % TONES.length]
    const hue = BASE_HUES[structureIndex % BASE_HUES.length] + tone.h
    return toHex(hslToRgb((hue + 360) % 360, tone.s, tone.l + (theme === 'light' ? LIGHT_THEME_SHIFT : 0)))
}

// a keyframe: the colour of its clip, a little darker
export const keyframeColor = (hex) => toHex(fromHex(hex).map(v => v * 0.8))

// `hex` with an alpha, for gradients
export const withAlpha = (hex, alpha) => `rgba(${fromHex(hex).join(', ')}, ${alpha})`

// descriptions and transitions with no clip on a side: neutral grey, apart from the structures' colours
export const neutralColor = (theme = 'dark') => theme === 'light' ? '#9c9e9d' : '#5f6361'
