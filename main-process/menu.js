const { /*ipcMain,*/ Menu, shell, dialog, app } = require('electron');
const { openSingleFile, openTrajectoryFiles, openProject, saveProject, saveProjectAs, exportTemplate, exportContents, saveContent, removeTmpFolder } = require('./fs-module');
const { /*openMainWindow,*/ resizeWindow } = require('./windows-module');
const { checkVersion  } = require('./common');
const { reportOpenError } = require('./projectFormat');
const { addRecent } = require('./recent');
const { isMdpositBusy } = require('./mdposit');
const { runScriptFromMenu } = require('./scripts');
const { showConnectionWindow, saveClaudeCodeScript } = require('./claudeCode');
const { importTemplate, templatePending } = require('./templateImport');
const { checkForUpdates } = require('./updates');
const { openLicense } = require('./licenses');

// the assistant (roadmap item 9): for now the connection of Claude Code and opencode (main-process/claudeCode.js), on the start screen
// and in the editor
const assistantMenu = {
    id: 'assistantMenu',
    label: 'Assistant',
    submenu: [
        {
            // the in-app assistant's panel (roadmap item 9, part 4): the editor's Assistant tab, or beside the start dialog
            label: 'Assistant Panel',
            accelerator: 'CommandOrControl+L',
            click: () => {
                const win = shared.mainWindow
                if(win && !win.isDestroyed()) win.webContents.send('assistant-panel')
            }
        },
        {
            label: 'Connection…',
            click: () => showConnectionWindow()
        },
        { type: 'separator' },
        {
            // a script of the editor's commands (roadmap item 9, main-process/scripts.js); locked while something drives
            // the editor (menuLock.js, by its id)
            id: 'runScript',
            label: 'Run Script…',
            click() { runScriptFromMenu() }
        },
        {
            // what the assistants (in biomovies or in other apps) ran on the project worked on (main-process/claudeCode.js,
            // commands/sessionRecord.js)
            label: 'Save the Assistant\'s Commands as Script…',
            click() { saveClaudeCodeScript() }
        }
    ]
}

// The Debugging menu (the developer tools, an error thrown on purpose): hidden in the released app (the beta, 0.11.4),
// shown by a key combination nobody types by chance, Cmd+Alt+Shift+D (Ctrl+Alt+Shift+D), which shows or hides it
// again (background.js, before-input-event). Shown from the start when run from the sources (npm run electron:serve).
// Hidden means left out of the menus, not `visible: false`: Linux's menu bar shows a top-level menu all the same
// (seen on Ubuntu, 0.11.5).
const debugging = { shown: !app.isPackaged }
const debugMenu = () => ({
    id: 'debugMenu',
    label: 'Debugging',
    submenu: [
        {
            role: 'toggledevtools'
        },
        {
            label: 'Throw error',
            click() {
                throw new Error('THIS IS AN ERROR IN THE BG');
            }
        }
    ]
})

// an MDposit download is preparing a new project, or a template waits for its structure on the start screen
// (main-process/templateImport.js): nothing else may start one meanwhile
const downloadInProgress = () => {
    if(templatePending()) {
        dialog.showMessageBox({ title: 'Template', buttons: ['Ok'], type: 'info', message: 'A template is waiting for its structure. Please choose it on the start screen, or press Back there.' })
        return true
    }
    if(!isMdpositBusy()) return false
    dialog.showMessageBox({ title: 'Download in progress', buttons: ['Ok'], type: 'info', message: 'An MDposit download is in progress. Please wait until it finishes, or cancel it.' })
    return true
}
const shared = require('./shared-vars');
const settings = require('../main-process/settings');
//const { loadRoute } = require('../main-process/routing')
const { name } = require('../package.json');
const path = require('path');
//const { stat } = require('fs');

// opens the export window of the editor on one of its presets (useExport.js EXPORT_PRESETS)
const showExport = (kind) => {
    if(!shared.projectStarted) {
        dialog.showMessageBox({
            title: 'Warning',
            buttons: ['Ok'],
            type: 'warning',
            message: 'For creating a video you must open an existing project or create a new one.',
        });
        return
    }
    shared.mainWindow.webContents.send('show-export', kind)
}

