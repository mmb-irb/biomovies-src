// Timeline zoom with the mouse wheel / trackpad (installed by Timeline.vue on the animation-timeline-js instance).
//
// The library's own Ctrl/Cmd + wheel zoom (animation-timeline-js 2.3, _handleWheelEvent / _zoom) had two problems:
// - abrupt: every wheel event changed the zoom by a fixed 10 % whatever its size, in one jump, so spinning the wheel
//   (many events, macOS accelerates them) or pinching jumped;
// - it did not keep the time under the mouse in place: it zoomed around a point pushed further right than the mouse
//   (20 % of the distance to the centre) and ignored the left margin, so with the mouse on the right the clips slid out
//   of view.
// Here the time under the mouse stays under the mouse, and:
// - mouse wheel (Ctrl or Cmd held): about 8 % per notch (Chromium reports 40 px per notch on macOS, 100 on Windows;
//   acceleration gives more), eased over a few frames instead of one jump;
// - trackpad pinch (Chromium sends it as wheel events with ctrlKey set while the Ctrl key is NOT down, with
//   deltaY = -100 * ln(scale)): follows the fingers exactly, no easing.
// The library's `_zoom` (Zoom tool clicks, zoomIn/zoomOut) is replaced by the same anchored zoom. A horizontal swipe
// (trackpad) scrolls the timeline sideways: the library cancelled it (its wheel handler only scrolls vertically).
//
// Uses a few internals of the library (`_zoom`, `_setZoom`, `_rescaleInternal`, `_leftMargin`, `_canvas`,
// `_controlKeyPressed`), checked against animation-timeline-js 2.3.

// mouse wheel: zoom factor per wheel pixel (40 px notch: ~8 %), at most this much per event
const WHEEL_PER_PIXEL = 0.002
const WHEEL_MAX_STEP = 1.3
// pinch: Chromium's own scale <-> deltaY relation, so the timeline follows the fingers
const PINCH_PER_PIXEL = 0.01
// easing: fraction of the remaining zoom change applied per animation frame
const EASE = 0.35

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)

// wheel deltas in pixels (deltaMode: 0 pixels, 1 lines, 2 pages)
const toPixels = (delta, mode, pageSize) => mode === 1 ? delta * 16 : mode === 2 ? delta * pageSize : delta

const zoomBounds = (tl) => {
    const options = tl.getOptions()
    return [options.zoomMin || 0.1, options.zoomMax || 8]
}

// Sets the zoom value (larger = more time on screen) keeping the time at canvas x `x` (CSS px) in place.
export const zoomTimelineTo = (tl, zoom, x) => {
    const [min, max] = zoomBounds(tl)
    const next = clamp(zoom, min, max)
    if(next === tl.getZoom()) return
    const leftMargin = tl._leftMargin ? tl._leftMargin() : (tl.getOptions().leftMargin || 0)
    const width = tl._canvas ? tl._canvas.clientWidth : 0
    // the time under the mouse
    const val = tl.pxToVal(tl.scrollLeft + x - leftMargin)
    tl._setZoom(next)
    // scroll so that it is under the mouse again (not before time 0)
    const scrollLeft = Math.max(0, Math.round(tl.valToPx(val) + leftMargin - x))
    // the scrollable content must reach that far before scrolling there (as the library's own _zoom does)
    if(tl._rescaleInternal) tl._rescaleInternal(scrollLeft + width)
    else tl.rescale()
    tl.scrollLeft = scrollLeft
    tl.redraw()
}

