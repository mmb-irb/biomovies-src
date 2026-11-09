// The keyboard shortcuts of the docs' "Tips and shortcuts" page, generated from the app's own menus
// (main-process/menu.js), so that the page cannot drift from them. menu.js is loaded in plain node once per system
// (macOS, Windows, Linux: it reads process.platform through settings.js), with Electron and the modules it uses
// replaced by stubs: Menu.buildFromTemplate records the two templates, the editor's and the start screen's. Every item
// with an accelerator is listed under its top menu, with its keys as each system shows them; the Debugging menu
// (internal) and the standard text-editing roles are left out.
//
// Usage: node scripts/docs-shortcuts.mjs [page]   (default: ../docs/docs/source/tips.md)
// The tables replace what is between <!-- shortcuts:start --> and <!-- shortcuts:end --> in the page.

import { createRequire } from 'module'
import Module from 'module'
import { readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const page = path.resolve(process.argv[2] || path.join(root, '../docs/docs/source/tips.md'))

const MENU = path.join(root, 'main-process/menu.js')
const KEEP = new Set(['./settings', '../main-process/settings', 'path', '../package.json'])
const LEFT_OUT = new Set(['Debugging'])

// a stub that is any function, object or value its caller wants
const stub = () => new Proxy(function () {}, { get: (target, key) => key === Symbol.toPrimitive ? () => '' : stub(), apply: () => stub() })

const templatesFor = (platform) => {
    const recorded = []
    const original = Module._load
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')
    Object.defineProperty(process, 'platform', { value: platform })
    Module._load = function (request, parent, isMain) {
        if(parent && parent.filename === MENU && !KEEP.has(request)) {
            if(request === 'electron') return { Menu: { buildFromTemplate: (template) => { recorded.push(template); return {} } }, shell: stub(), dialog: stub(), app: stub() }
            return stub()
        }
        return original.apply(this, arguments)
    }
    try {
        for(const key of Object.keys(require.cache)) if(key.includes(`${path.sep}main-process${path.sep}`)) delete require.cache[key]
        require(MENU)
    } finally {
        Module._load = original
        Object.defineProperty(process, 'platform', realPlatform)
    }
    return { editor: recorded[0], start: recorded[1] }
}

// 'Shift+CommandOrControl+T' as each system writes it
const MAC_ORDER = ['Control', 'Alt', 'Shift', 'Command']
const MAC_SYMBOL = { Control: '⌃', Alt: '⌥', Shift: '⇧', Command: '⌘' }
const OTHER_ORDER = ['Control', 'Alt', 'Shift']
const KEY_NAME = { Up: '↑', Down: '↓', Left: '←', Right: '→', Plus: '+', Space: 'Space', Delete: 'Delete', Backspace: 'Backspace', Escape: 'Esc' }
const modifierOf = (token, mac) => {
    const t = token.toLowerCase()
    if(t === 'commandorcontrol' || t === 'cmdorctrl') return mac ? 'Command' : 'Control'
    if(t === 'command' || t === 'cmd' || t === 'super' || t === 'meta') return 'Command'
    if(t === 'control' || t === 'ctrl') return 'Control'
    if(t === 'alt' || t === 'option' || t === 'altgr') return 'Alt'
    if(t === 'shift') return 'Shift'
    return null
}
const formatKeys = (accelerator, mac) => {
    const tokens = accelerator.split('+')
    const mods = new Set()
    let key = ''
    for(const token of tokens) {
        const mod = modifierOf(token, mac)
        if(mod) mods.add(mod)
        else key = KEY_NAME[token] || token.toUpperCase()
    }
    if(mac) return MAC_ORDER.filter(m => mods.has(m)).map(m => MAC_SYMBOL[m]).join('') + key
    return [...OTHER_ORDER.filter(m => mods.has(m)).map(m => m === 'Control' ? 'Ctrl' : m), key].join('+')
}

// the roles of the app menu whose keys Electron sets by itself (macOS's app menu; the text-editing roles are left out)
const ROLE_KEYS = {
    quit: { label: 'Quit biomovies', accelerator: 'CommandOrControl+Q' },
    hide: { label: 'Hide biomovies', accelerator: 'Command+H' },
    hideOthers: { label: 'Hide Others', accelerator: 'Command+Alt+H' }
}

// [{ menu, path, label, accelerator }] of a template
const itemsOf = (template) => {
    const out = []
    const walk = (items, trail, top) => {
        for(const item of items || []) {
            if(!item || item.type === 'separator') continue
            const label = item.label || ''
            if(item.submenu) walk(item.submenu, label ? [...trail, label] : trail, top)
            else if(item.accelerator && label) out.push({ menu: top, path: [...trail, label].join(' > '), accelerator: item.accelerator })
            // a role's own keys (Electron gives them without an accelerator in the template)
            else if(!item.accelerator && ROLE_KEYS[item.role]) out.push({ menu: top, path: [...trail, label || ROLE_KEYS[item.role].label].join(' > '), accelerator: ROLE_KEYS[item.role].accelerator })
        }
    }
    for(const top of template) {
        const name = top.label || (top.role === 'help' ? 'Help' : top.role === 'appMenu' ? 'biomovies' : '')
        if(!name || LEFT_OUT.has(name)) continue
        walk(top.submenu, [name], name)
    }
    return out
}

const systems = { mac: templatesFor('darwin'), windows: templatesFor('win32'), linux: templatesFor('linux') }

// rows by menu, in the menus' order: the editor's first, then what only the start screen has
const rows = new Map()
const add = (where, items, system, mac) => {
    for(const item of items) {
        if(!rows.has(item.menu)) rows.set(item.menu, new Map())
        const menu = rows.get(item.menu)
        const key = item.path
        if(!menu.has(key)) menu.set(key, { path: item.path, where: new Set(), keys: {} })
        const row = menu.get(key)
        row.where.add(where)
        row.keys[system] = formatKeys(item.accelerator, mac)
    }
}
for(const [system, t] of Object.entries(systems)) {
    add('editor', itemsOf(t.editor), system, system === 'mac')
    add('start', itemsOf(t.start), system, system === 'mac')
}

const ORDER = ['biomovies', 'Edit', 'Project', 'View', 'Timeline', 'Create Video', 'Assistant', 'Help']
const menus = [...rows.keys()].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99))
const lines = []
for(const menu of menus) {
    lines.push(`### ${menu === 'biomovies' ? 'The biomovies menu' : `${menu}`}`, '')
    lines.push('| Menu entry | macOS | Windows | Linux |', '| :-- | :-- | :-- | :-- |')
    for(const row of rows.get(menu).values()) {
        const entry = row.path.split(' > ').slice(1).join(' > ').replace(/…$/, '…')
        const note = row.where.has('editor') ? '' : ' (start screen)'
        lines.push(`| ${entry}${note} | ${row.keys.mac || ''} | ${row.keys.windows || ''} | ${row.keys.linux || ''} |`)
    }
    lines.push('')
}
const generated = lines.join('\n').trimEnd()

const START = '<!-- shortcuts:start -->'
const END = '<!-- shortcuts:end -->'
const text = readFileSync(page, 'utf8')
const a = text.indexOf(START)
const b = text.indexOf(END)
if(a === -1 || b === -1 || b < a) throw new Error(`${page}: no ${START} ... ${END} block`)
const note = '<!-- generated by the app repo\'s scripts/docs-shortcuts.mjs from main-process/menu.js: do not edit by hand -->'
writeFileSync(page, `${text.slice(0, a + START.length)}\n${note}\n\n${generated}\n\n${text.slice(b)}`)
console.log(`${page}: ${menus.length} menus, ${[...rows.values()].reduce((n, m) => n + m.size, 0)} shortcuts`)