const template = [
    // { role: 'appMenu' }
    ...(settings.isMac ? [{
        label: name,
        submenu: [
            { role: 'about' },
            { label: 'Check for Updates…', click: () => checkForUpdates() },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' }
        ]
    }] : [{
        label: name,
        submenu: [
            {
                role: 'about',
                label: 'About',
                click: () => app.showAboutPanel(),
            },
            { label: 'Check for Updates…', click: () => checkForUpdates() },
            { type: 'separator' },
            { 
                role: 'quit',
                label: 'Exit',
                accelerator: 'CommandOrControl+Q' 
            }
        ]
    }]),
    {
        id: 'editMenu',
        label: 'Edit',
        submenu: [ 
            {
                label: 'Undo',
                accelerator: 'CommandOrControl+Z',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('undo')
                }
            },
            {
                label: 'Redo',
                accelerator: 'CommandOrControl+Shift+Z',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('redo')
                }
            },
            { type: 'separator' },
            // roles, not `selector` (an option Electron does not have: those items did nothing, so on macOS Cmd+X/C/V
            // never reached the text fields, which only get them through the menu)
            { role: 'cut' },
            { role: 'copy' },
            { role: 'paste' },
            { role: 'selectAll' },
        ]

    },
    {
        id: 'projectMenu',
        label: 'Project',
        submenu: [
            {
                label: 'Save Project',
                accelerator: 'CommandOrControl+S',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        const win = shared.mainWindow
                        saveProject(win, settings.project_extensions)
                    } 
                }
            },
            {
                label: 'Save Project As',
                accelerator: 'CommandOrControl+Shift+S',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        const win = shared.mainWindow
                        saveProjectAs(win, settings.project_extensions)
                    } 
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Load Trajectory…',
                accelerator: 'CommandOrControl+Shift+L',
                click() {
                    // a trajectory for the structure of the open project (src/components/representation/MolstarViewport.vue
                    // 'attach-trajectory' attaches it and answers with 'trajectory-attached', see background.js)
                    if(!shared.projectStarted) return
                    if(shared.isTraj) {
                        dialog.showMessageBox({
                            title: 'Warning',
                            buttons: ['Ok'],
                            type: 'warning',
                            message: 'This project already has a trajectory.',
                        });
                        return
                    }
                    const paths = dialog.showOpenDialogSync({
                        title: 'Load trajectory',
                        message: 'Please choose a trajectory of the structure of this project',
                        filters: [{ name: 'trajectory', extensions: settings.trajectory_extensions }]
                    })
                    if(!paths || !paths.length) return
                    shared.isTraj = true
                    shared.trajPath = paths[0]
                    shared.mainWindow.webContents.send('attach-trajectory', paths[0])
                }
            },
            {
                label: 'Remove Trajectory…',
                async click() {
                    // MolstarViewport.vue 'detach-trajectory' removes it and answers with 'trajectory-detached' (background.js)
                    if(!shared.projectStarted) return
                    if(!shared.isTraj) {
                        dialog.showMessageBox({ title: 'Warning', buttons: ['Ok'], type: 'warning', message: 'This project has no trajectory.' });
                        return
                    }
                    const { response } = await dialog.showMessageBox(shared.mainWindow, {
                        type: 'warning',
                        title: 'Remove trajectory',
                        buttons: ['Remove', 'Cancel'],
                        defaultId: 1,
                        cancelId: 1,
                        message: 'Remove the trajectory from this project? The structure stays; the trajectory settings of every clip are lost, and this cannot be undone.'
                    })
                    if(response === 0) shared.mainWindow.webContents.send('detach-trajectory')
                }
            },
            {
                // the templates window (main-process/templateImport.js): a new project from this one's structure, with
                // the template chosen (of the project's kind)
                label: 'Apply Template…',
                click() {
                    if(!shared.projectStarted || shared.exporting) return
                    shared.mainWindow.webContents.send('show-templates', { apply: true, trajectory: !!shared.isTraj })
                }
            },
            {
                label: 'Export Project As Template',
                accelerator: 'CommandOrControl+Shift+E',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        const win = shared.mainWindow
                        exportTemplate(win, settings.template_extensions)
                    } 
                }
            },
            {
                // what the project holds, as files in a folder (project.json, the structure, the trajectory): biomovies'
                // own format cannot be unzipped (roadmap item 13, fs-module.js exportContents)
                label: 'Export Project Contents…',
                click() {
                    if(shared.projectStarted && !shared.exporting) exportContents(shared.mainWindow)
                }
            },
            {
                type: 'separator'
            },
            {
                id: 'close-project',
                label: 'Close Project',
                accelerator: 'CommandOrControl+W',
                click() {

                    if(shared.projectStarted) {

                        const wdw = shared.mainWindow
                        // check to renderer if project is saved or not
                        wdw.webContents.send('get-saved-status', 'project');

                        console.log("calling ctrl + W")

                    }

                }
            }
        ]
    },
    {
        id: 'viewMenu',
        label: 'View',
        submenu: [ 
            {
                label: 'Stage',
                accelerator: 'Alt+Shift+S',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('view-stage')
                }
            },
            {
                label: 'Timeline',
                accelerator: 'Alt+Shift+T',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('view-timeline')
                }
            },
            {
                label: 'Representations',
                accelerator: 'Alt+Shift+R',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('view-representations')
                }
            },
            {
                id: 'tools',
                label: 'Tools',
                accelerator: 'Alt+Shift+O',
                type: 'checkbox', 
                checked: true,
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('view-tools')
                }
            },
            {
                id: 'status-bar',
                label: 'Status Bar',
                accelerator: 'Alt+Shift+B',
                type: 'checkbox', 
                checked: true,
                click(item) {
                    const win = shared.mainWindow
                    win.webContents.send('status-bar', item.checked)
                }
            },
            { type: 'separator' },
            {
                // exploration mode (src/modules/timeline/exploration.js): on with the timeline cursor on a clip, off again
                label: 'Explore Stage',
                accelerator: 'Alt+Shift+E',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('shortcut', 'explore')
                }
            },
            { type: 'separator' },
            {
                id: 'menu-theme',
                accelerator: 'Alt+Shift+H',
                label: 'Light Theme',
                click() {
                    const win = shared.mainWindow
                    win.webContents.send('change-theme')
                }
            },
        ]

    },
    {
        id: 'timelineMenu',
        label: 'Timeline',
        submenu: [
            {
                label: 'New Item',
                submenu: [
                    {
                        label: 'Create New Clip',
                        accelerator: 'Shift+CommandOrControl+C',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-clip')
                        }
                    },
                    {
                        label: 'Create New Clip Before',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-clip-before')
                        }
                    },
                    {
                        label: 'Create New Cloned Clip',
                        accelerator: 'Alt+CommandOrControl+C',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-cloned-clip')
                        }
                    },
                    {
                        label: 'Create New Cloned Clip Before',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-cloned-clip-before')
                        }
                    },
                    {
                        label: 'Create New Transition',
                        accelerator: 'Shift+CommandOrControl+T',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-transition')
                        }
                    },
                    {
                        label: 'Create New Fade In Transition',
                        accelerator: !settings.isMac ? 'CommandOrControl+Alt+I' : 'Shift+CommandOrControl+I',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-fade-in')
                        }
                    },
                    {
                        label: 'Create New Fade Out Transition',
                        accelerator: 'Shift+CommandOrControl+O',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-fade-out')
                        }
                    },
                    {
                        label: 'Create New Description',
                        accelerator: 'Shift+CommandOrControl+D',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-description')
                        }
                    },
                    {
                        label: 'Create New Description Before',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-description-before')
                        }
                    },
                    {
                        label: 'Create New Cloned Description',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-cloned-description')
                        }
                    },
                    {
                        label: 'Create New Cloned Description Before',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-cloned-description-before')
                        }
                    }
                ]
            },
            {
                label: 'Split Clip or Description at Cursor',
                accelerator: 'CommandOrControl+Shift+X',
                click: ()  => {
                    const win = shared.mainWindow
                    win.webContents.send('shortcut', 'split-clip')
                }
            },
            {
                label: 'Join Clips or Descriptions',
                accelerator: 'CommandOrControl+Shift+J',
                click: ()  => {
                    const win = shared.mainWindow
                    win.webContents.send('shortcut', 'join-clips')
                }
            },
            { type: 'separator' },
            {
                label: 'Controls',
                submenu: [
                    {
                        label: 'Reset Timeline',
                        accelerator: 'Alt+CommandOrControl+R',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'reset')
                        }
                    },
                    {
                        label: 'Pan Mode',
                        accelerator: 'Alt+CommandOrControl+A',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'pan')
                        }
                    },
                    {
                        label: 'Zoom Mode',
                        accelerator: 'Alt+CommandOrControl+Z',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'zoom')
                        }
                    }
                ]
            },
            { type: 'separator' },
            {
                label: 'Keyframes Actions',
                submenu: [
                    {
                        label: 'Align All to First',
                        accelerator: settings.isLinux ? 'CommandOrControl+Up' : 'Alt+CommandOrControl+Shift+Up',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'align-kfs-all')
                        }
                    },
                    {
                        label: 'Align All to Cursor Keyframe',
                        accelerator: 'Alt+CommandOrControl+Shift+C',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'align-kfs-all-cursor')
                        }
                    },
                    {
                        label: 'Align All to Last',
                        accelerator: settings.isLinux ? 'CommandOrControl+Down' : 'Alt+CommandOrControl+Shift+Down',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'align-kfs-all-last')
                        }
                    },
                    {
                        label: 'Select all Keyframes',
                        accelerator: 'CommandOrControl+Shift+K',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'select-all-kfs')
                        }
                    },
                    {
                        label: 'Associate Transition to Clip',
                        accelerator: 'CommandOrControl+Shift+A',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'associate-trans-clip')
                        }
                    },
                    {
                        label: 'Move to Left',
                        accelerator: 'CommandOrControl+Shift+Left',
                        // display-only on macOS, where Cmd+Shift+arrow did nothing as an accelerator: the key is handled in Timeline.vue
                        registerAccelerator: !settings.isMac,
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'move-left')
                        }
                    },
                    {
                        label: 'Move to Right',
                        accelerator: 'CommandOrControl+Shift+Right',
                        // display-only on macOS, where Cmd+Shift+arrow did nothing as an accelerator: the key is handled in Timeline.vue
                        registerAccelerator: !settings.isMac,
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'move-right')
                        }
                    }
                ]
            },
            { type: 'separator' },
            {
                label: 'Player',
                submenu: [
                    {
                        label: 'Go to First Frame',
                        accelerator: 'Shift+Up',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'first')
                        }
                    },
                    {
                        label: 'Go to Previous Frame',
                        accelerator: 'Shift+Left',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'previous')
                        }
                    },
                    {
                        label: 'Play / Pause',
                        accelerator: 'Shift+P',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'play')
                        }
                    },
                    {
                        label: 'Go to Next Frame',
                        accelerator: 'Shift+Right',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'next')
                        }
                    },
                    {
                        label: 'Go to Last Frame',
                        accelerator: 'Shift+Down',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'last')
                        }
                    }
                ]
            }
        ]
    },
    {
        id: 'videoMenu',
        label: 'Create Video',
        submenu: [
            // export pipeline (enhancements roadmap item 10): the export window inside the editor (ModalExport.vue)
            {
                label: 'New Preview',
                accelerator: 'CommandOrControl+P',
                click: () => showExport('preview')
            },
            {
                label: 'New Movie',
                accelerator: 'CommandOrControl+M',
                click: () => showExport('movie')
            },
            {
                label: 'New GIF',
                accelerator: 'CommandOrControl+G',
                click: () => showExport('gif')
            }
        ]
    },
    assistantMenu,
    {
        id: 'helpMenu',
        role: 'help',
        // for disabling the search box
        //label: 'help',
        submenu: [
            {
                label: 'Documentation',
                accelerator: 'CommandOrControl+D',
                click() {
                    // link to read the docs
                    shell.openExternal(settings.readthedocs)
                }
            },
            {
                // guided tours inside the app (main-process/tours.js, src/modules/tours)
                label: 'Tours…',
                async click() {
                    const win = shared.ensureMainWindow ? await shared.ensureMainWindow() : shared.mainWindow
                    if(win && !win.isDestroyed()) win.webContents.send('show-tours')
                }
            },
            {
                label: 'Offline Documentation',
                click() {
                    saveContent('manual.pdf', settings.docs_extensions)
                }
            },
            {
                label: 'Release Notes',
                click() {
                    // link to read the docs release notes
                    shell.openExternal(`${settings.readthedocs}en/latest/releases.html`)
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Gallery',
                click() {
                    // link to web gallery
                    shell.openExternal(`${settings.web}#gallery`)
                }
            },
            {
                label: 'Tutorials',
                click() {
                    // link to web tutorials
                    shell.openExternal(`${settings.web}#tutorials`)
                }
            },
            {
                type: 'separator'
            },
            /*{
                label: 'Source Code',
                click() {
                    shell.openExternal(settings.repo)
                }
            },*/
            {
                label: 'Report Issue',
                click() {
                    shell.openExternal(`${settings.repo}issues/new/choose`)
                }
            },
            {
                label: 'License',
                click() {
                    openLicense('LICENSE.txt')
                }
            },
            {
                label: 'Third-Party Licenses',
                click() {
                    openLicense('THIRD_PARTY_LICENSES.txt')
                }
            }
        ]
    }
]

