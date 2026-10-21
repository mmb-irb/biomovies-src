// Closes the timeline notices (TimelineNotice.vue) carrying `tag` (message.tag). PrimeVue 3's toast service only clears
// a whole group; this one is for a notice about something that no longer applies: a transition's change of speed fixed
// in the trajectory window (TrajectoryWindow.vue, roadmap item 19).
import ToastEventBus from 'primevue/toasteventbus'

export const removeTimelineNotice = (tag) => ToastEventBus.emit('remove-notice', tag)
