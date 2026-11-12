// What the assistants ran, kept for Assistant > Save the Assistant's Commands as Script... (commands/claudeCode.js):
// the commands of the project being worked on, so that the script runs again from the start screen. A script holds one
// project: a second createProject in it could not run (a project is open then), and closing one is not a command.
// - a createProject starts the record again from it (what came before belongs to another project, or is a look at the
//   entry from the start screen);
// - a command run in another project than the record's (one the user opened) starts it again too. On the start screen
//   (no project) the record stays: it can still be saved after closing its project.
// The requests' titles follow: when it starts again, only the request at work (the last one) stays.
// `project`: the open project's identity (structureHistory: the id of its history's first entry; null on the start
// screen); `working`: whether a request is at work.

export const newSessionRecord = () => ({ started: null, assistant: null, project: null, requests: [], commands: [] })

const restart = (session, working) => {
    session.commands = []
    session.requests = working ? session.requests.slice(-1) : []
    session.started = new Date()
}

// `commands`: [{ name, input }] that worked, in the order they ran (a script's one by one)
export const recordCommands = (session, commands, { project = null, working = false } = {}) => {
    if(!session.started) session.started = new Date()
    if(project !== null && session.project !== null && project !== session.project) restart(session, working)
    if(project !== null) session.project = project
    for(const { name, input } of commands) {
        if(name === 'createProject') restart(session, working)
        session.commands.push({ name, ...(input && Object.keys(input).length ? { input } : {}) })
    }
}
