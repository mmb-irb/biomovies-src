// Descriptions that change between their two keyframes (roadmap item 15, second part): where they are, their size and
// their opacity, set at the first and at the last keyframe and eased in between. Pure (no Vue, no DOM, no storage), so
// the editor (captionDom.js), the timeline (timelineLook.js) and the export (useExport.js) work out the same state for a
// time.
//
// In a description's props (all optional: the defaults are how every description looked before 0.9.0):
// - position ('bc'): one of the nine places of the panel; that point of the description (its top left corner, the
//   middle of its bottom edge...) sits on that point of the frame, 10 px in from its edges;
// - x, y (0): how far it was dragged from there, in heights of the frame (a video keeps the stage's height, so a
//   description dragged next to a part of the structure stays next to it whatever the stage's width);
// - size (50): its font size, in px of the stage (videos scale it with the stage's height);
// - opacity (1);
// these are its values at the first keyframe, and all along when `animate` is off;
// - animate (false): its values at the last keyframe are in `end` ({ position, x, y, size, opacity }), and it changes
//   from one to the other along the description, eased by `easing`;
// - fadeIn, fadeOut, appear, disappear: how it appears and disappears (captionEffects.js), on top of all this.
import { effectsAt } from '@/modules/captions/captionEffects'

// the nine places, as fractions of the frame (and of the description): 0 left / top, 0.5 centre, 1 right / bottom
export const ANCHORS = {
    tl: [0, 0], tc: [0.5, 0], tr: [1, 0],
    ml: [0, 0.5], mc: [0.5, 0.5], mr: [1, 0.5],
    bl: [0, 1], bc: [0.5, 1], br: [1, 1]
}
export const KEYFRAME_DEFAULTS = { position: 'bc', x: 0, y: 0, size: 50, opacity: 1 }
export const EASINGS = [
    { id: 'linear', name: 'Linear' },
    { id: 'ease-in', name: 'Ease in' },
    { id: 'ease-out', name: 'Ease out' },
    { id: 'ease-in-out', name: 'Ease in and out' }
]
export const DEFAULT_EASING = 'ease-in-out'

// cubic, as CSS's and most editors' curves
const EASE = {
    linear: (t) => t,
    'ease-in': (t) => t * t * t,
    'ease-out': (t) => 1 - Math.pow(1 - t, 3),
    'ease-in-out': (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

const num = (v, fallback) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
}
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// A description's values at one of its keyframes, 'start' or 'end' (the start's when it is not animated; a value
// missing from `end` is the start's).
export const keyframeValues = (props, which = 'start') => {
    const start = {
        position: ANCHORS[props?.position] ? props.position : KEYFRAME_DEFAULTS.position,
        x: num(props?.x, KEYFRAME_DEFAULTS.x),
        y: num(props?.y, KEYFRAME_DEFAULTS.y),
        size: num(props?.size, KEYFRAME_DEFAULTS.size),
        opacity: clamp01(num(props?.opacity, KEYFRAME_DEFAULTS.opacity))
    }
    const end = props?.animate && which === 'end' ? props.end : null
    if(!end) return start
    return {
        position: ANCHORS[end.position] ? end.position : start.position,
        x: num(end.x, start.x),
        y: num(end.y, start.y),
        size: num(end.size, start.size),
        opacity: clamp01(num(end.opacity, start.opacity))
    }
}

// Sets some of a description's values at one of its keyframes (the start's, which are its values all along, when it is
// not animated). Mutates `props`.
export const setKeyframeValues = (props, which, values) => {
    const target = props.animate && which === 'end' ? (props.end = props.end || {}) : props
    Object.assign(target, values)
    return props
}

// Animation on: the last keyframe starts with the first one's values, so nothing moves until one of them is changed.
// Off: the description keeps its first keyframe's values all along.
export const setAnimated = (props, on) => {
    if(on) {
        const { position, x, y, size, opacity } = keyframeValues(props, 'start')
        props.end = { position, x, y, size, opacity }
        if(!EASE[props.easing]) props.easing = DEFAULT_EASING
        props.animate = true
    } else {
        props.animate = false
        delete props.end
    }
    return props
}

// how far along its change a description is at `time`, eased: 0 at its first keyframe (and all along when it is not
// animated), 1 at its last
export const progressAt = (props, start, end, time) => {
    if(!props?.animate || !(end > start)) return 0
    const t = clamp01((time - start) / (end - start))
    return (EASE[props.easing] || EASE[DEFAULT_EASING])(t)
}

// The state of a description going from `start` to `end` (ms) at `time`:
// - fx, fy: its place as fractions (ANCHORS; between two places while it moves from one to the other);
// - x, y: its offset from there, in heights of the frame;
// - size: its font size, px of the stage;
// - opacity: its own (0 to 1);
// - and its appear / disappear effects (captionEffects.js effectsAt): fade (it shows at opacity × fade), presence,
//   slide, scale, reveal, sweep.
export const captionStateAt = (props, start, end, time) => {
    const a = keyframeValues(props, 'start')
    const k = progressAt(props, start, end, time)
    const b = k > 0 ? keyframeValues(props, 'end') : a
    const lerp = (p, q) => p + (q - p) * k
    const [ax, ay] = ANCHORS[a.position]
    const [bx, by] = ANCHORS[b.position]
    return {
        fx: lerp(ax, bx),
        fy: lerp(ay, by),
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        size: lerp(a.size, b.size),
        opacity: lerp(a.opacity, b.opacity),
        ...effectsAt(props, start, end, time)
    }
}

// Where a description's box (bw × bh px) goes in a frame ({ left, top, width, height }, px): the point of the frame at
// its fractions, `margin` in from the edges, with the same point of the box on it, moved by its offset (`unit`: px per
// frame height). main.css's .caption places it the same way on the stage.
export const captionBoxAt = (state, frame, bw, bh, margin, unit) => ({
    x: frame.left + margin + state.fx * (frame.width - 2 * margin) - state.fx * bw + state.x * unit,
    y: frame.top + margin + state.fy * (frame.height - 2 * margin) - state.fy * bh + state.y * unit
})
