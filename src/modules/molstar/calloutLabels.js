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
    for(const p of hull) radius = Math.max(radius, Math.hypot(p[0] - centre[0], p[1] - centre[1]))
    return { hull, centre, radius }
}
// how far, from the middle along `u` (a unit vector), the outline is
const exitDistance = (outline, u) => {
    const { hull, centre } = outline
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
const rotate = (u, angle) => {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return [u[0] * c - u[1] * s, u[0] * s + u[1] * c]
}

// Placed by itself ('auto', the default; 'fixed': where it was dragged, `offset`): the text goes from the structure's
// middle through its atom (`u`), turned by `turn` (radians, set by dragging it to a side), just outside the outline (or
// beyond the atom, when the atom is outside it), `gap` heights of the picture further (set by dragging it nearer or
// further). Close to the middle (within NEAR_MIDDLE of the outline's radius) the text is on the straight line between
// the places it would have on either side, in step with the atom: an atom crossing the middle takes its text across the
// structure with it, from one side to the other (it used to swing over the top, decided against 2026-11-02).
const NEAR_MIDDLE = 0.5
const UP = [0, -1]
export const DEFAULT_CALLOUT_GAP = globals.calloutGap
const MAX_TURN = Math.PI / 2
const placementOf = (props) => props.placement === 'fixed' ? 'fixed' : 'auto'
// the way out through the atom, its distance from the middle and the distance under which the text is drawn in
const radial = (outline, at) => {
    const dx = at[0] - outline.centre[0]
    const dy = at[1] - outline.centre[1]
    const d = Math.hypot(dx, dy)
    return { base: d > 1e-6 ? [dx / d, dy / d] : UP, d, near: outline.radius * NEAR_MIDDLE }
}
const halfExtent = (u, w, h) => Math.abs(u[0]) * w / 2 + Math.abs(u[1]) * h / 2
// the distance from the middle along `u` where a text's box starts: past the outline and past the atom
const startDistance = (outline, at, u) => Math.max(exitDistance(outline, u), (at[0] - outline.centre[0]) * u[0] + (at[1] - outline.centre[1]) * u[1])
// how far from the middle along `u` the text's centre goes, before the drawing in close to the middle: as for an atom
// at least `near` out
const outDistance = (outline, at, u, near, d, extra) => {
    const reach = d >= near ? at : [outline.centre[0] + (at[0] - outline.centre[0]) / Math.max(d, 1e-6) * near, outline.centre[1] + (at[1] - outline.centre[1]) / Math.max(d, 1e-6) * near]
    return startDistance(outline, reach, u) + extra
}
const autoCentre = (outline, at, props, w, h, H) => {
    const { base, d, near } = radial(outline, at)
    const u = rotate(base, props.turn || 0)
    const out = outDistance(outline, at, u, near, d, (props.gap ?? DEFAULT_CALLOUT_GAP) * H + halfExtent(u, w, h))
    const along = d >= near ? out : out * d / near
    return { u, cx: outline.centre[0] + u[0] * along, cy: outline.centre[1] + u[1] * along }
}

// A callout placed by itself, dragged to (cx, cy) in its picture (a box drawCalloutsNow returned): its new `turn` and
// `gap`, as the picture is now
export const autoPlacementAt = (box, cx, cy, H) => {
    const { outline, at, w, h } = box
    if(!outline) return null
    const { base, d, near } = radial(outline, at)
    const vx = cx - outline.centre[0]
    const vy = cy - outline.centre[1]
    const turn = Math.max(-MAX_TURN, Math.min(MAX_TURN, Math.atan2(base[0] * vy - base[1] * vx, base[0] * vx + base[1] * vy)))
    const u = rotate(base, turn)
    const along = vx * u[0] + vy * u[1]
    // drawn in close to the middle: the distance it stands for out there
    const out = d >= near ? along : along * near / Math.max(d, 1)
    const gap = (out - outDistance(outline, at, u, near, d, 0) - halfExtent(u, w, h)) / H
    const round = (value) => Math.round(value * 1000) / 1000
    return { turn: round(turn), gap: round(Math.max(0, Math.min(0.5, gap))) }
}

// where each callout's text was last drawn on the stage, from its atom in heights of it: a callout placed by itself and
// turned into a fixed one stays there (labelsAndMeasurements.js changeLabel)
export const lastCalloutOffsets = new Map()

const boxesOverlap = (a, b, margin) => a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// Draws the callouts shown now on a 2D context of a W x H picture; `scale`: pixels of the picture per pixel of the
// stage; `dragged`: offsets of texts being dragged (CalloutLabels.vue), by label id, from their atom in heights of the
// picture. A text placed by itself that would cover one drawn before it moves further out. Returns their text boxes:
// { id, source (the clip's label a transition's copy is of), clip, placement, x, y, w, h, cx, cy, at, outline }.
export const drawCalloutsNow = (plugin, ctx, W, H, scale = 1, dragged = null) => {
    if(!plugin?.canvas3d) return []
    const { getAllRepresentations } = structureStorage()
    const { getRef } = useEntityRefs()
    const project = pictureProjector(plugin, W, H)
    const point = Vec3()
    let outline
    const boxes = []
    for(const entry of getAllRepresentations() || []) {
        for(const label of entry.labels || []) {
            const props = label.properties
            if(!props?.callout) continue
            const ref = getRef(label.id)
            if(!ref) continue
            const alpha = shownAlpha(plugin, ref)
            if(alpha <= 0) continue
            if(!atomPosition(plugin, ref, point)) continue
            const at = project(point)
            if(!at) continue
            const source = label.copy_of || null
            const placement = placementOf(props)
            if(placement === 'auto' && outline === undefined) outline = outlineNow(plugin, project)
            const text = props.text || ''
            const font = calloutFontSize(props.size) * scale
            const pad = font * 0.35
            ctx.save()
            ctx.font = `${font}px ${calloutFontFamily()}`
            const w = ctx.measureText(text).width + 2 * pad
            const h = font * 1.2 + 2 * pad
            const held = dragged?.get(source || label.id)
            let cx
            let cy
            if(held || placement === 'fixed' || !outline) {
                const offset = held || props.offset || DEFAULT_CALLOUT_OFFSET
                cx = at[0] + offset.x * H
                cy = at[1] + offset.y * H
            } else {
                const placed = autoCentre(outline, at, props, w, h, H)
                cx = placed.cx
                cy = placed.cy
                // clear of the texts drawn before it: further out, a bit at a time
                for(let tries = 0; tries < 12 && boxes.some(other => boxesOverlap(other, { x: cx - w / 2, y: cy - h / 2, w, h }, 2 * scale)); tries++) {
                    cx += placed.u[0] * h * 0.6
                    cy += placed.u[1] * h * 0.6
                }
            }
            const box = { id: label.id, source, clip: entry.id, placement, x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, at, outline: outline || null }
            drawOne(ctx, box, props, alpha, font, pad, scale)
            ctx.restore()
            boxes.push(box)
            lastCalloutOffsets.set(label.id, { x: Math.round((cx - at[0]) / H * 1000) / 1000, y: Math.round((cy - at[1]) / H * 1000) / 1000 })
        }
    }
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
