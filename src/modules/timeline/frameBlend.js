// A trajectory frame between two of its frames (roadmap item 49, smooth trajectories): which two, how far between
// them, and the atoms' coordinates there (straight lines). Used by molstar/smoothModel.js; pure, checked in node.

// A 0-based position (10.25) in a trajectory of `count` frames: the frame before it (`index`) and how far towards the
// next one (`fraction`, 0 to below 1). Whole positions, and positions at or past the last frame, give fraction 0.
export const framePart = (position, count) => {
    if(!(count > 0) || !Number.isFinite(position)) return { index: 0, fraction: 0 }
    const clamped = Math.max(0, Math.min(position, count - 1))
    let index = Math.floor(clamped)
    let fraction = clamped - index
    // a hair from a whole frame: that frame (the rounding of a time on the timeline's step)
    if(fraction < 1e-6) fraction = 0
    if(fraction > 1 - 1e-6) {
        index = Math.min(index + 1, count - 1)
        fraction = 0
    }
    return { index, fraction }
}

// each of `a` and `b` (arrays of the same length: x, y or z of every atom) `fraction` of the way from a to b
export const blendCoordinates = (a, b, fraction) => {
    const out = new Float32Array(a.length)
    for(let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] - a[i]) * fraction
    return out
}
