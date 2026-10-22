// How the descriptions appear and disappear (roadmap item 15): an effect from a description's first keyframe and one
// until its last keyframe, each for a duration. Pure (no Vue, no DOM, no storage), so the editor (captionDom.js), the
// timeline (timelineLook.js) and the export (useExport.js) work out the same thing.
//
// In a description's props: `fadeIn` / `fadeOut`, the durations in ms (0 or missing: none; named after the first
// version, where fading was the only effect), and `appear` / `disappear`, the effects (missing: 'fade', as in every
// project saved before there were others).

export const EFFECT_DEFAULTS = { fadeIn: 0, fadeOut: 0, appear: 'fade', disappear: 'fade' }

export const APPEAR_EFFECTS = [
    { id: 'fade', name: 'Fade' },
    { id: 'slide-left', name: 'Slide from the left' },
    { id: 'slide-right', name: 'Slide from the right' },
    { id: 'slide-top', name: 'Slide from the top' },
    { id: 'slide-bottom', name: 'Slide from the bottom' },
    { id: 'grow', name: 'Grow' },
    { id: 'typewriter', name: 'Typewriter' },
    // the description's background sweeps in behind its text: without a background it fades instead
    { id: 'highlight', name: 'Highlight' }
]
export const DISAPPEAR_EFFECTS = [
    { id: 'fade', name: 'Fade' },
    { id: 'slide-left', name: 'Slide to the left' },
    { id: 'slide-right', name: 'Slide to the right' },
    { id: 'slide-top', name: 'Slide to the top' },
    { id: 'slide-bottom', name: 'Slide to the bottom' },
    { id: 'shrink', name: 'Shrink' }
]

const clamp01 = (v) => Math.max(0, Math.min(1, v))
// decelerates into place when appearing; disappearing, the same curve read backwards accelerates away
const easeOut = (t) => 1 - Math.pow(1 - t, 3)

// The durations of a description that goes from `start` to `end` (ms): longer than the description together (it was
// made shorter after they were set), they are shortened in proportion, so that they meet.
export const effectDurations = (props, start, end) => {
    const length = Math.max(0, end - start)
    let fadeIn = Math.max(0, Number(props?.fadeIn) || 0)
    let fadeOut = Math.max(0, Number(props?.fadeOut) || 0)
    if(fadeIn + fadeOut > length) {
        const k = length / (fadeIn + fadeOut)
        fadeIn *= k
        fadeOut *= k
    }
    return { fadeIn, fadeOut }
}

// what is drawn of a description at `time`, from its effects (all 1 / none outside them):
// - fade: its opacity factor (Fade);
// - presence: 0 at its first / last keyframe to 1 once an effect is over, linear whatever the effect (the timeline
//   draws it as ramps at the ends of the description's bar);
// - slide: { side, k } (Slide: k of the way out of the frame on that side), or null;
// - scale: Grow / Shrink, about the point of the description on its place;
// - reveal: the share of its letters typed (Typewriter);
// - sweep: the share of its background swept in from the left (Highlight).
export const effectsAt = (props, start, end, time) => {
    const { fadeIn, fadeOut } = effectDurations(props, start, end)
    const out = { fade: 1, presence: 1, slide: null, scale: 1, reveal: 1, sweep: 1 }
    // `v`: 0 not there yet (or any more) to 1 there
    const apply = (id, v) => {
        out.presence = Math.min(out.presence, v)
        const effect = id === 'highlight' && !props?.opaque ? 'fade' : id
        switch(effect) {
            case 'slide-left':
            case 'slide-right':
            case 'slide-top':
            case 'slide-bottom':
                out.slide = { side: effect.slice(6), k: 1 - easeOut(v) }
                break
            case 'grow':
            case 'shrink':
                out.scale = Math.min(out.scale, easeOut(v))
                break
            case 'typewriter':
                out.reveal = Math.min(out.reveal, v)
                break
            case 'highlight':
                out.sweep = Math.min(out.sweep, easeOut(v))
                break
            default:
                out.fade = Math.min(out.fade, v)
        }
    }
    if(fadeIn > 0 && time < start + fadeIn) apply(props?.appear || 'fade', clamp01((time - start) / fadeIn))
    if(fadeOut > 0 && time > end - fadeOut) apply(props?.disappear || 'fade', clamp01((end - time) / fadeOut))
    return out
}

// How far (px) a slide moves a description's box ({ x, y }, bw × bh, placed in `frame` { left, top, width, height }):
// at k = 1 it is just outside the frame on its side, at 0 in its place.
export const slideOffset = (slide, box, bw, bh, frame) => {
    if(!slide || !(slide.k > 0)) return { dx: 0, dy: 0 }
    const k = slide.k
    switch(slide.side) {
        case 'left': return { dx: -k * (box.x + bw - frame.left), dy: 0 }
        case 'right': return { dx: k * (frame.left + frame.width - box.x), dy: 0 }
        case 'top': return { dx: 0, dy: -k * (box.y + bh - frame.top) }
        default: return { dx: 0, dy: k * (frame.top + frame.height - box.y) }
    }
}
