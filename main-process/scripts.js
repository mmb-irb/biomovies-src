// Scripts of the editor's commands (roadmap item 9, src/modules/commands): Assistant > Run Script... picks a JSON
// script, which the renderer runs (src/modules/commands/runner.js runScriptFile), on the start screen or in the editor.
// What a script makes goes next to it, in its folder only: its results (<script>.results.json).
const { dialog, ipcMain } = require('electron')
const fs = require('fs')
const path = require('path')
const shared = require('./shared-vars')

// the folder of the script being run: where its outputs go
let scriptDir = null

const runScriptFromMenu = async () => {
    if(shared.ensureMainWindow) await shared.ensureMainWindow()
    const paths = dialog.showOpenDialogSync({
        title: 'Run script',
        message: 'Choose a script of commands (.json)',
        filters: [{ name: 'biomovies script', extensions: ['json'] }]
    })
    if(!paths || !paths.length) return
    let content
    try {
        content = fs.readFileSync(paths[0], 'utf8')
    } catch (e) {
        dialog.showErrorBox('Run script', `The script could not be read. ${e.message}`)
        return
    }
    scriptDir = path.dirname(paths[0])
    shared.mainWindow.webContents.send('run-script', { name: path.basename(paths[0]), dir: scriptDir, content })
}

// a file written by a script into its folder: the name is reduced to a plain file name
const scriptOutputPath = (name) => {
    if(!scriptDir) throw new Error('No script is being run')
    const base = path.basename(String(name)).replace(/[^\w.\- ]/g, '_')
    if(!base || base.startsWith('.')) throw new Error(`Not a file name: ${name}`)
    return path.join(scriptDir, base)
}

const registerScriptHandlers = () => {
    // a script's createProject from files on this computer (commands/scriptSource.js): the ones not there any more
    // (relative to the script's folder, as createProject takes them), [{ kind, path }]
    ipcMain.handle('script-missing-files', (event, { file, trajectory, baseDir }) => {
        const missing = []
        for(const [kind, name] of [['structure', file], ['trajectory', trajectory]]) {
            if(!name) continue
            const full = path.isAbsolute(name) || !baseDir ? name : path.resolve(baseDir, name)
            if(!fs.existsSync(full) || !fs.statSync(full).isFile()) missing.push({ kind, path: full })
        }
        return missing
    })
    // the files that take their place, chosen as a template's are (fs-module.js chooseTemplateFiles): { structure,
    // trajectory } or undefined
    ipcMain.handle('script-choose-files', (event, { trajectory }) => {
        const { chooseTemplateFiles } = require('./fs-module')
        const settings = require('./settings')
        return chooseTemplateFiles(!!trajectory, settings.structure_extensions, settings.trajectory_extensions)
    })
    // a file a script makes (a screenshot, renderer's commands/runner.js): next to it, in its folder only
    ipcMain.handle('script-write-file', async (event, { name, data }) => {
        try {
            const file = scriptOutputPath(name)
            fs.writeFileSync(file, Buffer.from(data))
            return { file }
        } catch (e) {
            return { error: e.message }
        }
    })
    // the end of a script: its results next to it, and a dialog when asked (a failure, or no editor to show a toast)
    ipcMain.handle('script-finished', async (event, { name, ok, message, results, showDialog }) => {
        let file = null
        try {
            file = scriptOutputPath(`${String(name).replace(/\.json$/i, '')}.results.json`)
            fs.writeFileSync(file, JSON.stringify(results, null, 2))
        } catch (e) {
            file = null
            console.error(`Script results not written: ${e.message}`)
        }
        if(showDialog) {
            await dialog.showMessageBox(shared.mainWindow, {
                type: ok ? 'info' : 'warning',
                title: 'Run script',
                buttons: ['Ok'],
                message: ok ? 'Script run' : 'The script stopped',
                detail: `${message}${file ? `\n\nResults: ${file}` : ''}`
            })
        }
        return file
    })
}

module.exports = { runScriptFromMenu, registerScriptHandlers }
