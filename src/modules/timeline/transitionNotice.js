// A click on a transition where the trajectory clearly changes speed (its "!" badge, timelineLook.js; roadmap item 19)
// asks for its notice again (TrajectoryWindow.vue shows it), also after it was shown once or kept.
import { ref } from 'vue'

export const transitionNoticeRequest = ref(null)
export const requestTransitionNotice = (id) => { transitionNoticeRequest.value = { id, at: Date.now() } }
