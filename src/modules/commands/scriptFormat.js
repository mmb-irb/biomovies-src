// The format of a script of the editor's commands (roadmap item 9; run by commands/runner.js): a JSON object
// { "biomoviesScript": 1, "title"?, "description"?, "commands": [ { "name": "addClip", "input": { ... } }, ... ] },
// each command in the shape of the API's tool calls (a conversation with the assistant can be saved as a script). A
// command can also have "needs": a selection keyword (definitions.js NEEDS) the structure must have atoms of, or it is
// skipped (roadmap item 27: a template made for any structure, its close-up of the ligands left out when there are
// none). Pure: checked in node.
import { NEEDS } from '@/modules/commands/definitions'

export const SCRIPT_VERSION = 1

// A script's text: { script } or { error } (what is wrong with it, before anything runs: the commands' inputs are
// checked as they run, in order, since some depend on what the ones before made).
export const parseScript = (text) => {
    let script
    try {
        script = JSON.parse(text)
    } catch (e) {
        return { error: `The script is not valid JSON: ${e.message}` }
    }
    if(!script || typeof script !== 'object' || Array.isArray(script)) return { error: 'A script is an object: { "biomoviesScript": 1, "commands": [ ... ] }.' }
    if(script.biomoviesScript !== SCRIPT_VERSION) return { error: `A script says which version it is written for: "biomoviesScript": ${SCRIPT_VERSION}.` }
    if(!Array.isArray(script.commands)) return { error: 'A script has a list of "commands".' }
    const unknown = Object.keys(script).find(key => !['biomoviesScript', 'commands', 'title', 'description'].includes(key))
    if(unknown) return { error: `Unknown property "${unknown}" in the script (it can have: biomoviesScript, title, description, commands).` }
    for(const [i, command] of script.commands.entries()) {
        if(!command || typeof command !== 'object' || typeof command.name !== 'string') return { error: `Command ${i + 1} has no "name".` }
        const extra = Object.keys(command).find(key => !['name', 'input', 'needs'].includes(key))
        if(extra) return { error: `Command ${i + 1} (${command.name}) has an unknown property "${extra}" (a command has a name, an input and what it needs).` }
        if(command.needs !== undefined && !NEEDS.includes(command.needs)) {
            return { error: `Command ${i + 1} (${command.name}): "needs" is a selection keyword, one of ${NEEDS.join(', ')} (got ${JSON.stringify(command.needs)}).` }
        }
    }
    return { script }
}