// the Debugging menu, only when shown (debugMenu above)
if(debugging.shown) template.push(debugMenu())

// this menu only in linux
/*if (process.platform == 'linux') { // darwin, win32
    template.push(
        {
            label: 'Linux',
            submenu: [
                {
                    label: 'About linux',
                    click() {
                        //console.log("help")
                        shell.openExternal('https://www.linux.org/')
                    }
                }
            ]
        }
    )
}*/

/*const menu = Menu.buildFromTemplate(template)
module.exports = menu*/

module.exports.menu = Menu.buildFromTemplate(template)

module.exports.template_in = template

// shows or hides the Debugging menu (the key combination, background.js): added to both templates or taken out of them,
// and both menus built again from them (the templates hold the menus' state: background.js builds the editor's from
// its template too); the one in use is set again, the editor's when a project is open, and locked if it was
module.exports.toggleDebugging = () => {
    debugging.shown = !debugging.shown
    for(const entries of [template, template2]) {
        const i = entries.findIndex(item => item.id === 'debugMenu')
        if(i >= 0) entries.splice(i, 1)
        if(debugging.shown) entries.push(debugMenu())
    }
    module.exports.menu = Menu.buildFromTemplate(template)
    module.exports.menu_init = Menu.buildFromTemplate(template2)
    Menu.setApplicationMenu(shared.projectStarted ? module.exports.menu : module.exports.menu_init)
    require('./menuLock').relockMenu()
    return debugging.shown
}


