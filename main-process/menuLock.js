// The menu items that act on the project, disabled while something else drives the editor: a video export
// (background.js 'export-busy') or Claude Code working on a request (claudeCode.js 'claude-code-busy'), and the same
// items enabled again when nothing does. System items (role: quit, copy / paste, developer tools) and the Assistant menu
// (the Claude Code connection, which can be turned off meanwhile) stay, but for its Run Script... . A menu replaced while locked (the editor's, when
// Claude Code creates a project) is locked by relockMenu.
const { Menu } = require('electron')

const reasons = new Set()
let disabled = []

// in the Assistant menu, the items locked all the same (they change the project)
const LOCKED_IN_ASSISTANT = new Set(['runScript'])
const walk = (items, assistant = false) => items.forEach(item => {
    if(item.submenu) walk(item.submenu.items, assistant || item.id === 'assistantMenu')
    else if((!assistant || LOCKED_IN_ASSISTANT.has(item.id)) && !item.role && item.type !== 'separator' && item.enabled) {
        item.enabled = false
        disabled.push(item)
    }
})

const relockMenu = () => {
    const menu = Menu.getApplicationMenu()
    if(reasons.size && menu) walk(menu.items)
}

const lockMenu = (reason) => {
    reasons.add(reason)
    relockMenu()
}

const unlockMenu = (reason) => {
    reasons.delete(reason)
    if(reasons.size) return
    disabled.forEach(item => { item.enabled = true })
    disabled = []
}

module.exports = { lockMenu, unlockMenu, relockMenu }
