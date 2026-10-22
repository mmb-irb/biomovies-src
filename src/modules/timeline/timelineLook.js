// How the timeline draws its bars and colours its keyframes (decided 2026-10-20, see
// docs/plans/melodic-frolicking-naur.md, "timeline look"):
// - clips: solid bars with rounded ends in their colour (clipColors.js: their structure's hue, in the tone of their place
//   along the row); a whole selected item -- clip, transition, fade or description, both keyframes selected (e.g.
//   Ctrl + click) -- is outlined in white;
// - keyframes: their clip's colour a little darker, no border (the `strokeThickness: 0` option, globals.js); white
//   when selected. A transition's keyframes take the colour of the clip they touch, the outer end of a fade the
//   colour of its clip -- read from the clips when drawing, so a split, a join or a re-association can no longer leave
//   a transition with another clip's colour (the colours used to be copied onto it when it was made);
// - transitions: a slimmer bar with a gradient from the outgoing clip's colour to the incoming one's; fades: a slimmer
//   bar from nothing to the clip's colour (its keyframe signs: keyframeGlyphs.js);
// - clips with an enabled trajectory, and transitions between two of them: diagonal stripes;
// - descriptions (and a transition left with no clip at all): neutral grey; a description's bar is as opaque as the
//   description along it (from 0.15 for none to 1): its appear / disappear effects (captionEffects.js, whichever they
//   are) as ramps at its ends, as the gradients of the clip fades, and its own opacity when it changes between its
//   keyframes (captionAnimation.js).
//
// animation-timeline-js draws a group as a plain rectangle in its group colour (`_renderGroupBounds`, called for every
// row) and offers no hook; like `_renderKeyframes` (keyframeGlyphs.js) it is a per-instance property, so it is
// replaced here. The keyframe colours are set on the model just before every redraw (`_redrawInternal`, wrapped),
// which the library then draws itself. Checked against animation-timeline-js 2.3.
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import globals from '@/globals'
import { keyframeColor, withAlpha, neutralColor, JOINT_INSET } from '@/modules/timeline/clipColors'
import { effectDurations } from '@/modules/captions/captionEffects'
import { captionStateAt, keyframeValues } from '@/modules/captions/captionAnimation'

const CLIP_RADIUS = 3
// the opacity of a description's bar where the description cannot be seen (not 0: the bar keeps showing where it is)
const FADE_END_ALPHA = 0.15
// stops of a description's bar along an eased change of its opacity
const DESCRIPTION_SAMPLES = 16
const JOINT_RADIUS = 2
const STRIPE_STEP = 6
const STRIPE_WIDTH = 2.2
const STRIPE_COLOR = 'rgba(0, 0, 0, 0.2)'
const SELECTED_OUTLINE = '#ffffff'

// a rounded rectangle path (the radius limited to the box, for bars zoomed out to a few pixels)
const roundedPath = (ctx, x, y, w, h, r) => {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2))
    ctx.beginPath()
    if(ctx.roundRect) ctx.roundRect(x, y, w, h, radius)
    else ctx.rect(x, y, w, h)
}

const stripes = (ctx, x, y, w, h, r) => {
    ctx.save()
    roundedPath(ctx, x, y, w, h, r)
    ctx.clip()
    ctx.strokeStyle = STRIPE_COLOR
    ctx.lineWidth = STRIPE_WIDTH
    ctx.beginPath()
    for(let sx = x - h; sx < x + w; sx += STRIPE_STEP) {
        ctx.moveTo(sx, y + h)
        ctx.lineTo(sx + h, y)
    }
    ctx.stroke()
    ctx.restore()
}

