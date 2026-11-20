// Callout labels (roadmap item 24): a label set apart from its atom, with a line from a small ring on the atom to its
// text. Mol*'s labels are 3D text at the atom, so a callout is drawn over the picture instead: on the stage
// (components/representation/CalloutLabels.vue, where its text is dragged) and in the export (videos/useExport.js),
// by the same code here, so both look alike.
// - The label keeps its Mol* node (molstar/useMeasurements.js), drawn fully transparent (translateLabelProps): the
//   clips' and transitions' visibility and fades (useRepresentations.js setLabelsVisibility, transitionControls.js)
//   stay on it, and the callout shows as long as it, with its fade (the representation's alphaFactor).
// - Its atom is found from that node's selection (as useMeasurements.js lociListFromRef), on the structure as it is
//   now: the callout follows the camera, the trajectory and the transitions.
// - Where its text goes (`placement`; decided 2026-11-02, the roadmap's option C): 'auto' (the default), by itself just
//   outside the structure as the picture shows it, on the side of its atom (`turn`, `gap`: drawCalloutsNow); 'fixed',
//   at `offset` { x, y } from its atom, in heights of the picture (y downwards), where it was dragged. Either way the
//   text travels with the atom (decided 2026-10-30: a text fixed on the screen would see its line cross the structure
//   when it turns). The size of the text, the ring and the line are in pixels of the stage, scaled as the descriptions
//   in a video (`scale`: the video's height over the stage's).
// - One colour (the label's) for the text, the line, the ring and the text's border, with a dark edge to stand out on any
//   background; the label's background inside the border when it has one. The ring is drawn even when the atom is behind others.
import { Camera } from 'molstar/lib/mol-canvas3d/camera'
import { Viewport } from 'molstar/lib/mol-canvas3d/camera/util'
import { Vec3, Vec4 } from 'molstar/lib/mol-math/linear-algebra'
import { StructureElement } from 'molstar/lib/mol-model/structure'
import { PluginStateObject } from 'molstar/lib/mol-plugin-state/objects'
import structureStorage from '@/modules/structure/structureStorage'
import useEntityRefs from '@/modules/molstar/useEntityRefs'
import { calloutLook, pairTwins, between } from '@/modules/molstar/calloutTwins'
import commonUtils from '@/modules/utils/common'
import globals from '@/globals'

const { hex2rgba } = commonUtils()

// where a callout's text goes when it has no offset of its own (e.g. a label turned into one)
export const DEFAULT_CALLOUT_OFFSET = globals.calloutOffset
// how far a new label's text goes from its atom, in heights of the picture (calloutOffsetFor)
const NEW_CALLOUT_DISTANCE = 0.12
// the label's size (10 to 200, 100 by default: LabelsList.vue) to pixels of the stage: 100 -> 16 px
const FONT_PER_SIZE = 0.16
const MIN_FONT = 6
const RING = 4
const LINE = 1.5
const EDGE = 'rgba(0, 0, 0, 0.55)'

export const calloutFontSize = (size) => Math.max(MIN_FONT, (size ?? 100) * FONT_PER_SIZE)

let fontFamily = null
const calloutFontFamily = () => fontFamily || (fontFamily = getComputedStyle(document.body).fontFamily || 'sans-serif')

// A point of the structure to pixels of a W x H picture (from its top left), or null behind the camera: the stage's
// camera as the export's image pass uses it (mol-canvas3d/passes/image.js: its state copied, its viewport set, updated)
export const pictureProjector = (plugin, W, H) => {
    const camera = new Camera()
    Camera.copySnapshot(camera.state, plugin.canvas3d.camera.state)
    Viewport.set(camera.viewport, 0, 0, W, H)
    camera.update()
    const pv = camera.projectionView
    const p = Vec4()
    const v = Vec4()
    return (point) => {
        Vec4.set(p, point[0], point[1], point[2], 1)
        Vec4.transformMat4(v, p, pv)
        if(v[3] <= 0) return null
        return [(v[0] / v[3] + 1) / 2 * W, (1 - v[1] / v[3]) / 2 * H]
    }
}

