// New Project from Template (start screen button, Project menu; roadmap items 27 and 28): the templates window
// (src/components/common/ModalTemplates.vue) chooses a ready-made template (a script inside the app, src/modules/
// templates/readyTemplates.js) or a template file (.tbiomovies, chosen and opened here); then the start screen
// (Home.vue) asks for its structure from the sources that fit it: a structure file or a structure code (PDBe, AlphaFold
// DB) for a structure template; structure and trajectory files or an MDposit simulation for a trajectory template. The
// template waits here (`pending`: a file's in settings.tmpPath, or a ready-made one's id) until one of them is given
// ('template-source') or the user goes back ('template-cancel'). A ready-made template opens as a new project with its
// id ('file-open' options.template), and the renderer runs its script once the editor is ready (templateRun.js).
const { ipcMain, dialog } = require('electron')
const fs = require('fs')
const path = require('path')
const settings = require('./settings')
const shared = require('./shared-vars')
const { chooseTemplate, chooseTemplateFiles } = require('./fs-module')
const { resizeWindow } = require('./windows-module')
const { versionProblem } = require('./common')
const { downloadStructureCode } = require('./structure-code')
const { downloadMdposit, isMdpositBusy } = require('./mdposit')

// { builtin: id, name, trajectory } (a ready-made template) or a template file opened (fs-module.js decompressTemplate,
// with `chosen`: false while the window only shows it, true once it is used)
let pending = null
// background.js's: opens a structure (and trajectory) as a new project
let startNewProject = null

// what the start screen shows of the template waiting for its structure
const describe = (status) => status.builtin
    ? { name: status.name, trajectory: status.trajectory, builtin: true }
    : { name: path.basename(status.path), trajectory: 'trajectory' in status.files.json }
const waiting = () => pending && (pending.builtin || pending.chosen)

// the button and the menu: the template waiting is shown again, else the templates window
const importTemplate = async () => {
    const win = await shared.ensureMainWindow()
    if(waiting()) {
        win.webContents.send('template-chosen', describe(pending))
        return
    }
    win.webContents.send('show-templates')
}

// a template file's own folder only: settings.tmpPath may be another project's by then
const dropPending = () => {
    if(!pending) return
    const folder = pending.builtin ? null : pending.tmp_path
    pending = null
    if(!folder) return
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
    if(status.builtin) {
        startNewProject(structure, path.basename(structure), trajectory, { assembly, template: status.builtin })
        return
    }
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

const registerTemplateHandlers = (options) => {
    startNewProject = options.startNewProject
    ipcMain.on('import-template', () => importTemplate())
    ipcMain.on('template-cancel', () => dropPending())
    ipcMain.handle('template-pending', () => waiting() ? describe(pending) : null)

    // the templates window: a template file chosen and opened, to show what it holds before it is used. { name, json,
    // warning? } | { error } (it cannot be used: not a template, too old or too new) | { cancelled }
    ipcMain.handle('template-file-choose', () => {
        dropPending()
        const status = chooseTemplate(settings.template_extensions)
        if(status === undefined) return { cancelled: true }
        if(status.error) return { error: `It could not be opened: ${status.msg}` }
        const problem = versionProblem(status.files.json.version)
        if(problem.error) {
            pending = status
            dropPending()
            return { name: path.basename(status.path), error: problem.error }
        }
        pending = { ...status, chosen: false }
        return { name: path.basename(status.path), json: status.files.json, warning: problem.warning || null }
    })
    // the templates window's Use: the template file shown, or a ready-made one ({ id, name, trajectory }); the start
    // screen then asks for its structure
    ipcMain.handle('template-use', (event, builtin = null) => {
        if(builtin) {
            dropPending()
            pending = { builtin: builtin.id, name: builtin.name, trajectory: !!builtin.trajectory }
        } else if(!pending || pending.builtin) {
            return { error: 'No template file is open: choose it again.' }
        } else {
            pending.chosen = true
        }
        event.sender.send('template-chosen', describe(pending))
        return { ok: true }
    })

    // the template's structure: { kind: 'files' } (a file, or a structure and a trajectory, chosen here), { kind: 'code',
    // code, assembly }, { kind: 'mdposit', request } (the MDposit form's). { ok } | { error } | { cancelled }; nothing
    // when a file dialog is closed
    ipcMain.handle('template-source', async (event, source) => {
        if(!waiting()) return { error: 'No template is waiting for a structure: choose it again.' }
        if(shared.projectStarted) return { error: 'Before using a template, please save and close the current project.' }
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
            if(!waiting() || shared.projectStarted) return { error: 'Another project was opened during the download.' }
            openWith(result.path, null, !!source.assembly)
            return { ok: true }
        }
        if(source.kind === 'mdposit') {
            if(!trajectory) return { error: 'This template has no trajectory: choose a structure file or a structure code.' }
            const progress = (p) => { if(!event.sender.isDestroyed()) event.sender.send('mdposit-progress', p) }
            const result = await downloadMdposit({ ...source.request, withStructure: true }, progress, confirmWholeSystem)
            if(result.error || result.cancelled) return result
            if(!waiting() || shared.projectStarted) return { error: 'Another project was opened during the download.' }
            openWith(result.structure.path, result.trajectory.path)
            return { ok: true }
        }
        return { error: `Unknown source ${source.kind}.` }
    })
}

module.exports = { importTemplate, registerTemplateHandlers, templatePending: () => !!waiting() }
