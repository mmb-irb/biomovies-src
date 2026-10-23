import ToastEventBus from 'primevue/toasteventbus'

// The app's toasts (CustomToast.vue, the groups placed in Main.vue) from code that does not run in a component's
// setup(): PrimeVue's useToast() has to be called there (it is injected), but all its add() does is emit on this same
// bus (primevue/toastservice), so the message is shown the same way.
export const notify = (message) => ToastEventBus.emit('add', message)

// What PrimeVue's useToast() gives, for the editor's modules that the commands call outside a component
// (representations/useRepresentations.js, useTransitions.js, captions/useCaptions.js, timeline/useTimeline.js): the
// same toasts, through the same bus.
export const appToast = {
    add: notify,
    removeGroup: (group) => ToastEventBus.emit('remove-group', group),
    removeAllGroups: () => ToastEventBus.emit('remove-all-groups')
}
