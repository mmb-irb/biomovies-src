// The templates window (ModalTemplates.vue, roadmap item 27): shown by New Project from Template (the start screen's
// button and menu, main-process/templateImport.js 'show-templates', App.vue), and by Project > Apply Template... in the
// editor (`apply`: the templates of the project's kind, with or without a `trajectory`)
import { reactive } from 'vue'

export const templateWindow = reactive({ visible: false, apply: false, trajectory: false })

// the open project's structure file (Home.vue 'file-open'): Apply Template makes the new project from a copy of it
export const projectFiles = { structure: null }
