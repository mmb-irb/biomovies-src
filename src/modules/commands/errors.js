// The error of the editor's commands, on its own so that the pure modules that check their inputs (e.g.
// commands/representationInput.js) can throw it and still load in node.

// a command that cannot do what it was asked: the message says why, in the terms of the command's input
export class CommandError extends Error {
    constructor(message) {
        super(message)
        this.name = 'CommandError'
    }
}
