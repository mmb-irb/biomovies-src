// New Project from Template (start screen button, Project menu; roadmap items 27 and 28): the templates window
// (src/components/common/ModalTemplates.vue) chooses a ready-made template (a script inside the app, src/modules/
// templates/readyTemplates.js) or a template file (.tbiomovies, chosen and opened here); then the start screen
// (Home.vue) asks for its structure from the sources that fit it: a structure file or a structure code (PDBe, AlphaFold
// DB) for a structure template; structure and trajectory files or an MDposit simulation for a trajectory template. The
// template waits here (`pending`: a file's in settings.tmpPath, or a ready-made one's id) until one of them is given
// ('template-source') or the user goes back ('template-cancel'). A ready-made template opens as a new project with its
// id ('file-open' options.template), and the renderer runs its script once the editor is ready (templateRun.js).
// Project > Apply Template... (the same window, in the editor): a new project from the open one's structure (and
// trajectory, and whether it shows the biological assembly), with the template; the open one is asked to be saved first
// and closed ('template-apply').
const { app, ipcMain, dialog } = require('electron')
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
// background.js's: opens a structure (and trajectory) as a new project; closes the open one; asks to save it first
let startNewProject = null
let closeProject = null
let confirmClose = null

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
    // the template's folder holds only its project.json, read already
    if(settings.tmpPath !== status.tmp_path) fs.rmSync(status.tmp_path, { recursive: true, force: true })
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

// Apply Template: the open project's structure (and trajectory) copied to a folder of their own, which becomes the new
// project's temporary folder: the open project's own (a project opened, a download) is removed when it closes
const copyProjectFiles = (structure, trajectory) => {
    const folder = fs.mkdtempSync(path.join(app.getPath('temp'), 'biomovies-'))
    const copy = (file) => {
        const to = path.join(folder, path.basename(file))
        fs.copyFileSync(file, to)
        return to
    }
    try {
        return { folder, structure: copy(structure), trajectory: trajectory ? copy(trajectory) : null }
    } catch(error) {
        fs.rmSync(folder, { recursive: true, force: true })
        throw error
    }
}

// the start screen back after a project closed, listening again (Home.vue 'start-screen-ready')
const startScreenReady = () => new Promise((resolve) => {
    const timer = setTimeout(() => { ipcMain.removeListener('start-screen-ready', onReady); resolve() }, 15000)
    const onReady = () => { clearTimeout(timer); resolve() }
    ipcMain.once('start-screen-ready', onReady)
})

const registerTemplateHandlers = (options) => {
    ({ startNewProject, closeProject, confirmClose } = options)
    ipcMain.on('import-template', () => importTemplate())
    ipcMain.on('template-cancel', () => dropPending())
    ipcMain.handle('template-pending', () => waiting() ? describe(pending) : null)

    // the templates window: a template file chosen and opened, to show what it holds before it is used. { name, json,
    // warning? } | { error } (it cannot be used: not a template, too old or too new) | { cancelled }
    ipcMain.handle('template-file-choose', () => {
        dropPending()
        // opening it makes its folder the temporary one (fs-module.js decompressTemplate): the open project's (Apply
        // Template), or a download's, is kept
        const tmpPath = settings.tmpPath
        const status = chooseTemplate(settings.template_extensions)
        settings.tmpPath = tmpPath
        if(status === undefined) return { cancelled: true }
        // a template of a newer biomovies (projectFormat.js): its message as it is (it says to update)
        if(status.error) return { error: status.newer ? status.msg : `It could not be opened: ${status.msg}` }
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

    // Apply Template: { builtin } (a ready-made template) or the template file shown, on a new project from the open
    // one's `structure` (its file, from the renderer; the trajectory is shared.trajPath) and `assembly`, after `saved`
    // or asking to save it. { ok } | { error } | { cancelled } (the save cancelled or failed: the project stays open)
    ipcMain.handle('template-apply', async (event, request) => {
        if(!shared.projectStarted) return { error: 'No project is open.' }
        if(shared.exporting) return { error: 'A video is being made: wait until it finishes.' }
        if(!request.builtin && (!pending || pending.builtin)) return { error: 'No template file is open: choose it again.' }
        const needsTrajectory = request.builtin ? !!request.builtin.trajectory : 'trajectory' in pending.files.json
        if(needsTrajectory !== !!shared.isTraj) {
            return { error: needsTrajectory ? 'This template needs a trajectory, and this project has none.' : 'This template is for a structure without a trajectory, and this project has one.' }
        }
        let copies
        try {
            copies = copyProjectFiles(request.structure, shared.isTraj ? shared.trajPath : null)
        } catch(error) {
            return { error: `The project's files could not be copied: ${error.message}` }
        }
        const win = shared.mainWindow
        if(!(await confirmClose(win, request.saved))) {
            fs.rmSync(copies.folder, { recursive: true, force: true })
            return { cancelled: true }
        }
        event.sender.send('templates-hide')
        const ready = startScreenReady()
        closeProject(win)
        await ready
        settings.tmpPath = copies.folder
        if(request.builtin) {
            dropPending()
            pending = { builtin: request.builtin.id, name: request.builtin.name, trajectory: needsTrajectory }
        }
        openWith(copies.structure, copies.trajectory, !!request.assembly)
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
            // a tour's Show me (main-process/tours.js): the files shipped with the app, without the dialog
            const tour = source.tour ? require('./tours').tourFiles() : null
            const files = tour ? (trajectory ? tour.simulation : { structure: tour.structure, trajectory: null })
                : chooseTemplateFiles(trajectory, settings.structure_extensions, settings.trajectory_extensions)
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
