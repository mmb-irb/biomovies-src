// A ready-made template (roadmap item 27; readyTemplates.js) run on the new project it was chosen for (main-process/
// templateImport.js opens it with the template's id, Home.vue 'file-open'): once the editor is ready, its script runs
// (commands/runner.js), one undo step back to the bare project, and a notice says what it left out (commands skipped for
// what the structure lacks) or which command failed.
import { runScript } from '@/modules/commands/runner'
import { waitForEditor } from '@/modules/commands/projectCommands'
import { notify } from '@/modules/common/notify'
import { readyTemplate } from '@/modules/templates/readyTemplates'

// what the skipped commands left out, in the template's words (its skipNotes, by the keyword they needed)
const skippedText = (entry, results) => {
    const needs = [...new Set(results.filter(item => item.skipped).map(item => item.needs))]
    return needs.map(keyword => entry.skipNotes?.[keyword] || `There is nothing matching "${keyword}" in the structure: what needed it was left out.`).join(' ')
}

// the new project's editor is opening: the template `id` runs once it is ready
export const runTemplate = async (id) => {
    const entry = readyTemplate(id)
    if(!entry) {
        notify({ severity: 'warn', summary: 'Template not found', detail: `There is no ready-made template "${id}" in this version.`, group: 'bc', life: 10000 })
        return
    }
    try {
        await waitForEditor()
    } catch (e) {
        // the editor said why (the viewport's message), or the project was closed
        console.warn(`Template ${entry.name} not applied: ${e.message}`)
        return
    }
    const outcome = await runScript(entry.script)
    if(outcome.ok) {
        const skipped = skippedText(entry, outcome.results)
        notify({
            severity: skipped ? 'info' : 'success',
            summary: `Template "${entry.name}" applied`,
            detail: `${skipped ? `${skipped} ` : ''}Replace the placeholder texts with your own. Undo goes back to the structure alone.`,
            group: 'bc',
            life: skipped ? 12000 : 8000
        })
    } else {
        notify({
            severity: 'warn',
            summary: `Template "${entry.name}" not applied in full`,
            detail: `${outcome.error} What it made before stays; undo removes it.`,
            group: 'bc',
            life: 15000
        })
    }
}
