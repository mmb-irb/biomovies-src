// Custom glyphs for the keyframes of transitions and fades in the timeline.
//
// animation-timeline-js only draws four keyframe shapes (none, rhomb, circle, rect) and has no image or
// custom-renderer hook. Its `_renderKeyframes` is a per-instance property, though, so installKeyframeGlyphs
// wraps it: during the original call the keyframes that get a glyph have their shape set to a value the
// library does not know (it then draws nothing for them), and right after it the glyphs are drawn at the
// same positions. The swap is synchronous and undone at once, so hit-testing and the rectangle selection
// (which read `style.shape` on their own, later) keep working with the real rect/circle geometry.
//
// The glyphs are SVG path data (see GLYPH_PATHS) drawn with Path2D, so they
// take the keyframe's own colour (the colour of its clip) and the selected colour like any other keyframe.
// They are derived from what each keyframe is (getKeyframeInfo + its transition's init/end), not stored in
// the project, so projects saved before this get them too.

// Path data in pixels, with the origin at the keyframe's own time position and the vertical centre of the row.
// Every glyph is drawn on ONE side of its keyframe, inside its own item (or, for the outer end of a fade, at its
// border, just outside), so it never covers the clip keyframe (rhomb) at the same time. Only the height is scaled,
// from the 30 px these paths are drawn for to the keyframe's own box.
// The paths span 28 px (-14..14).
const PATH_HEIGHT = 28

const GLYPH_PATHS = {
    // first keyframe of a transition (at the end of the outgoing clip): a tip pointing into the transition (as wide as the fade ends)
    'transition-start': 'M0 -14 L8 0 L0 14 Z',
    // last keyframe of a transition (at the start of the incoming clip): the mirror
    'transition-end': 'M0 -14 L-8 0 L0 14 Z',
    // outer keyframe of a fade in: a ramp rising from nothing to full height, at the fade's left border
    'fade-in': 'M0 -14 L0 14 L-10 14 Z',
    // outer keyframe of a fade out: a ramp falling from full height to nothing, at the fade's right border
    'fade-out': 'M0 -14 L0 14 L10 14 Z'
}

// height of the outer end of a fade, whose real shape is the small circle (same as a transition's)
const CIRCLE_GLYPH_HEIGHT = 30

// parses any canvas colour (hex or rgb/rgba) into [r, g, b]
const toRgb = (ctx, color) => {
    ctx.fillStyle = '#000'
    ctx.fillStyle = color
    const c = ctx.fillStyle
    if(c.startsWith('#')) return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
    return (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number)
}

// the border of a glyph: its own colour halfway towards the row background, i.e. the slightly heavier tone of the
// clip colour that the library's rhombs show around them
const borderColor = (ctx, color, background) => {
    const a = toRgb(ctx, color)
    const b = toRgb(ctx, background)
    return `rgb(${a.map((v, i) => Math.round(v * 0.5 + b[i] * 0.5)).join(', ')})`
}

let paths = null
const getPaths = () => {
    if(!paths) paths = Object.fromEntries(Object.entries(GLYPH_PATHS).map(([name, d]) => [name, new Path2D(d)]))
    return paths
}

// `resolveGlyph(keyframe)` returns one of the GLYPH_PATHS names, or null to leave the keyframe as it is
export default function installKeyframeGlyphs(timelineObject, resolveGlyph) {
    const original = timelineObject._renderKeyframes
    if(!original || original.__withGlyphs) return

    const wrapped = function() {
        // keyframes that get a glyph, and their real shape to put back
        const swapped = []
        timelineObject._forEachKeyframe((viewModel) => {
            const keyframe = viewModel.model
            const glyph = keyframe && keyframe.style && resolveGlyph(keyframe)
            if(!glyph) return
            swapped.push({ keyframe, shape: keyframe.style.shape, glyph })
            keyframe.style.shape = 'glyph'
        })
        try {
            original()
        } finally {
            swapped.forEach(item => { item.keyframe.style.shape = item.shape })
        }
        if(swapped.length) drawGlyphs(timelineObject, new Map(swapped.map(item => [item.keyframe, item.glyph])))
    }
    wrapped.__withGlyphs = true
    timelineObject._renderKeyframes = wrapped
}

const drawGlyphs = (timelineObject, glyphByKeyframe) => {
    const ctx = timelineObject._ctx
    if(!ctx) return
    const options = timelineObject._options || {}
    const headerHeight = options.headerHeight || 0
    const selectedColor = options.rowsStyle?.keyframesStyle?.selectedFillColor || 'DarkOrange'
    const rowColor = options.rowsStyle?.fillColor || '#252526'
    const glyphs = getPaths()

    timelineObject._forEachKeyframe((viewModel) => {
        const keyframe = viewModel.model
        const glyph = glyphByKeyframe.get(keyframe)
        const size = viewModel.size
        if(!glyph || !size) return

        // the keyframe's time position and row centre, from the box the library computed for the real shape (a
        // rect's size is its top-left corner, a circle's its centre)
        const isRect = viewModel.shape === 'rect'
        const kx = isRect ? size.x + size.width / 2 : size.x
        // vertically the glyph fills exactly the bar of its clip/transition (its group), minus the border's outer
        // half; the keyframe's own box (30 px rect / small circle) is taller than the bar
        const group = viewModel.groupViewModel?.size
        const ky = group ? group.y + group.height / 2 : (isRect ? size.y + size.height / 2 : size.y)
        const height = group ? group.height - 1 : (isRect ? size.height : CIRCLE_GLYPH_HEIGHT)
        // outside the visible area (the library's own bounds check is not reachable from here)
        if(kx + 10 < 0 || kx - 10 > timelineObject._canvasClientWidth()) return

        ctx.save()
        // keep the glyph out of the header when the rows scroll under it
        ctx.beginPath()
        ctx.rect(0, headerHeight, timelineObject._canvasClientWidth(), timelineObject._canvasClientHeight())
        ctx.clip()
        ctx.translate(kx, ky)
        // scale the path, not the context, so the border keeps its width
        const path = new Path2D()
        path.addPath(glyphs[glyph], new DOMMatrix().scale(1, height / PATH_HEIGHT))
        const fill = keyframe.selected ? selectedColor : (keyframe.style?.fillColor || selectedColor)
        ctx.strokeStyle = borderColor(ctx, fill, rowColor)
        ctx.fillStyle = fill
        ctx.fill(path)
        ctx.lineWidth = 1
        ctx.lineJoin = 'round'
        ctx.stroke(path)
        ctx.restore()
    })
}
