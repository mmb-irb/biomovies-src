// The colour schemes the project's structure cannot take (pLDDT on an experimental structure: molstar/plddt.js), set
// when the structure is loaded. Read by the right panel (greyed out, with why) and the commands (an error naming why)
// without importing Mol*.
import { reactive } from 'vue'

// scheme id -> { reason (a sentence), short (a few words, under its name in the panel) }
const unavailable = reactive({})

export const setSchemeUnavailable = (id, why) => {
    if(why) unavailable[id] = why
    else delete unavailable[id]
}
export const schemeUnavailable = (id) => unavailable[id] || null