// the atom of a label's Mol* node, where it is now (into `out`), or null; its location is kept while the structure
// stays the same object (a trajectory frame makes another)
const locations = new Map()
const atomPosition = (plugin, ref, out) => {
    const cells = plugin.state.data.cells
    const cell = cells.get(ref)
    const selection = cell && cells.get(cell.transform.parent)?.transform.params?.selections?.[0]
    const data = selection && cells.get(selection.ref)?.obj?.data
    if(!data) return null
    let kept = locations.get(ref)
    if(!kept || kept.data !== data || kept.bundle !== selection.bundle) {
        const location = StructureElement.Loci.getFirstLocation(StructureElement.Bundle.toLoci(selection.bundle, data))
        if(!location) return null
        kept = { data, bundle: selection.bundle, location }
        locations.set(ref, kept)
    }
    kept.location.unit.conformation.position(kept.location.element, out)
    return out
}

// how much of a label's Mol* node shows: 0 hidden, else its fade
const shownAlpha = (plugin, ref) => {
    const cell = plugin.state.data.cells.get(ref)
    const repr = cell?.obj?.data?.repr
    if(!repr || cell.state?.isHidden || !repr.state.visible) return 0
    return repr.state.alphaFactor ?? 1
}

// The structure as the picture shows it, for the callouts placed by themselves: the atoms of the representations shown
// now (each structure's sampled once, up to SAMPLE atoms; a trajectory frame is another structure), projected, their
// middle (`centre`, the mean: inside the outline) and their outline (`hull`, convex, clockwise or not) and how far it
// goes from the middle (`radius`). Null when nothing is shown.
const SAMPLE = 4000
const sampled = new WeakMap()
const positionsOf = (structure) => {
    let kept = sampled.get(structure)
    if(kept) return kept
    const stride = Math.max(1, Math.ceil(structure.elementCount / SAMPLE))
    const out = new Float32Array(Math.ceil(structure.elementCount / stride) * 3 + 3)
    const v = Vec3()
    let n = 0
    let i = 0
    for(const unit of structure.units) {
        const { elements } = unit
        for(let j = 0; j < elements.length; j++, i++) {
            if(i % stride) continue
            unit.conformation.position(elements[j], v)
            out[n++] = v[0]
            out[n++] = v[1]
            out[n++] = v[2]
        }
    }
    kept = out.subarray(0, n)
    sampled.set(structure, kept)
    return kept
}
const shownStructures = (plugin) => {
    const structures = new Set()
    plugin.state.data.cells.forEach(cell => {
        const obj = cell.obj
        if(!obj || !PluginStateObject.Molecule.Structure.Representation3D.is(obj)) return
        const repr = obj.data.repr
        if(cell.state?.isHidden || !repr?.state.visible || !(repr.state.alphaFactor > 0)) return
        if(obj.data.sourceData) structures.add(obj.data.sourceData)
    })
    return [...structures]
}
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
// Andrew's monotone chain
const convexHull = (points) => {
    const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const half = (list) => {
        const out = []
        for(const p of list) {
            while(out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
            out.push(p)
        }
        out.pop()
        return out
    }
    return [...half(sorted), ...half(sorted.slice().reverse())]
}
const outlineNow = (plugin, project) => {
    const points = []
    let sx = 0
    let sy = 0
    const point = [0, 0, 0]
    for(const structure of shownStructures(plugin)) {
        const positions = positionsOf(structure)
        for(let k = 0; k < positions.length; k += 3) {
            point[0] = positions[k]
            point[1] = positions[k + 1]
            point[2] = positions[k + 2]
            const p = project(point)
            if(!p) continue
            points.push(p)
            sx += p[0]
            sy += p[1]
        }
    }
    if(points.length < 3) return null
    const centre = [sx / points.length, sy / points.length]
    const hull = convexHull(points)
    if(hull.length < 3) return null
    let radius = 0
    let minX = Infinity
    let maxX = -Infinity
    for(const p of hull) {
        radius = Math.max(radius, Math.hypot(p[0] - centre[0], p[1] - centre[1]))
        minX = Math.min(minX, p[0])
        maxX = Math.max(maxX, p[0])
    }
    return { hull, centre, radius, halfWidth: (maxX - minX) / 2 }
}
// how far, from `origin` along `u` (a unit vector), the outline is (its farthest crossing; 0: none)
const exitDistance = (outline, u, origin) => {
    const { hull } = outline
    const centre = origin
    let far = 0
    for(let i = 0; i < hull.length; i++) {
        const p = hull[i]
        const q = hull[(i + 1) % hull.length]
        const ex = q[0] - p[0]
        const ey = q[1] - p[1]
        const denom = u[0] * ey - u[1] * ex
        if(Math.abs(denom) < 1e-9) continue
        const wx = p[0] - centre[0]
        const wy = p[1] - centre[1]
        const t = (wx * ey - wy * ex) / denom
        const s = (wx * u[1] - wy * u[0]) / denom
        if(s >= 0 && s <= 1 && t > far) far = t
    }
    return far
}
// Placed by itself ('auto', the default; 'fixed': where it was dragged, `offset`): the text goes to the side of the
// structure its atom is on, left or right, at the atom's height (from the structure's middle line at that height),
// tilted up or down by `turn` (radians, up to straight up or down, set by dragging it; up stays up on either side), just
// outside the outline (or beyond the atom, when the atom is outside it), `gap` heights of the picture further (set by
// dragging it nearer or further). Within NEAR_MIDDLE of the outline's half width from the middle line, the text goes
// from its place on one side to its place on the other, eased (smoothstep) on the atom's distance from the line: an atom
// crossing in front of or behind the structure takes its text across, at its height, starting and stopping gently.
// (Decided 2026-11-03: the text used to go from the middle through its atom, and an atom passing above or below the
// middle took it round over the top; then the crossing was linear, and the text, still while the atom came in, set off
// at full speed and stopped dead on the other side: it looked pulled and pushed.)
const NEAR_MIDDLE = 0.75
export const DEFAULT_CALLOUT_GAP = globals.calloutGap
const MAX_TURN = Math.PI / 2
const placementOf = (props) => props.placement === 'fixed' ? 'fixed' : 'auto'
const wayOut = (side, turn) => [side * Math.cos(turn), -Math.sin(turn)]
const halfExtent = (u, w, h) => Math.abs(u[0]) * w / 2 + Math.abs(u[1]) * h / 2
// the distance from `origin` along `u` where a text's box starts: past the outline and past the atom, the larger of the
// two taken softly (within `soft` px of each other), so that a text following its atom out of the outline, or stopping
// as it comes in, changes speed gently
const startDistance = (outline, at, u, origin, soft = 0) => {
    const a = exitDistance(outline, u, origin)
    const b = (at[0] - origin[0]) * u[0] + (at[1] - origin[1]) * u[1]
    return soft > 0 ? (a + b + Math.sqrt((a - b) * (a - b) + soft * soft)) / 2 : Math.max(a, b)
}
// how soft (heights of the picture)
const SOFT_START = 0.04
const smoothstep = (t) => t * t * (3 - 2 * t)
export const autoCentre = (outline, at, props, w, h, H) => {
    const origin = [outline.centre[0], at[1]]
    const turn = Math.max(-MAX_TURN, Math.min(MAX_TURN, props.turn || 0))
    const extra = (props.gap ?? DEFAULT_CALLOUT_GAP) * H
    // its place on one side (1 right, -1 left)
    const placeOn = (side) => {
        const u = wayOut(side, turn)
        const out = startDistance(outline, at, u, origin, SOFT_START * H) + extra + halfExtent(u, w, h)
        return { u, cx: origin[0] + u[0] * out, cy: origin[1] + u[1] * out }
    }
    const dx = at[0] - outline.centre[0]
    const near = Math.max(outline.halfWidth * NEAR_MIDDLE, 1e-6)
    if(dx >= near) return placeOn(1)
    if(dx <= -near) return placeOn(-1)
    const right = placeOn(1)
    const left = placeOn(-1)
    const k = smoothstep((dx / near + 1) / 2)
    return { u: k >= 0.5 ? right.u : left.u, cx: left.cx + k * (right.cx - left.cx), cy: left.cy + k * (right.cy - left.cy) }
}

// A callout placed by itself, dragged to (cx, cy) in its picture (a box drawCalloutsNow returned): the `turn` and `gap`
// that place it there now (or as near as they can), found from a first guess (as out of the middle) by Gauss-Newton
// steps on autoCentre, and `miss`, how far from (cx, cy) they place it (px): a place inside the structure cannot be
// reached (the text stays outside it), and the steps then end at their limits (straight up or down, the largest gap),
// off the picture (CalloutLabels.vue makes such a text fixed where it was let go instead)
export const autoPlacementAt = (box, cx, cy, H) => {
    const { outline, at, w, h } = box
    if(!outline) return null
    const clampTurn = (t) => Math.max(-MAX_TURN, Math.min(MAX_TURN, t))
    const clampGap = (g) => Math.max(0, Math.min(0.5, g))
    const side = at[0] < outline.centre[0] ? -1 : 1
    const vx = cx - outline.centre[0]
    const vy = cy - at[1]
    let turn = clampTurn(Math.atan2(-vy, side * vx))
    let gap = DEFAULT_CALLOUT_GAP
    const miss = (t, g) => {
        const placed = autoCentre(outline, at, { turn: t, gap: g }, w, h, H)
        return [placed.cx - cx, placed.cy - cy]
    }
    for(let i = 0; i < 40; i++) {
        const f = miss(turn, gap)
        if(Math.hypot(f[0], f[1]) < 0.05) break
        const et = 1e-4
        const eg = 1e-4
        const ft = miss(clampTurn(turn + et), gap)
        const fg = miss(turn, gap + eg)
        const a = (ft[0] - f[0]) / et
        const c = (ft[1] - f[1]) / et
        const b = (fg[0] - f[0]) / eg
        const d = (fg[1] - f[1]) / eg
        // least squares: (J^T J + damping) step = -J^T f
        const jtj = [a * a + c * c + 1e-6, a * b + c * d, b * b + d * d + 1e-6]
        const jtf = [a * f[0] + c * f[1], b * f[0] + d * f[1]]
        const det = jtj[0] * jtj[2] - jtj[1] * jtj[1]
        if(Math.abs(det) < 1e-12) break
        turn = clampTurn(turn - (jtj[2] * jtf[0] - jtj[1] * jtf[1]) / det)
        gap = clampGap(gap - (jtj[0] * jtf[1] - jtj[1] * jtf[0]) / det)
    }
    const round = (value) => Math.round(value * 1000) / 1000
    const [mx, my] = miss(round(turn), round(gap))
    return { turn: round(turn), gap: round(gap), miss: Math.hypot(mx, my) }
}

// where each callout's text was last drawn on the stage, from its atom in heights of it: a callout placed by itself and
// turned into a fixed one stays there (labelsAndMeasurements.js changeLabel)
export const lastCalloutOffsets = new Map()

const boxesOverlap = (a, b, margin) => a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin

// A text placed by itself, centred at (cx, cy) and w x h, that would cover `other` (a box drawn before it): moved straight
// away from other's centre, just out of it (the boxes `margin` apart), leaning downwards the deeper it is in (LEAN), so
// that two texts meeting head-on go round each other instead of through. Continuous in where the texts are: a text
// touching another is not moved, and the move grows from nothing as they come together. (The steps of 0.6 heights
// outwards used before made a text jump past another the moment they touched: the user's E71 and K53, 2026-11-04.)
// Such a move must have one point where its way round is undecided (the lean's balance, a third of a height above
// other's middle): there the text would swing round at once; within BALANCE of it the move fades out instead, and the
// two texts overlap a little for a moment. Returns the new centre, or null when the two do not overlap. Pure: checked in
// node.
const LEAN = 0.5
const BALANCE = 0.2
export const clearOf = (cx, cy, w, h, other, margin) => {
    const ex = (w + other.w) / 2 + margin
    const ey = (h + other.h) / 2 + margin
    const ox = other.x + other.w / 2
    const oy = other.y + other.h / 2
    const rx = cx - ox
    const ry = cy - oy
    const depth = 1 - Math.max(Math.abs(rx) / ex, Math.abs(ry) / ey)
    if(depth <= 0) return null
    const dy = ry + LEAN * ey * depth
    const k = 1 / Math.max(Math.abs(rx) / ex, Math.abs(dy) / ey, 1e-9)
    const near = Math.hypot(rx / ex, dy / ey) / BALANCE
    const f = near >= 1 ? 1 : smoothstep(near)
    return [cx + (ox + rx * k - cx) * f, cy + (oy + dy * k - cy) * f]
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// The point of whole pixels of the screen or the video nearest (x, y), in the context's units: the browser draws a
// text's letters on whole pixels, so a box moving by parts of a pixel would move round its text; a box on whole pixels
// moves with it (the ring and the line stay where the atom is)
const onWholePixels = (ctx, x, y) => {
    const m = ctx.getTransform?.()
    if(!m || m.b || m.c || !m.a || !m.d) return [x, y]
    return [(Math.round(m.a * x + m.e) - m.e) / m.a, (Math.round(m.d * y + m.f) - m.f) / m.d]
}

// Draws the callouts shown now on a 2D context of a W x H picture; `scale`: pixels of the picture per pixel of the
// stage; `dragged`: offsets of texts being dragged (CalloutLabels.vue), by label id, from their atom in heights of the
// picture. A text placed by itself that would cover one drawn before it moves round it (clearOf). Returns their text boxes:
// { id, source (the clip's label a transition's copy is of), clip, placement, x, y, w, h, cx, cy, at, outline }.
export const drawCalloutsNow = (plugin, ctx, W, H, scale = 1, dragged = null) => {
    if(!plugin?.canvas3d) return []
    const { getAllRepresentations } = structureStorage()
    const { getRef } = useEntityRefs()
    const project = pictureProjector(plugin, W, H)
    const entries = getAllRepresentations() || []
    // the clip each label is in (a transition's copy is of one of them)
    const clipOfLabel = new Map()
    for(const entry of entries) if(entry.type === 'clip') for(const label of entry.labels || []) clipOfLabel.set(label.id, entry.id)
    // the callouts shown now, in drawing order
    const items = []
    for(const entry of entries) {
        for(const label of entry.labels || []) {
            const props = label.properties
            if(!props?.callout) continue
            const ref = getRef(label.id)
            if(!ref) continue
            const alpha = shownAlpha(plugin, ref)
            if(alpha <= 0) continue
            const point = Vec3()
            if(!atomPosition(plugin, ref, point)) continue
            const at = project(point)
            if(!at) continue
            const source = label.copy_of || null
            const origin = source ? (clipOfLabel.get(source) || null) : null
            items.push({ entry: entry.id, label, props, alpha, at, source, atom: props.selection || null, origin, incoming: !!origin && origin === entry.end, look: calloutLook(props) })
        }
    }
    // a transition's two copies of one label (its two clips label the same atom) drawn as one (calloutTwins.js)
    const twins = pairTwins(items)
    let outline
    const boxes = []
    const centres = []
    // a callout's text: its font, padding and box size (the context's font set to it)
    const measure = (item) => {
        const font = calloutFontSize(item.props.size) * scale
        const pad = font * 0.35
        ctx.font = `${font}px ${calloutFontFamily()}`
        return { font, pad, w: ctx.measureText(item.props.text || '').width + 2 * pad, h: font * 1.2 + 2 * pad }
    }
    // where its text goes by itself, alone: its offset (fixed, or being dragged) or out of the structure (auto)
    const ownCentre = (item, w, h) => {
        const { props, at, source, label } = item
        const placement = placementOf(props)
        if(placement === 'auto' && outline === undefined) outline = outlineNow(plugin, project)
        const held = dragged?.get(source || label.id)
        if(held || placement === 'fixed' || !outline) {
            const offset = held || props.offset || DEFAULT_CALLOUT_OFFSET
            return { centre: [at[0] + offset.x * H, at[1] + offset.y * H], auto: false }
        }
        const placed = autoCentre(outline, at, props, w, h, H)
        return { centre: [placed.cx, placed.cy], auto: true }
    }
    items.forEach((item, i) => {
        const twin = twins[i]
        if(twin.skip) return
        const { label, props, at, source } = item
        ctx.save()
        const { font, pad, w, h } = measure(item)
        let cx
        let cy
        if(twin.follows) {
            // drawn where the first of its pair is: one fades into the other there
            [cx, cy] = centres[twin.partner]
        } else {
            let { centre, auto } = ownCentre(item, w, h)
            if(twin.partner !== undefined) {
                // the first of a pair: on its way from the first clip's place to the second's, as the transition goes
                const other = items[twin.partner]
                const size = measure(other)
                const theirs = ownCentre(other, size.w, size.h)
                centre = between(centre, theirs.centre, twin.t)
                auto = auto || theirs.auto
                ctx.font = `${font}px ${calloutFontFamily()}`
            }
            [cx, cy] = centre
            // a text placed by itself clear of the texts drawn before it, round each it would cover
            if(auto) {
                for(let tries = 0; tries < 8; tries++) {
                    const other = boxes.find(box => boxesOverlap(box, { x: cx - w / 2, y: cy - h / 2, w, h }, 2 * scale))
                    const moved = other && clearOf(cx, cy, w, h, other, 2 * scale)
                    if(!moved) break
                    cx = moved[0]
                    cy = moved[1]
                }
            }
        }
        centres[i] = [cx, cy]
        const [x, y] = onWholePixels(ctx, cx - w / 2, cy - h / 2)
        cx = x + w / 2
        cy = y + h / 2
        const box = { id: label.id, source, clip: item.entry, placement: placementOf(props), x, y, w, h, cx, cy, at, outline: outline || null }
        drawOne(ctx, box, props, twin.alpha, font, pad, scale)
        ctx.restore()
        if(!twin.follows) boxes.push(box)
        lastCalloutOffsets.set(label.id, { x: Math.round((cx - at[0]) / H * 1000) / 1000, y: Math.round((cy - at[1]) / H * 1000) / 1000 })
    })
    return boxes
}

// one callout: the ring on its atom, the line to its text's box, the box's border and background, the text
const drawOne = (ctx, box, props, alpha, font, pad, scale) => {
    const { at, x, y, w, h, cy } = box
    const text = props.text || ''
    ctx.globalAlpha = alpha
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const ring = RING * scale
    // the line, from the ring's edge to the nearest point of the text's box (none when the ring is in it)
    const nx = clamp(at[0], x, x + w)
    const ny = clamp(at[1], y, y + h)
    const d = Math.hypot(nx - at[0], ny - at[1])
    const shape = new Path2D()
    shape.arc(at[0], at[1], ring, 0, 2 * Math.PI)
    if(d > ring) {
        shape.moveTo(at[0] + (nx - at[0]) / d * ring, at[1] + (ny - at[1]) / d * ring)
        shape.lineTo(nx, ny)
    }
    // the text's border, as the line
    shape.rect(x, y, w, h)
    ctx.strokeStyle = EDGE
    ctx.lineWidth = (LINE + 2) * scale
    ctx.stroke(shape)
    ctx.strokeStyle = props.color || '#ffffff'
    ctx.lineWidth = LINE * scale
    ctx.stroke(shape)
    // the box (the label's background, as its 3D one: half transparent) and the text, with a dark edge
    if(props.opaque && props.background) {
        ctx.fillStyle = hex2rgba(props.background, 0.5)
        ctx.fillRect(x, y, w, h)
    }
    ctx.lineWidth = 2 * scale
    ctx.strokeStyle = EDGE
    ctx.strokeText(text, x + pad, cy)
    ctx.fillStyle = props.color || '#ffffff'
    ctx.fillText(text, x + pad, cy)
}

// A new label's offset: its text away from the structure's middle as the stage shows it, so it sits outside it
export const calloutOffsetFor = (plugin, atom) => {
    const canvas = plugin?.canvas3d?.webgl?.gl?.canvas
    const W = canvas?.clientWidth
    const H = canvas?.clientHeight
    const center = plugin?.canvas3d?.boundingSphereVisible?.center
    if(!W || !H || !center || !atom) return { ...DEFAULT_CALLOUT_OFFSET }
    const project = pictureProjector(plugin, W, H)
    const a = project(atom)
    const c = project(center)
    if(!a || !c) return { ...DEFAULT_CALLOUT_OFFSET }
    const dx = a[0] - c[0]
    const dy = a[1] - c[1]
    const d = Math.hypot(dx, dy)
    if(d < 1) return { ...DEFAULT_CALLOUT_OFFSET }
    const round = (value) => Math.round(value * 1000) / 1000
    return { x: round(dx / d * NEW_CALLOUT_DISTANCE), y: round(dy / d * NEW_CALLOUT_DISTANCE) }
}