export default function installTimelineLook(timelineObject) {
    if(timelineObject.__withLook) return
    timelineObject.__withLook = true

    const { getClipColors, getAllRepresentations, getTransitionTrajectory, getAllCaptions } = structureStorage()
    const { getProperty } = structureSettings()

    // worked out once per redraw
    let look = null

    // whether a clip plays its trajectory
    const playsTrajectory = (clip) => look.trajectories && look.entries.get(clip)?.trajectory?.status === true

    // the clip whose colour a keyframe takes: its own; for a transition, the clip on its side; for the outer end of a
    // fade, the fade's clip; null for descriptions and for a transition with no clip left
    const clipOfKeyframe = (keyframe) => {
        if(keyframe.caption !== undefined) return null
        const entry = look.entries.get(keyframe.clip)
        if(!entry) return null
        if(entry.type !== 'trans') return entry.id
        const isStart = String(keyframe.id).endsWith('_1')
        return (isStart ? entry.init : entry.end) ?? entry.init ?? entry.end ?? null
    }

    const prepare = () => {
        const theme = getProperty('theme') === 'light' ? 'light' : 'dark'
        const entries = getAllRepresentations()
        look = {
            colors: getClipColors(),
            entries: new Map(entries.map(entry => [entry.id, entry])),
            trajectories: !!getProperty('isTraj'),
            neutral: neutralColor(theme),
            // transitions where the trajectory clearly changes speed (roadmap item 19, timeline/transitionFrames.js)
            mismatches: new Set(),
            warn: globals.themeColors.css['--notice-warn']?.[theme] || '#e0a84a',
            // the descriptions' props (their fades)
            captions: new Map((getAllCaptions() || []).map(caption => [caption.id, caption.props]))
        }
        if(look.trajectories) entries.forEach(entry => {
            if(entry.type === 'trans' && entry.init && entry.end && getTransitionTrajectory(entry.id)?.plan.mismatch) look.mismatches.add(entry.id)
        })
        ;(timelineObject._model?.rows || []).forEach(row => (row.keyframes || []).forEach(keyframe => {
            const clip = clipOfKeyframe(keyframe)
            const base = (clip && look.colors.get(clip)) || look.neutral
            if(!keyframe.style) keyframe.style = {}
            keyframe.style.fillColor = keyframeColor(base)
        }))
    }

    // A description's bar: neutral grey, as opaque as the description along it (the bar spans its two keyframes): ramping
    // up over the fade in and down over the fade out, and following its own opacity when that changes between its
    // keyframes. Stops where the slope changes (the ends of the fades), and along an eased change.
    const descriptionFill = (ctx, caption, keyframes, x, w) => {
        const start = keyframes[0]?.val
        const end = keyframes[keyframes.length - 1]?.val
        const props = look.captions.get(caption)
        if(!props || !(end > start)) return look.neutral
        const { fadeIn, fadeOut } = effectDurations(props, start, end)
        const first = keyframeValues(props, 'start').opacity
        const last = keyframeValues(props, 'end').opacity
        if(!fadeIn && !fadeOut && first === 1 && last === 1) return look.neutral
        const stops = new Set([0, 1, fadeIn / (end - start), 1 - fadeOut / (end - start)])
        if(first !== last) for(let i = 1; i < DESCRIPTION_SAMPLES; i++) stops.add(i / DESCRIPTION_SAMPLES)
        const gradient = ctx.createLinearGradient(x, 0, x + w, 0)
        ;[...stops].sort((p, q) => p - q).forEach(p => {
            const state = captionStateAt(props, start, end, start + p * (end - start))
            gradient.addColorStop(p, withAlpha(look.neutral, FADE_END_ALPHA + (1 - FADE_END_ALPHA) * state.opacity * state.presence))
        })
        return gradient
    }

    // a round "!" badge in the warning colour (a transition where the trajectory clearly changes speed)
    const warningBadge = (ctx, cx, cy, r) => {
        if(r < 3) return
        ctx.save()
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.fillStyle = look.warn
        ctx.fill()
        ctx.fillStyle = '#1b1b1b'
        ctx.font = `700 ${Math.round(r * 1.5)}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('!', cx, cy + r * 0.08)
        ctx.restore()
    }

    const drawGroup = (ctx, group) => {
        const size = group.size
        const keyframes = (group.keyframesViewModels || []).map(item => item.model).filter(Boolean)
        if(!size || !keyframes.length || !(size.width > 0)) return
        const { x, y, width: w, height: h } = size
        if(x + w < 0 || x > timelineObject._canvasClientWidth()) return

        const first = keyframes[0]
        const entry = first.caption === undefined ? look.entries.get(first.clip) : null
        // a whole item selected (both keyframes, e.g. Ctrl + click): outlined in white, around its own bar
        const outlineIfSelected = (by = y, bh = h, radius = CLIP_RADIUS) => {
            if(keyframes.length < 2 || !keyframes.every(keyframe => keyframe.selected)) return
            roundedPath(ctx, x - 1.5, by - 1.5, w + 3, bh + 3, radius + 1.5)
            ctx.strokeStyle = SELECTED_OUTLINE
            ctx.lineWidth = 1.6
            ctx.stroke()
        }

        // descriptions
        if(!entry) {
            roundedPath(ctx, x, y, w, h, CLIP_RADIUS)
            ctx.fillStyle = descriptionFill(ctx, first.caption, keyframes, x, w)
            ctx.fill()
            outlineIfSelected()
            return
        }

        // clips
        if(entry.type !== 'trans') {
            roundedPath(ctx, x, y, w, h, CLIP_RADIUS)
            ctx.fillStyle = look.colors.get(entry.id) || look.neutral
            ctx.fill()
            if(playsTrajectory(entry.id)) stripes(ctx, x, y, w, h, CLIP_RADIUS)
            outlineIfSelected()
            return
        }

        // transitions and fades: slimmer, a gradient between the colours of their sides
        const jy = y + JOINT_INSET
        const jh = Math.max(2, h - JOINT_INSET * 2)
        const from = entry.init ? look.colors.get(entry.init) : null
        const to = entry.end ? look.colors.get(entry.end) : null
        const gradient = ctx.createLinearGradient(x, 0, x + w, 0)
        if(from && to) {
            gradient.addColorStop(0, from)
            gradient.addColorStop(1, to)
        } else if(to) {
            // fade in: from nothing to the clip after it
            gradient.addColorStop(0, withAlpha(to, 0))
            gradient.addColorStop(1, to)
        } else if(from) {
            // fade out: from the clip before it to nothing
            gradient.addColorStop(0, from)
            gradient.addColorStop(1, withAlpha(from, 0))
        } else {
            gradient.addColorStop(0, look.neutral)
            gradient.addColorStop(1, look.neutral)
        }
        roundedPath(ctx, x, jy, w, jh, JOINT_RADIUS)
        ctx.fillStyle = gradient
        ctx.fill()
        if(from && to && playsTrajectory(entry.init) && playsTrajectory(entry.end)) stripes(ctx, x, jy, w, jh, JOINT_RADIUS)
        if(look.mismatches.has(entry.id)) warningBadge(ctx, x + w / 2, jy + jh / 2, Math.min(6.5, jh / 2, w / 2))
        outlineIfSelected(jy, jh, JOINT_RADIUS)
    }

    const originalRedraw = timelineObject._redrawInternal
    timelineObject._redrawInternal = function() {
        try {
            prepare()
        } catch (e) {
            console.warn(`timeline look: could not work out the colours (${e.message})`)
        }
        return originalRedraw.apply(this, arguments)
    }

    timelineObject._renderGroupBounds = (rowViewModel) => {
        const ctx = timelineObject._ctx
        if(!ctx || !look || !rowViewModel?.groupsViewModels) return
        const headerHeight = timelineObject._options?.headerHeight || 0
        ctx.save()
        // keep the bars out of the header when the rows scroll under it
        ctx.beginPath()
        ctx.rect(0, headerHeight, timelineObject._canvasClientWidth(), timelineObject._canvasClientHeight())
        ctx.clip()
        rowViewModel.groupsViewModels.forEach(group => {
            try {
                drawGroup(ctx, group)
            } catch (e) {
                console.warn(`timeline look: could not draw an item (${e.message})`)
            }
        })
        ctx.restore()
    }
}
