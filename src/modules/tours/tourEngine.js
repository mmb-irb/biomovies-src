// Plays a tour (modules/tours/tours.js) inside the app (roadmap item 48): TourOverlay.vue draws what `tour` says (the
// lit box, the bubble). A tour starts from the start screen: from the editor, its project is closed first, as Project >
// Close Project does (main-process/tours.js), and the tour starts when the start screen is back (Home.vue). Its
// project is made by commands from the files shipped with the app. Each step is followed a few times a second: where
// its target is, and whether it is done (then ticked: it waits for Next, never goes on by itself, as a step done at
// once flashed by like a glitch; the user, 2026-11-17). Esc or Exit ends it; what was made stays.
import { reactive } from 'vue'
import { tourById } from '@/modules/tours/tours'
import { assistantPanel } from '@/modules/assistant/assistantPanel'

const POLL = 250

// `id`: the tour playing (null: none); `index`: its step; `box`: where the step's target is ({ left, top, width,
// height } or null); `done`: the step done; `busy`: what it is doing (making the project, Show me), or null; `error`
export const tour = reactive({ id: null, title: '', index: 0, count: 0, step: null, box: null, done: false, busy: null, error: null })

let def = null
let base = {}
let timer = null
let checking = false
// the steps done in this tour: one come back to with Back is shown done (its action is not asked for again, its Show me
// would find nothing left to do)
let doneSteps = new Set()

const boxOf = (target) => {
    if(!target) return null
    if(target instanceof Element) {
        let rect = target.getBoundingClientRect()
        // a wrapper drawn flat, its content overflowing it (the timeline's + New: .btn-new has height 0): the box
        // around its content
        if(rect.width < 2 || rect.height < 2) {
            const rects = [rect, ...[...target.children].map(child => child.getBoundingClientRect())].filter(r => r.width >= 2 && r.height >= 2)
            if(!rects.length) return null
            const left = Math.min(...rects.map(r => r.left))
            const top = Math.min(...rects.map(r => r.top))
            rect = { left, top, width: Math.max(...rects.map(r => r.right)) - left, height: Math.max(...rects.map(r => r.bottom)) - top }
        }
        return rect.width || rect.height ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null
    }
    return target
}

const check = async () => {
    if(!def || checking) return
    checking = true
    try {
        const step = def.steps[tour.index]
        try {
            tour.box = boxOf(step.target ? step.target() : null)
        } catch (e) {
            tour.box = null
        }
        if(step.done && !tour.done && !tour.busy) {
            let done = false
            try {
                done = await step.done(base)
            } catch (e) {
                done = false
            }
            if(done && def && def.steps[tour.index] === step) {
                tour.done = true
                doneSteps.add(tour.index)
            }
        }
    } finally {
        checking = false
    }
}

const enter = async (index) => {
    tour.index = index
    tour.step = def.steps[index]
    tour.done = doneSteps.has(index)
    tour.error = null
    base = {}
    // its target lit at once (not the step before's until the next check)
    try {
        tour.box = boxOf(tour.step.target ? tour.step.target() : null)
    } catch (e) {
        tour.box = null
    }
    if(tour.step.begin) {
        tour.busy = 'Getting ready…'
        try {
            await tour.step.begin(base)
        } catch (e) {
            console.warn(`Tour ${def.id}, step ${index + 1}: ${e.message}`)
        }
        tour.busy = null
    }
    check()
}

// the start screen back after a tour was asked for in the editor (Home.vue): that tour
export const startPendingTour = async () => {
    const id = await window.ipcRenderer.invoke('tour-pending')
    if(id) startTour(id, { closed: true })
}

// `closed`: the start screen is there (the project closed for it)
export const startTour = async (id, { closed = false } = {}) => {
    const found = tourById(id)
    if(!found) return
    if(!closed) {
        const { default: structureSettings } = await import('@/modules/structure/structureSettings')
        const answer = await window.ipcRenderer.invoke('tour-request', { id, saved: !!structureSettings().getProperty('saved') })
        // the project open is being closed: the tour starts from the start screen (startPendingTour)
        if(!answer?.start) return
    }
    endTour()
    def = found
    doneSteps = new Set()
    // the right column on its Clips tab, the assistant's panel closed: the steps point at the cards (a panel left open,
    // e.g. by the assistant's tour, would take the column in the editor); the assistant's tour opens it itself
    assistantPanel.tab = 'clips'
    assistantPanel.startOpen = false
    Object.assign(tour, { id: def.id, title: def.title, index: 0, count: def.steps.length, step: def.steps[0], box: null, done: false, busy: null, error: null })
    if(def.prepare) {
        tour.busy = 'Making the tour\'s project…'
        const files = await window.ipcRenderer.invoke('tour-files')
        const { runScript } = await import('@/modules/commands/runner')
        const outcome = await runScript({ commands: def.prepare(files) })
        tour.busy = null
        if(!outcome.ok) {
            tour.error = `The tour's project could not be made: ${outcome.error}`
            return
        }
    }
    timer = setInterval(check, POLL)
    window.addEventListener('keydown', onKey, true)
    await enter(0)
}

export const next = () => {
    if(!def) return
    if(tour.index >= def.steps.length - 1) return finishTour()
    enter(tour.index + 1)
}
export const back = () => {
    if(def && tour.index > 0) enter(tour.index - 1)
}
export const showMe = async () => {
    const step = def?.steps[tour.index]
    if(!step?.showMe || tour.busy || tour.done) return
    tour.busy = 'Showing you…'
    try {
        await step.showMe(base)
        // still busy until the step is seen done: what Show me started may take a moment more (the template's files
        // loading after 'template-source' answered), and its Show me must not come back meanwhile (the user,
        // 2026-11-18); a minute at most, or the tour ended or moved on
        if(step.done) {
            const until = Date.now() + 60000
            while(def && def.steps[tour.index] === step && Date.now() < until) {
                let done = false
                try {
                    done = await step.done(base)
                } catch (e) {
                    done = false
                }
                if(done) break
                await new Promise(resolve => setTimeout(resolve, POLL))
            }
        }
    } catch (e) {
        tour.error = `It could not be shown: ${e.message}`
    }
    tour.busy = null
    check()
}

// the last step's Finish: the tour marked as done (the tours window ticks it)
export const finishTour = () => {
    const id = def?.id
    endTour()
    if(id) window.ipcRenderer.invoke('tours-state-set', { done: id })
}

export const endTour = () => {
    clearInterval(timer)
    timer = null
    window.removeEventListener('keydown', onKey, true)
    def = null
    Object.assign(tour, { id: null, title: '', index: 0, count: 0, step: null, box: null, done: false, busy: null, error: null })
}

// Esc ends the tour (before the editor sees it)
const onKey = (event) => {
    if(event.key === 'Escape' && def) {
        event.stopPropagation()
        event.preventDefault()
        endTour()
    }
}

// the tours window (ModalTours.vue): shown by Help > Tours..., the start screen's Tours, and once at the first launch
// (`offer`: its "New here?" heading)
export const toursWindow = reactive({ visible: false, offer: false })
export const showTours = (offer = false) => { Object.assign(toursWindow, { visible: true, offer }) }
