// The sequence strip's state (roadmap item 26; SequenceStrip.vue): whether it is shown (the tools strip's Sequence
// button) and, while it is, the representation selected in each clip's panel (a click anywhere on its card,
// DynamicRepresentation.vue). Kept for the session, not in the project: going back to a clip shows the representation
// selected there before. Hiding the strip clears them; a representation can be selected only while it is shown.
import { reactive } from 'vue'

const state = reactive({ shown: false, selected: {} })

// the colour of a clip's representation in the strip (its lane) and on its card's frame, by its place in the clip:
// clearly different from one another, on the dark and the light theme, whatever the representation is coloured with
const STRIP_COLORS = ['#4c8bd6', '#f28e2b', '#e15759', '#59a14f', '#d4a72c', '#b07aa1', '#2bb3b0', '#ff7fb0', '#9c755f', '#8f8fd6']
export const stripColorOf = (index) => STRIP_COLORS[((index % STRIP_COLORS.length) + STRIP_COLORS.length) % STRIP_COLORS.length]

export const sequenceStripShown = () => state.shown

export const showSequenceStrip = (on) => {
    state.shown = !!on
    if(!state.shown) state.selected = {}
}

export const selectStripRepresentation = (clip, repr) => {
    if(!state.shown || !clip || state.selected[clip] === repr) return
    state.selected[clip] = repr
}

// a press in the panel outside the representations' cards (Controls.vue): none selected in `clip`
export const clearStripRepresentation = (clip) => {
    if(clip && state.selected[clip]) delete state.selected[clip]
}

// the representation selected in `clip` (its id), or null
export const stripRepresentationOf = (clip) => (state.shown && clip && state.selected[clip]) || null
