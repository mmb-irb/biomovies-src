// Descriptions that change between their two keyframes (roadmap item 15, second part): where they are, their size and
// their opacity, set at the first and at the last keyframe and eased in between. Pure (no Vue, no DOM, no storage), so
// the editor (captionDom.js), the timeline (timelineLook.js) and the export (useExport.js) work out the same state for a
// time.
//
// In a description's props (all optional: the defaults are how every description looked before 0.9.0):
// - position ('bc'): one of the nine places of the panel; that point of the description (its top left corner, the
//   middle of its bottom edge...) sits on that point of the frame, 10 px in from its edges;
// - fx, fy: only for a description cut while it moved from one place to another (splitCaptionProps): its place as
//   fractions of the frame, between the nine (position is then the nearest of them, for the panel);
// - x, y (0): how far it was dragged from there, in heights of the frame (a video keeps the stage's height, so a
//   description dragged next to a part of the structure stays next to it whatever the stage's width);
// - size (50): its font size, in px of the stage (videos scale it with the stage's height);
// - opacity (1);
// these are its values at the first keyframe, and all along when `animate` is off;
// - animate (false): its values at the last keyframe are in `end` ({ position, fx, fy, x, y, size, opacity }), and it
//   changes from one to the other along the description, eased by `easing`; easeFrom / easeTo (0 / 1): the stretch of
//   the easing curve it covers, for the parts of a split description; when `animate` is turned off, `end` stays,
//   unused, for when it is turned on again (setAnimated);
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
const frac = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : fallback
const same = (p, q) => Math.abs(p - q) < 1e-9

// the nearest of the nine places to fractions of the frame
export const nearestAnchor = (fx, fy) => Object.keys(ANCHORS)
    .reduce((best, id) => Math.hypot(ANCHORS[id][0] - fx, ANCHORS[id][1] - fy) < Math.hypot(ANCHORS[best][0] - fx, ANCHORS[best][1] - fy) ? id : best, 'bc')

// A description's values at one of its keyframes, 'start' or 'end' (the start's when it is not animated; a value
// missing from `end` is the start's): { position, fx, fy, x, y, size, opacity }.
export const keyframeValues = (props, which = 'start') => {
    const position = ANCHORS[props?.position] ? props.position : KEYFRAME_DEFAULTS.position
    const start = {
        position,
        fx: frac(props?.fx, ANCHORS[position][0]),
        fy: frac(props?.fy, ANCHORS[position][1]),
        x: num(props?.x, KEYFRAME_DEFAULTS.x),
        y: num(props?.y, KEYFRAME_DEFAULTS.y),
        size: num(props?.size, KEYFRAME_DEFAULTS.size),
        opacity: clamp01(num(props?.opacity, KEYFRAME_DEFAULTS.opacity))
    }
    const end = props?.animate && which === 'end' ? props.end : null
    if(!end) return start
    const endPosition = ANCHORS[end.position] ? end.position : null
    return {
        position: endPosition || start.position,
        fx: frac(end.fx, endPosition ? ANCHORS[endPosition][0] : start.fx),
        fy: frac(end.fy, endPosition ? ANCHORS[endPosition][1] : start.fy),
        x: num(end.x, start.x),
        y: num(end.y, start.y),
        size: num(end.size, start.size),
        opacity: clamp01(num(end.opacity, start.opacity))
    }
}

// whether a keyframe's description is off its place: dragged, or between two places (a cut while it moved)
export const isMoved = (v) => v.x !== 0 || v.y !== 0 || !same(v.fx, ANCHORS[v.position][0]) || !same(v.fy, ANCHORS[v.position][1])

// what is stored of a keyframe's values: the fractions only when it is between the nine places
const storedValues = (v) => {
    const out = { position: v.position, x: v.x, y: v.y, size: v.size, opacity: v.opacity }
    if(!same(v.fx, ANCHORS[v.position][0]) || !same(v.fy, ANCHORS[v.position][1])) {
        out.fx = v.fx
        out.fy = v.fy
    }
    return out
}

// Sets some of a description's values at one of its keyframes (the start's, which are its values all along, when it is
// not animated); a value given as undefined is removed (back to its default: fx / fy to the place's). Mutates `props`.
export const setKeyframeValues = (props, which, values) => {
    const target = props.animate && which === 'end' ? (props.end = props.end || {}) : props
    for(const [key, value] of Object.entries(values)) {
        if(value === undefined) delete target[key]
        else target[key] = value
    }
    return props
}

// Off: the description keeps its first keyframe's values all along; its last keyframe's stay in `end` (with the stretch
// of the easing curve of a split part), unused, so that turning it on again gives them back. On: the last keyframe takes
// back those values or, when there are none or with `restore` false, starts with the first one's (nothing moves until
// one of them is changed), and covers its whole easing curve.
export const setAnimated = (props, on, { restore = true } = {}) => {
    if(!on) {
        props.animate = false
        return props
    }
    if(!(restore && props.end)) {
        delete props.easeFrom
        delete props.easeTo
        props.end = storedValues(keyframeValues(props, 'start'))
    }
    if(!EASE[props.easing]) props.easing = DEFAULT_EASING
    props.animate = true
    return props
}

