// Fades of the descriptions (roadmap item 15, first part): a fade in from a description's first keyframe and a fade out
// to its last one. Each is a duration in ms, stored in the description's props as `fadeIn` / `fadeOut`; 0 or missing
// means none, as in every project saved before 0.9.0. Pure (no Vue, no storage), so the editor (useCaptions.js), the
// timeline (timelineLook.js) and the export (useExport.js) work out the same thing.

export const FADE_DEFAULTS = { fadeIn: 0, fadeOut: 0 }

// The fades of a description that goes from `start` to `end` (ms): fades longer than the description together (it was
// made shorter after they were set) are shortened in proportion, so that they meet.
export const fadeDurations = (props, start, end) => {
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

// The description's opacity at `time`: from 0 at its first keyframe to 1 over the fade in, from 1 to 0 at its last
// keyframe over the fade out (linear, as a cross dissolve), 1 in between.
export const fadeOpacityAt = (props, start, end, time) => {
    const { fadeIn, fadeOut } = fadeDurations(props, start, end)
    let opacity = 1
    if(fadeIn > 0) opacity = Math.min(opacity, (time - start) / fadeIn)
    if(fadeOut > 0) opacity = Math.min(opacity, (end - time) / fadeOut)
    return Math.max(0, Math.min(1, opacity))
}