// Scrolls the view to the cursor when it is off the screen, the cursor in the middle (not before time 0): the editor's
// commands and the New Clip, Transition and fade buttons move the cursor to what they change or make, which may be out
// of view (a clip added at the end). Playback pages instead (useTimeline.js moveTimelineIntoTheBounds).
export const revealCursor = (tl) => {
    if(!tl || !tl._canvas) return
    const leftMargin = tl._leftMargin ? tl._leftMargin() : (tl.getOptions().leftMargin || 0)
    const width = tl._canvas.clientWidth
    // the cursor's x on the canvas
    const x = tl.valToPx(tl.getTime()) + leftMargin - tl.scrollLeft
    if(x >= 0 && x <= width - 8) return
    const scrollLeft = Math.max(0, Math.round(tl.valToPx(tl.getTime()) + leftMargin - width / 2))
    // the scrollable content must reach that far before scrolling there (as zoomTimelineTo)
    if(tl._rescaleInternal) tl._rescaleInternal(scrollLeft + width)
    else tl.rescale()
    tl.scrollLeft = scrollLeft
    tl.redraw()
}

export default function installTimelineZoom(tl, container) {

    // eased zoom towards `target` (mouse wheel)
    let target = null
    let anchorX = 0
    let frame = 0
    const stopEasing = () => {
        if(frame) cancelAnimationFrame(frame)
        frame = 0
        target = null
    }
    const easeStep = () => {
        frame = 0
        if(target === null) return
        const current = tl.getZoom()
        const next = current + (target - current) * EASE
        if(Math.abs(target - next) <= target * 0.002) {
            zoomTimelineTo(tl, target, anchorX)
            target = null
            return
        }
        zoomTimelineTo(tl, next, anchorX)
        frame = requestAnimationFrame(easeStep)
    }

    // the library's zoom (Zoom tool clicks, zoomIn/zoomOut): same steps as before, anchored at the mouse
    tl._zoom = (direction, speed, x) => {
        if(speed && speed > 0 && speed <= 1) {
            stopEasing()
            zoomTimelineTo(tl, tl.getZoom() * (1 + direction * speed), x)
        }
    }

    // whether the Ctrl key is really down: a wheel event with ctrlKey set without it is a trackpad pinch
    let ctrlDown = false
    const onKey = (e) => { if(e.key === 'Control') ctrlDown = e.type === 'keydown' }
    const onBlur = () => { ctrlDown = false }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    window.addEventListener('blur', onBlur)

    const onWheel = (e) => {
        const canvas = tl._canvas
        if(!canvas) return
        const zoomKey = tl._controlKeyPressed ? tl._controlKeyPressed(e) : (e.ctrlKey || e.metaKey)
        if(zoomKey) {
            e.preventDefault()
            e.stopImmediatePropagation()
            const x = Math.max(0, e.clientX - canvas.getBoundingClientRect().left)
            const dy = toPixels(e.deltaY, e.deltaMode, canvas.clientHeight)
            // down / pinch in -> larger zoom value -> more time on screen (as before)
            if(e.ctrlKey && !ctrlDown && !e.metaKey) {
                stopEasing()
                // (bounded per event, in case a real Ctrl press was missed: pressed before the window had the focus)
                zoomTimelineTo(tl, tl.getZoom() * clamp(Math.exp(dy * PINCH_PER_PIXEL), 1 / 1.5, 1.5), x)
            } else {
                const [min, max] = zoomBounds(tl)
                const factor = clamp(Math.exp(dy * WHEEL_PER_PIXEL), 1 / WHEEL_MAX_STEP, WHEEL_MAX_STEP)
                target = clamp((target === null ? tl.getZoom() : target) * factor, min, max)
                anchorX = x
                if(!frame) frame = requestAnimationFrame(easeStep)
            }
        } else if(Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
            e.preventDefault()
            e.stopImmediatePropagation()
            stopEasing()
            tl.scrollLeft = Math.max(0, tl.scrollLeft + toPixels(e.deltaX, e.deltaMode, canvas.clientWidth))
        }
        // vertical scrolling: the library's own handler
    }
    // capture phase, so it runs before the library's handler on the same element (which it then skips)
    container.addEventListener('wheel', onWheel, { capture: true, passive: false })

    return () => {
        stopEasing()
        container.removeEventListener('wheel', onWheel, { capture: true })
        window.removeEventListener('keydown', onKey, true)
        window.removeEventListener('keyup', onKey, true)
        window.removeEventListener('blur', onBlur)
    }
}