// Changes a description's props (mutates them), in this order: `changes` to its props (a value given as undefined
// removes the prop), `values` at its keyframe `which` (setKeyframeValues), the change between its keyframes turned on or
// off (`animate`, setAnimated), then `endValues` at its last keyframe. Turned on without `endValues` (the panel's
// switch), the last keyframe takes back the values it had when it was turned off; with them (the commands), it starts
// with the first one's, new ones included, as describeTimeline shows a description that does not change.
// useCaptions.js changeCaption (the panel, the updateDescription command) and the addDescription command.
export const changeCaptionProps = (props, { changes = {}, values = null, which = 'start', animate, endValues = null } = {}) => {
    for(const [key, value] of Object.entries(changes)) {
        if(value === undefined) delete props[key]
        else props[key] = value
    }
    if(values) setKeyframeValues(props, which, values)
    if(animate !== undefined && animate !== !!props.animate) setAnimated(props, animate, { restore: !endValues })
    if(endValues && props.animate) setKeyframeValues(props, 'end', endValues)
    return props
}

// the stretch of its easing curve a description covers (all of it, but for the parts of a split one)
const easeRange = (props) => {
    const from = frac(props?.easeFrom, 0)
    const to = frac(props?.easeTo, 1)
    return to > from ? [from, to] : [0, 1]
}

// How far along its change a description is at `time`, eased: 0 at its first keyframe (and all along when it is not
// animated), 1 at its last. A part of a split description follows its stretch of the curve, so the two parts move as
// the whole did.
export const progressAt = (props, start, end, time) => {
    if(!props?.animate || !(end > start)) return 0
    const ease = EASE[props.easing] || EASE[DEFAULT_EASING]
    const [from, to] = easeRange(props)
    const t = clamp01((time - start) / (end - start))
    const e0 = ease(from)
    const e1 = ease(to)
    return e1 > e0 ? (ease(from + (to - from) * t) - e0) / (e1 - e0) : t
}

// the values between two keyframes' (keyframeValues), `k` of the way
const between = (a, b, k) => {
    const lerp = (p, q) => p + (q - p) * k
    const fx = lerp(a.fx, b.fx)
    const fy = lerp(a.fy, b.fy)
    return { position: nearestAnchor(fx, fy), fx, fy, x: lerp(a.x, b.x), y: lerp(a.y, b.y), size: lerp(a.size, b.size), opacity: lerp(a.opacity, b.opacity) }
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
    const v = k > 0 ? between(a, keyframeValues(props, 'end'), k) : a
    return {
        fx: v.fx,
        fy: v.fy,
        x: v.x,
        y: v.y,
        size: v.size,
        opacity: v.opacity,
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

// The props of the two parts of a description going from `start` to `end`, cut at `cut` (the first part ends there,
// the second starts at `next`, one step later; useCaptions.js splitCaption), so that what plays does not change:
// - the first part appears as the description did, the second disappears as it did (the cut is outside both effects);
// - animated, the first part goes to the description's values at the cut and the second from its values at `next`,
//   exactly (the place as fractions when it was between two places), each on its stretch of the easing curve.
export const splitCaptionProps = (props, start, end, cut, next) => {
    const first = JSON.parse(JSON.stringify(props))
    const second = JSON.parse(JSON.stringify(props))
    first.fadeOut = 0
    second.fadeIn = 0
    if(props.animate && end > start) {
        const a = keyframeValues(props, 'start')
        const b = keyframeValues(props, 'end')
        const [from, to] = easeRange(props)
        const along = (t) => from + (to - from) * clamp01((t - start) / (end - start))
        first.end = storedValues(between(a, b, progressAt(props, start, end, cut)))
        first.easeFrom = from
        first.easeTo = along(cut)
        const atNext = storedValues(between(a, b, progressAt(props, start, end, next)))
        for(const key of ['position', 'fx', 'fy', 'x', 'y', 'size', 'opacity']) delete second[key]
        Object.assign(second, atNext)
        second.end = storedValues(b)
        second.easeFrom = along(next)
        second.easeTo = to
    } else {
        // the last keyframe kept while it does not change (setAnimated) was the whole description's, not a part's
        for(const part of [first, second]) {
            delete part.end
            delete part.easeFrom
            delete part.easeTo
        }
    }
    return { first, second }
}

// The props of two consecutive descriptions joined in one (useCaptions.js joinCaptions): the first's text and look; it
// appears as the first did and disappears as the second did; it goes from the first's values at its first keyframe to the
// second's at its last (animated when they differ, or when either part was). The two parts of a split description,
// each on its stretch of the same curve, give the description back.
export const joinCaptionProps = (a, b) => {
    const joined = JSON.parse(JSON.stringify(a))
    joined.fadeOut = Math.max(0, num(b.fadeOut, 0))
    if(b.disappear) joined.disappear = b.disappear
    else delete joined.disappear
    const startValues = keyframeValues(a, 'start')
    const endValues = keyframeValues(b, 'end')
    const differ = ['fx', 'fy', 'x', 'y', 'size', 'opacity'].some(key => !same(startValues[key], endValues[key])) || startValues.position !== endValues.position
    delete joined.end
    delete joined.easeFrom
    delete joined.easeTo
    if(!a.animate && !b.animate && !differ) {
        joined.animate = false
        return joined
    }
    joined.animate = true
    joined.end = storedValues(endValues)
    const easing = (p) => EASE[p.easing] ? p.easing : DEFAULT_EASING
    joined.easing = a.animate ? easing(a) : b.animate ? easing(b) : DEFAULT_EASING
    // two parts of a split: their stretches of the curve together
    const partOfSplit = (p) => typeof p.easeFrom === 'number' && typeof p.easeTo === 'number'
    if(a.animate && b.animate && easing(a) === easing(b) && partOfSplit(a) && partOfSplit(b) && b.easeFrom >= a.easeTo) {
        if(a.easeFrom > 0) joined.easeFrom = a.easeFrom
        if(b.easeTo < 1) joined.easeTo = b.easeTo
    }
    return joined
}
