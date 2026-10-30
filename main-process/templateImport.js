// Import template (start screen button, Project menu; roadmap item 28): the template file is chosen and opened here,
// then the start screen (Home.vue) asks for its structure from the sources that fit it: a structure file or a structure
// code (PDBe, AlphaFold DB) for a structure template; structure and trajectory files or an MDposit simulation for a
// trajectory template. The template waits here (`pending`, its files in settings.tmpPath) until one of them is given
// ('template-source') or the user goes back ('template-cancel').
const { ipcMain, dialog } = require('electron')
const fs = require('fs')
const path = require('path')
const settings = require('./settings')
const shared = require('./shared-vars')
const { chooseTemplate, chooseTemplateFiles, removeTmpFolder } = require('./fs-module')
const { resizeWindow } = require('./windows-module')
const { checkVersion } = require('./common')
const { downloadStructureCode } = require('./structure-code')
const { downloadMdposit, isMdpositBusy } = require('./mdposit')

let pending = null

// what the start screen shows of the template waiting for its structure
const describe = (status) => ({ name: path.basename(status.path), trajectory: 'trajectory' in status.files.json })

const importTemplate = async () => {
    const win = await shared.ensureMainWindow()
    // already chosen: shown again
    if(pending) {
        win.webContents.send('template-chosen', describe(pending))
        return
    }
    const status = chooseTemplate(settings.template_extensions)
    if(status === undefined) return
    if(status.error) {
        console.log(`Error: ${status.msg}`)
        dialog.showErrorBox('Error', `Error: ${status.msg}`)
        return
    }
    if(!checkVersion(status.files.json.version)) {
        removeTmpFolder()
        return
    }
    console.log(`template ${status.path} waiting for its structure`)
    pending = status
    win.webContents.send('template-chosen', describe(status))
}

// its own folder only: settings.tmpPath may be another project's by then
const dropPending = () => {
    if(!pending) return
    const folder = pending.tmp_path
    pending = null
    try {
        fs.rmSync(folder, { recursive: true, force: true })
    } catch(error) {
        console.error(`could not remove folder ${folder}: ${error.message}`)
    }
    if(settings.tmpPath === folder) settings.tmpPath = null
}

// the template opened with its structure (and trajectory), as a project not saved yet; `assembly`: the structure shown
// as its biological assembly (a structure code with the box ticked), else as deposited
const openWith = (structure, trajectory = null, assembly = false) => {
    const status = pending
    pending = null
    const json = status.files.json
    status.files.structure = structure
    json.structure = path.basename(structure)
    if(trajectory) {
        status.files.trajectory = trajectory
        json.trajectory = path.basename(trajectory)
    }
    json.settings = { ...json.settings, assembly }
    shared.isTraj = !!trajectory
    shared.trajPath = trajectory
    shared.projectStarted = true
    const win = shared.mainWindow
    win.webContents.send('file-open', structure, json, true)
    win.webContents.send('file-path', path.basename(status.path))
    resizeWindow(win, 1)
}

// MDposit answers a selection that matches no atoms with the whole system: asked before downloading its trajectory
const confirmWholeSystem = async (atoms) => {
    const { response } = await dialog.showMessageBox(shared.mainWindow, {
        type: 'warning',
        title: 'MDposit selection',
        buttons: ['Continue with all atoms', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        message: `The selection gave back the whole system (${atoms.toLocaleString('en-US')} atoms).`,
        detail: 'MDposit does this when a selection matches no atoms, or is not valid. If the selection was meant to keep only part of the system, please cancel and check it (NGL selection syntax).'
    })
    return response === 0
}

const registerTemplateHandlers = () => {
    ipcMain.on('import-template', () => importTemplate())
    ipcMain.on('template-cancel', () => dropPending())
    ipcMain.handle('template-pending', () => pending ? describe(pending) : null)

    // the template's structure: { kind: 'files' } (a file, or a structure and a trajectory, chosen here), { kind: 'code',
    // code, assembly }, { kind: 'mdposit', request } (the MDposit form's). { ok } | { error } | { cancelled }; nothing
    // when a file dialog is closed
    ipcMain.handle('template-source', async (event, source) => {
        if(!pending) return { error: 'No template is waiting for a structure: import it again.' }
        if(shared.projectStarted) return { error: 'Before importing a template, please save and close the current project.' }
        const trajectory = describe(pending).trajectory
        if(source.kind === 'files') {
            const files = chooseTemplateFiles(trajectory, settings.structure_extensions, settings.trajectory_extensions)
            if(!files) return { cancelled: true }
            openWith(files.structure, files.trajectory)
            return { ok: true }
        }
        if(isMdpositBusy()) return { error: 'An MDposit download is in progress.' }
        if(source.kind === 'code') {
            if(trajectory) return { error: 'This template needs a trajectory: choose its files or an MDposit simulation.' }
            const result = await downloadStructureCode(source.code)
            if(result.error) return result
            if(!pending || shared.projectStarted) return { error: 'Another project was opened during the download.' }
            openWith(result.path, null, !!source.assembly)
            return { ok: true }
        }
        if(source.kind === 'mdposit') {
            if(!trajectory) return { error: 'This template has no trajectory: choose a structure file or a structure code.' }
            const progress = (p) => { if(!event.sender.isDestroyed()) event.sender.send('mdposit-progress', p) }
            const result = await downloadMdposit({ ...source.request, withStructure: true }, progress, confirmWholeSystem)
            if(result.error || result.cancelled) return result
            if(!pending || shared.projectStarted) return { error: 'Another project was opened during the download.' }
            openWith(result.structure.path, result.trajectory.path)
            return { ok: true }
        }
        return { error: `Unknown source ${source.kind}.` }
    })
}

module.exports = { importTemplate, registerTemplateHandlers, templatePending: () => !!pending }
