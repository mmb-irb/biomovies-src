// What the tours' steps use (modules/tours/tours.js): where things are on the screen, and acting as the user does. A
// step's Show me clicks and drags with mouse events at the place it points at, so that the app's own handlers run (the
// timeline library listens to mousedown / mousemove / mouseup), or runs the editor's commands (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import { timelineItems, descriptionItems } from '@/modules/commands/context'
import { claudeCodeConnection } from '@/modules/commands/claudeCode'

export const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

// the timeline (animation-timeline-js), when the editor has one
export const tl = () => structureSettings().timeline.object || null

// an element by its selector, shown only
export const visible = (selector, text = null) => {
    const found = [...document.querySelectorAll(selector)].find(el => el.offsetParent !== null && (!text || el.textContent.includes(text)))
    return found || null
}

// a box around a point (a keyframe is drawn on a canvas, not an element)
const around = (point, size = 28) => point ? { left: point.x - size / 2, top: point.y - size / 2, width: size, height: size } : null

// the keyframes on screen (runner.js timelinePoints): { row, val, x, y }
const points = () => window.biomovies?.timelinePoints?.() || []
// row `row`'s keyframe at time `val` (ms), the nearest one
export const keyframeAt = (row, val) => {
    const list = points().filter(p => p.row === row)
    if(!list.length) return null
    return list.reduce((best, p) => Math.abs(p.val - val) < Math.abs(best.val - val) ? p : best)
}
export const keyframeBox = (row, val) => around(keyframeAt(row, val))

// the ruler, along the top of the timeline's canvas
export const rulerBox = () => {
    const timeline = tl()
    if(!timeline?._canvas) return null
    const rect = timeline._canvas.getBoundingClientRect()
    return { left: rect.left, top: rect.top, width: rect.width, height: timeline.getOptions().headerHeight || 30 }
}
// a point of the ruler at time `val` (ms)
export const rulerPoint = (val) => window.biomovies?.timelineX?.(val) || null

// an item's bar on its row, from `start` to `end` (ms)
export const barBox = (row, start, end) => {
    const a = keyframeAt(row, start)
    const b = keyframeAt(row, end)
    if(!a || !b) return null
    return { left: Math.min(a.x, b.x) - 14, top: a.y - 14, width: Math.abs(b.x - a.x) + 28, height: 28 }
}

export const clips = () => timelineItems().clips
// the movie's items by kind: { items, clips, transitions, fades }
export const movieItems = () => timelineItems()
// the assistant's settings window, Assistant > Connection… ({ visible, tab: 'app' or 'apps' })
export const connectionWindow = () => claudeCodeConnection
// every item of the movie: clips, transitions, fades, descriptions
export const itemCount = () => timelineItems().items.length + descriptionItems().length
export const descriptions = () => descriptionItems()

// mouse events at a point, as a user's: the element under it gets them (and the window, where the timeline listens to
// the mouse moving and going up)
const mouse = (type, x, y, { shift = false, buttons = 1 } = {}) => {
    const target = document.elementFromPoint(x, y) || document.body
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons, shiftKey: shift })
    target.dispatchEvent(event)
}
export const clickAt = async (point, options = {}) => {
    if(!point) return
    mouse('mousemove', point.x, point.y, { ...options, buttons: 0 })
    mouse('mousedown', point.x, point.y, options)
    await sleep(60)
    mouse('mouseup', point.x, point.y, { ...options, buttons: 0 })
    mouse('click', point.x, point.y, { ...options, buttons: 0 })
    await sleep(150)
}
export const dragFrom = async (from, to, steps = 12) => {
    if(!from || !to) return
    mouse('mousedown', from.x, from.y)
    for(let i = 1; i <= steps; i++) {
        mouse('mousemove', from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps)
        await sleep(25)
    }
    mouse('mouseup', to.x, to.y, { buttons: 0 })
    await sleep(200)
}
// a button or link, clicked
export const press = async (selector, text = null) => {
    const el = visible(selector, text)
    if(el) el.click()
    await sleep(200)
    return !!el
}
// a menu item (native menus are not in the page: the main process clicks it, main-process/tours.js)
export const menu = (...labels) => window.ipcRenderer.invoke('tour-menu', labels)

// the right panel's cards (a clip's representations, in their order), shown only
export const cards = () => [...document.querySelectorAll('#controls .block-repr')].filter(el => el.offsetParent !== null)
export const card = (n) => cards()[n] || null
// a button of card `n` by its icon (fa-bullseye, fa-share-from-square)
export const cardButton = (n, icon) => card(n)?.querySelector(`button:has(.${icon})`) || null

// clip `n`'s camera at its two keyframes, as stored (a change of view at a keyframe changes it)
export const cameraOf = (n) => {
    const clip = clips()[n - 1]
    if(!clip) return null
    const keyframes = structureStorage().getStoredRepresentationsList().find(item => item.id === clip.id)?.keyframes
    return keyframes ? JSON.stringify(keyframes.map(kf => kf.orientation)) : null
}
// a keyframe selected between `start` and `end` (ms)
export const selectedBetween = (start, end) => (tl()?.getSelectedKeyframes() || []).some(kf => kf.val >= start && kf.val <= end)
// the centre of an element, for a click as the user's
export const centre = (el) => {
    if(!el) return null
    const rect = el.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}