const template2 = [
    // { role: 'appMenu' }
    ...(settings.isMac ? [{
        label: name,
        submenu: [
            { role: 'about' },
            { label: 'Check for Updates…', click: () => checkForUpdates() },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' }
        ]
    }] : [{
        label: name,
        submenu: [
            //{ role: 'about' },
            {
                role: 'about',
                label: 'About',
                click: () => app.showAboutPanel(),
            },
            { label: 'Check for Updates…', click: () => checkForUpdates() },
            { type: 'separator' },
            { 
                role: 'quit',
                label: 'Exit',
                accelerator: 'CommandOrControl+Q' 
            }
        ]
    }]),
    // the text fields of the start screen (structure code, MDposit accession) only get Cmd+X/C/V/A and undo from a menu on macOS
    {
        label: 'Edit',
        submenu: [
            { role: 'undo' },
            { role: 'redo' },
            { type: 'separator' },
            { role: 'cut' },
            { role: 'copy' },
            { role: 'paste' },
            { role: 'selectAll' },
        ]
    },
    {
        id: 'projectMenu',
        label: 'Project',
        submenu: [
            {
                label: 'New Project',
                accelerator: 'CommandOrControl+Shift+N',
                async click() {
                    if(downloadInProgress()) return
                    if(!shared.projectStarted) {
                        console.log("create new project")
                        const win = await shared.ensureMainWindow()
                        const path = openSingleFile(win, settings.structure_extensions)
                        if(path !== undefined) resizeWindow(win, 1)
                    } else {
                        dialog.showMessageBox({
                            title: 'Warning',
                            buttons: ['Ok'],
                            type: 'warning',
                            message: 'Before creating a new project, please save and close the current one.',
                        });
                    }
                }
            },
            {
                label: 'New Project from Structure Code…',
                accelerator: 'CommandOrControl+Shift+P',
                async click() {
                    if(downloadInProgress()) return
                    // the code is typed in the start screen (Home.vue), which then asks the main process to download it
                    if(!shared.projectStarted) (await shared.ensureMainWindow()).webContents.send('show-code-form')
                }
            },
            {
                label: 'New Project from MDposit…',
                accelerator: 'CommandOrControl+Shift+M',
                async click() {
                    // the simulation is chosen in the start screen (Home.vue), which then asks the main process to download it
                    if(!shared.projectStarted) (await shared.ensureMainWindow()).webContents.send('show-mdposit-form')
                }
            },
            {
                label: 'New Project with Trajectory',
                accelerator: 'CommandOrControl+Shift+T',
                async click() {
                    if(downloadInProgress()) return
                    if(!shared.projectStarted) {
                        console.log("create new project with trajectory")
                        const win = await shared.ensureMainWindow()
                        const status = openTrajectoryFiles(win, [...settings.structure_extensions, ...settings.trajectory_extensions])
                        if(status) resizeWindow(win, 1)
                    } else {
                        dialog.showMessageBox({
                            title: 'Warning',
                            buttons: ['Ok'],
                            type: 'warning',
                            message: 'Before creating a new project, please save and close the current one.',
                        });
                    }
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Open Project',
                accelerator: 'CommandOrControl+Shift+O',
                async click() {
                    if(downloadInProgress()) return
                    if(!shared.projectStarted) {
                        const win = await shared.ensureMainWindow()
                        const status = openProject(win, settings.project_extensions)

                        if(status !== undefined) {

                            if(status.error) {
                                // a file of a newer biomovies: says so, with Check for Updates (projectFormat.js)
                                reportOpenError(status)

                            } else {

                                console.log(`open project from ${status.tmp_path}`)

                                if(!checkVersion(status.files.json.version)) {
                                    removeTmpFolder()
                                    return false;
                                  }
                            
                                // send structure file path and json object
                                win.webContents.send('file-open', status.files.structure, /*status.files.trajectory,*/ status.files.json)
                                // send file name for putting it into window's title
                                win.webContents.send('file-path', path.basename(status.path))

                                shared.projectStarted = true
                                shared.projectCreated = true

                                addRecent(status.path)

                                resizeWindow(win, 1)

                            }
                        }
                    } else {
                        dialog.showMessageBox({
                            title: 'Warning',
                            buttons: ['Ok'],
                            type: 'warning',
                            message: 'Before opening a new project, please save and close the current one.',
                        });
                    }
                    
                }
            },
            ...(settings.isMac)?[
            {
                label: 'Open Recent',
                //accelerator: 'CommandOrControl+Shift+R',
                role: 'recentdocuments',
                submenu: [
                    {
                    label: 'Clear Recent',
                    role: 'clearrecentdocuments'
                    }
                ]
            }]:[], 
            {
                type: 'separator'
            },
            {
                label: 'New Project from Template…',
                accelerator: !settings.isMac ? 'CommandOrControl+Alt+I' : 'CommandOrControl+Shift+I',
                click: async () => {
                    if(isMdpositBusy()) return downloadInProgress()
                    if(!shared.projectStarted) {
                        // the templates window, then the template's structure on the start screen
                        await importTemplate()
                    } else {
                        dialog.showMessageBox({
                            title: 'Warning',
                            buttons: ['Ok'],
                            type: 'warning',
                            message: 'Before starting a project from a template, please save and close the current one.',
                        });
                    }
                }
            },
        ]
    },
    assistantMenu,
    {
        id: 'helpMenu',
        role: 'help',
        // for disabling the search box
        //label: 'help',
        submenu: [
            {
                label: 'Documentation',
                accelerator: 'CommandOrControl+D',
                click() {
                    // link to read the docs
                    shell.openExternal(settings.readthedocs)
                }
            },
            {
                // guided tours inside the app (main-process/tours.js, src/modules/tours)
                label: 'Tours…',
                async click() {
                    const win = shared.ensureMainWindow ? await shared.ensureMainWindow() : shared.mainWindow
                    if(win && !win.isDestroyed()) win.webContents.send('show-tours')
                }
            },
            {
                label: 'Offline Documentation',
                click() {
                    saveContent('manual.pdf', settings.docs_extensions)
                }
            },
            {
                label: 'Release Notes',
                click() {
                    // link to read the docs release notes
                    shell.openExternal(`${settings.readthedocs}en/latest/releases.html`)
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Gallery',
                click() {
                    // link to web gallery
                    shell.openExternal(`${settings.web}#gallery`)
                }
            },
            {
                label: 'Tutorials',
                click() {
                    // link to web tutorials
                    shell.openExternal(`${settings.web}#tutorials`)
                }
            },
            {
                type: 'separator'
            },
            /*{
                label: 'Source Code',
                click() {
                    shell.openExternal(settings.repo)
                }
            },*/
            {
                label: 'Report Issue',
                click() {
                    shell.openExternal(`${settings.repo}issues/new/choose`)
                }
            },
            {
                label: 'License',
                click() {
                    openLicense('LICENSE.txt')
                }
            },
            {
                label: 'Third-Party Licenses',
                click() {
                    openLicense('THIRD_PARTY_LICENSES.txt')
                }
            }
        ]
    }
]

// the Debugging menu, only when shown (debugMenu above)
if(debugging.shown) template2.push(debugMenu())

/*const menu_init = Menu.buildFromTemplate(template2)
module.exports = menu_init*/

module.exports.menu_init = Menu.buildFromTemplate(template2)