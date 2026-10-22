// The descriptions' elements on the stage (#stage > .caption): made from a description's props and set for a time
// (captionAnimation.js, captionEffects.js); main.css's .caption places them from the variables set here. Used by
// useCaptions.js (a new description, the timeline's moments, the panel's changes) and commonRepresentations.js (a project
// opened, undo / redo).
import commonUtils from '@/modules/utils/common'
import { ANCHORS, keyframeValues, captionBoxAt } from '@/modules/captions/captionAnimation'
import { slideOffset } from '@/modules/captions/captionEffects'

const { hex2rgba } = commonUtils()

// While the right panel edits a description (Caption.vue sets .caption-editing), it shows at least this opaque and its
// appear / disappear effects are left aside: at its first or last keyframe it could otherwise not be seen, nor dragged.
export const EDIT_MIN_OPACITY = 0.35
const NO_EFFECTS = { fade: 1, slide: null, scale: 1, reveal: 1, sweep: 1 }

// the background of a description (its colour at 60 %, or none)
export const captionBackground = (props) => hex2rgba(props.background, props.opaque ? 0.6 : 0)

// Typewriter: the letters not typed yet are kept, hidden, so that the description keeps its size
const setReveal = (el, text, reveal) => {
    const n = reveal >= 1 ? text.length : Math.floor(text.length * reveal)
    if(el.dataset.text === text && el.dataset.revealed === String(n)) return
    el.dataset.text = text
    el.dataset.revealed = String(n)
    el.textContent = text.slice(0, n)
    if(n < text.length) {
        const rest = document.createElement('span')
        rest.className = 'caption-unrevealed'
        rest.textContent = text.slice(n)
        el.appendChild(rest)
    }
}

// Highlight: the background swept in from the left
const setSweep = (el, props, sweep) => {
    const background = captionBackground(props)
    if(sweep >= 1) {
        el.style.backgroundImage = ''
        el.style.backgroundColor = background
    } else {
        const at = `${(sweep * 100).toFixed(2)}%`
        el.style.backgroundColor = 'transparent'
        el.style.backgroundImage = `linear-gradient(to right, ${background} ${at}, transparent ${at})`
    }
}

// Slide: the px to move the description, worked out from its box where main.css places it (the stage, less the side
// mattes, LetterboxingMattes.vue, is the frame it leaves or comes in from)
const slidePx = (el, state, slide) => {
    const stage = el.parentElement
    if(!stage) return { dx: 0, dy: 0 }
    const matte = parseFloat(stage.style.getPropertyValue('--video-side-matte')) || 0
    const frame = { left: matte, top: 0, width: stage.clientWidth - 2 * matte, height: stage.clientHeight }
    const bw = el.offsetWidth
    const bh = el.offsetHeight
    return slideOffset(slide, captionBoxAt(state, frame, bw, bh, 10, frame.height), bw, bh, frame)
}

// Sets a description's element for a state (captionAnimation.js captionStateAt). `props`: the description's (its text
// and background, for the typewriter and the highlight).
export const applyCaptionState = (el, state, props = null) => {
    const editing = el.classList.contains('caption-editing')
    const effects = editing ? NO_EFFECTS : state
    el.style.setProperty('--fx', state.fx)
    el.style.setProperty('--fy', state.fy)
    el.style.setProperty('--dx', state.x)
    el.style.setProperty('--dy', state.y)
    el.style.setProperty('--scale', effects.scale)
    el.style.fontSize = `${state.size}px`
    if(props) {
        setReveal(el, props.text ?? '', effects.reveal)
        setSweep(el, props, effects.sweep)
    }
    // after the size and the text: the slide is measured on the box
    const slide = effects.slide ? slidePx(el, state, effects.slide) : { dx: 0, dy: 0 }
    el.style.setProperty('--sx', `${slide.dx}px`)
    el.style.setProperty('--sy', `${slide.dy}px`)
    el.style.opacity = String(editing ? Math.max(state.opacity, EDIT_MIN_OPACITY) : state.opacity * effects.fade)
}

// a description's element, at its first keyframe's values (the timeline's next moment sets it for its time)
export const createCaptionElement = (id, props) => {
    const el = document.createElement('div')
    el.setAttribute('id', id)
    el.classList.add('caption')
    el.innerText = props.text
    el.style.color = props.color
    el.style.backgroundColor = captionBackground(props)
    el.style.fontFamily = props.font
    el.style.padding = '15px'
    const start = keyframeValues(props, 'start')
    const [fx, fy] = ANCHORS[start.position]
    applyCaptionState(el, { fx, fy, x: start.x, y: start.y, size: start.size, opacity: start.opacity, ...NO_EFFECTS })
    return el
}
