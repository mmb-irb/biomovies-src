// The tours (Help > Tours..., roadmap item 48): guided tours of the app inside it, one per video tutorial, played by the
// renderer (src/modules/tours). Here: the files the tours start from, shipped with the app (resources/tours: 1HSG, and
// a small simulation, TRA000005), which tours were finished and whether the first-launch offer was made
// (userData/tours.json), starting a tour from the editor (the user asked first, saved or not: its project is closed,
// as Close Project does, and the tour starts when the start screen is back), and a menu item clicked for a step's Show me (native menus cannot be pointed at).
const { app, ipcMain, Menu, dialog } = require('electron')
const fs = require('fs')
const path = require('path')
const shared = require('./shared-vars')

const toursDir = () => app.isPackaged ? path.join(process.resourcesPath, 'tours') : path.join(app.getAppPath(), 'resources', 'tours')
const tourFiles = () => {
    const dir = toursDir()
    return {
        structure: path.join(dir, '1hsg.cif'),
        simulation: { structure: path.join(dir, 'TRA000005_top.pdb'), trajectory: path.join(dir, 'TRA000005_trj.netcdf') }
    }
}

const stateFile = () => path.join(app.getPath('userData'), 'tours.json')
const readState = () => {
    try {
        const state = JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
        return { offered: !!state.offered, done: Array.isArray(state.done) ? state.done : [] }
    } catch (e) {
        return { offered: false, done: [] }
    }
}
const writeState = (state) => {
    try {
        fs.writeFileSync(stateFile(), JSON.stringify(state, null, 2))
    } catch (e) {
        console.error(`tours.json not written: ${e.message}`)
    }
}

// the tour waiting for the start screen (its project being closed)
let pending = null

// a menu item by its labels ('Edit', 'Undo'): clicked as the user would
const clickMenu = (labels) => {
    let items = Menu.getApplicationMenu()?.items || []
    let item = null
    for(const label of labels) {
        item = items.find(entry => entry.label === label)
        if(!item) return { error: `No menu item ${labels.join(' > ')}.` }
        items = item.submenu?.items || []
    }
    if(!item.enabled) return { error: `${labels.join(' > ')} is not available now.` }
    item.click(undefined, shared.mainWindow)
    return { ok: true }
}

// A tour asked for with a project open: the user told that it closes, always (the user, 2026-11-18: even saved), and
// asked to save it when it is not. True when it may close (saved first when asked to).
const askToClose = async (win, saved, saveBeforeClosing) => {
    const detail = 'A tour starts from the start screen with a small project of its own: the project open now will be closed.'
    if(saved) {
        const { response } = await dialog.showMessageBox(win, {
            type: 'question', title: 'Tours', message: 'Close the project open and start the tour?', detail,
            buttons: ['Close It and Start', 'Cancel'], defaultId: 0, cancelId: 1
        })
        return response === 0
    }
    const { response } = await dialog.showMessageBox(win, {
        type: 'warning', title: 'Tours', message: 'Save the project open before the tour?',
        detail: `${detail} Your changes will be lost if you do not save them.`,
        buttons: ['Save', 'Don\'t Save', 'Cancel'], defaultId: 0, cancelId: 2
    })
    if(response === 2) return false
    if(response === 0) return await saveBeforeClosing(win)
    return true
}

// `saveBeforeClosing(win)`, `closeProject(win)`: background.js's, as Close Project uses them
const registerTourHandlers = ({ saveBeforeClosing, closeProject }) => {
    ipcMain.handle('tour-files', () => tourFiles())
    ipcMain.handle('tours-state', () => readState())
    // { offered?, done? (a tour id finished) }
    ipcMain.handle('tours-state-set', (event, change) => {
        const state = readState()
        if(change.offered) state.offered = true
        if(change.done && !state.done.includes(change.done)) state.done.push(change.done)
        writeState(state)
        return state
    })
    // a tour asked for ({ id, saved }): at once on the start screen; in the editor, once the user said its project may
    // close (askToClose), and it is closed: it starts when the start screen is back (tour-pending)
    ipcMain.handle('tour-request', async (event, { id, saved }) => {
        if(!shared.projectStarted) return { start: true }
        const win = shared.mainWindow
        if(!win || win.isDestroyed() || !await askToClose(win, saved, saveBeforeClosing)) return { start: false }
        pending = id
        closeProject(win)
        return { start: false }
    })
    // the start screen back: the tour waiting, once
    ipcMain.handle('tour-pending', () => {
        const id = pending
        pending = null
        return id
    })
    ipcMain.handle('tour-menu', (event, labels) => clickMenu(labels))
}

module.exports = { registerTourHandlers, tourFiles }
