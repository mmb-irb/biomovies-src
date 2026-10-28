// A project started by the createProject command (commands/projectCommands.js) while it opens: `active` from the
// command's start to the editor being ready, `message` what the start screen shows meanwhile (the download; Home.vue),
// `failure` why the editor could not open it (set by MolstarViewport.vue instead of its message box, which the command's
// error replaces). Imports nothing of the editor: the start screen and the viewport read it.
import { reactive } from 'vue'

export const projectOpening = reactive({ active: false, message: null, failure: null })
