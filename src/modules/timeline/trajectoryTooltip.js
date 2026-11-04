// A tooltip on every clip, transition and fade of the timeline with its name as the assistant gives it ("Clip 3",
// "Transition 2 (clip 2 → clip 3)"; itemNames.js), and, when it plays the trajectory (the striped clips,
// timelineLook.js), its frame range after it: "Trajectory: frames 1–89, step 1" (roadmap item 18), and on the
// transitions between two of them: "Trajectory: frames 89 → 116" (item 19). animation-timeline-js has no hover event, so
// the timeline's own hit test (`elementFromPoint`, with `_getMousePos` for the coordinates, as its mouse handlers do)
// finds the clip under the mouse. Drawn like PrimeVue's tooltips (the app's colours, main.css), shown after a short rest
// on the clip.
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import { itemTitle } from '@/modules/timeline/itemNames'

const DELAY_MS = 400

// a transition between two clips playing their trajectories (roadmap item 19): the frames it goes through
const MISMATCH_TEXT = { stop: 'the trajectory stops', slow: 'slow motion', fast: 'faster' }
const transitionText = (t) => {
    if(t.plan.kind === 'backwards') return `Trajectory: frames ${t.fA} and ${t.fB} cross-fade (it starts again)`
    const mismatch = t.plan.mismatch ? ` (${MISMATCH_TEXT[t.plan.mismatch]})` : ''
    return t.fA === t.fB ? `Trajectory: frame ${t.fA}${mismatch}` : `Trajectory: frames ${t.fA} → ${t.fB}${mismatch}`
}

const trajectoryText = (clip) => {
    if(!clip || !structureSettings().getProperty('isTraj')) return null
    const storage = structureStorage()
    const entry = (storage.getAllRepresentations() || []).find(item => item.id === clip)
    if(entry?.type === 'trans') {
        const t = storage.getTransitionTrajectory(clip)
        return t ? transitionText(t) : null
    }
    if(!entry || entry.type !== 'clip' || !entry.trajectory?.status) return null
    const s = entry.trajectory.settingsFit
    if(!s) return null
    return `Trajectory: frames ${s.range[0]}–${s.range[1]}, step ${s.step}${s.bounce ? ', in reverse' : ''}`
}

// its name, then its trajectory's frames
const textFor = (clip) => {
    const title = itemTitle(clip)
    if(!title) return null
    const trajectory = trajectoryText(clip)
    return trajectory ? `${title} · ${trajectory}` : title
}

// returns the function that removes it. `onTransitionClick(id)`: a click (not a drag) on a transition.
export default function installTrajectoryTooltip(timelineObject, host, { onTransitionClick } = {}) {
    if(!host) return () => {}
    const tip = document.createElement('div')
    tip.className = 'p-tooltip p-component p-tooltip-top'
    tip.innerHTML = '<div class="p-tooltip-arrow"></div><div class="p-tooltip-text"></div>'
    Object.assign(tip.style, { position: 'fixed', display: 'none', pointerEvents: 'none', zIndex: '1000', transform: 'translate(-50%, -100%)' })
    document.body.appendChild(tip)
    const tipText = tip.querySelector('.p-tooltip-text')

    let timer = null
    let hovered = null
    let shown = false
    let last = { x: 0, y: 0 }

    const hide = () => {
        clearTimeout(timer)
        timer = null
        hovered = null
        shown = false
        tip.style.display = 'none'
    }
    const placeAt = (x, y) => {
        tip.style.left = `${x}px`
        tip.style.top = `${y - 12}px`
    }
    const clipUnder = (e) => {
        const canvas = timelineObject._canvas
        if(!canvas || typeof timelineObject.elementFromPoint !== 'function') return null
        try {
            const pos = timelineObject._getMousePos(canvas, e).pos
            const group = timelineObject.elementFromPoint(pos, 1).find(element => element.type === 'group')
            return group?.keyframes?.[0]?.clip || null
        } catch (err) {
            return null
        }
    }
    const onMove = (e) => {
        // not while dragging (a keyframe, a clip, the cursor)
        if(e.buttons) return hide()
        last = { x: e.clientX, y: e.clientY }
        const clip = clipUnder(e)
        if(!clip) return hide()
        if(clip !== hovered) {
            hide()
            hovered = clip
            timer = setTimeout(() => {
                const text = textFor(clip)
                if(!text) return
                tipText.textContent = text
                placeAt(last.x, last.y)
                tip.style.display = 'block'
                shown = true
            }, DELAY_MS)
            return
        }
        if(shown) placeAt(e.clientX, e.clientY)
    }

    // a click on a transition (pressed and released at the same place)
    let pressed = null
    const onDown = (e) => {
        hide()
        pressed = e.button === 0 ? { x: e.clientX, y: e.clientY } : null
    }
    const onUp = (e) => {
        const at = pressed
        pressed = null
        if(!at || !onTransitionClick || Math.hypot(e.clientX - at.x, e.clientY - at.y) > 4) return
        const id = clipUnder(e)
        const entry = id ? (structureStorage().getAllRepresentations() || []).find(item => item.id === id) : null
        if(entry?.type === 'trans') onTransitionClick(id)
    }

    host.addEventListener('mousemove', onMove)
    host.addEventListener('mouseleave', hide)
    host.addEventListener('mousedown', onDown)
    host.addEventListener('mouseup', onUp)
    host.addEventListener('wheel', hide, { passive: true })

    return () => {
        hide()
        host.removeEventListener('mousemove', onMove)
        host.removeEventListener('mouseleave', hide)
        host.removeEventListener('mousedown', onDown)
        host.removeEventListener('mouseup', onUp)
        host.removeEventListener('wheel', hide)
        tip.remove()
    }
}
