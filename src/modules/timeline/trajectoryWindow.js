// Whether the trajectory settings window (components/controls/TrajectoryWindow.vue, roadmap item 18) is open. The
// panel's "Play trajectory for this clip" switch opens it when switched on (and closes it when switched off), the button
// next to the switch opens it again; the window shows the clip being edited (the right panel's clip).
import { reactive, readonly } from 'vue'

const state = reactive({ open: false })

export const trajectoryWindow = readonly(state)
export const openTrajectoryWindow = () => { state.open = true }
export const closeTrajectoryWindow = () => { state.open = false }
