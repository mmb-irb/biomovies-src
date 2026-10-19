const { /*ipcMain,*/ Menu, shell, dialog, app } = require('electron');
const { openSingleFile, openTrajectoryFiles, openProject, saveProject, saveProjectAs, exportTemplate, openTemplate, saveContent, removeTmpFolder } = require('./fs-module');
const { /*openMainWindow,*/ resizeWindow, openLowResVideo, openGIFVideo, openHDVideo } = require('./windows-module');
const { checkVersion  } = require('./common');
const { addRecent } = require('./recent');
const { isMdpositBusy } = require('./mdposit');

// an MDposit download is preparing a new project: nothing else may start one meanwhile
const downloadInProgress = () => {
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
    if(shared.videowin) {
        dialog.showMessageBox({
            title: 'Warning',
            buttons: ['Ok'],
            type: 'warning',
            message: `Please, close the ${shared.typeVideoWin} window of the old recorder and try again.`,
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
                label: 'Load Trajectory from MDposit…',
                accelerator: 'Alt+CommandOrControl+L',
                click() {
                    // the accession, frames and selection are chosen in the editor (ModalMdposit.vue), which then asks
                    // the main process to download it ('mdposit-load-trajectory', background.js)
                    if(!shared.projectStarted) return
                    if(shared.isTraj) {
                        dialog.showMessageBox({ title: 'Warning', buttons: ['Ok'], type: 'warning', message: 'This project already has a trajectory.' });
                        return
                    }
                    shared.mainWindow.webContents.send('show-mdposit-trajectory')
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
                        label: 'Create New Cloned Clip',
                        accelerator: 'Alt+CommandOrControl+C',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'new-cloned-clip')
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
                    }
                ]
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
                        label: 'Align to First',
                        accelerator: settings.isLinux ? 'CommandOrControl+Left' : 'Alt+CommandOrControl+Shift+Left',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'align-kfs-left')
                        }
                    },
                    {
                        label: 'Align to Last',
                        accelerator: settings.isLinux ? 'CommandOrControl+Right' : 'Alt+CommandOrControl+Shift+Right',
                        click: ()  => {
                            const win = shared.mainWindow
                            win.webContents.send('shortcut', 'align-kfs-right')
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
            },
            {
                type: 'separator'
            },
            // the recorder windows (screen capture / PNG frames + ffmpeg), kept for comparison until phase 3 removes them
            {
                label: 'Old Recorder (until 0.7.0)',
                submenu: [
                    {
                        label: 'New Preview',
                        click: async ()  => {
                            // ONLY IF PROJECT STARTED
                            if(shared.projectStarted) {
                                Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = true;
                                // if videowin exists and is different that this one, show dialog
                                if(shared.videowin && shared.typeVideoWin !== 'Fast Video') {
                                    console.log("warning, video window already open")
                                    dialog.showMessageBox({
                                        title: 'Warning',
                                        buttons: ['Ok'],
                                        type: 'warning',
                                        message: `Please, close the ${shared.typeVideoWin} modal window and try again.`,
                                    });
                                    return;
                                }
                                // if videowin exists and is this one, do nothing
                                if(shared.videowin && shared.typeVideoWin === 'Fast Video') return;
                                // if videowin doesn't exist, open it
                                const win = shared.mainWindow
                                shared.videowin = await openLowResVideo(win)
                                shared.typeVideoWin = 'Fast Video'
                            } else {
                                console.log("warning, no project started")
                                dialog.showMessageBox({
                                    title: 'Warning',
                                    buttons: ['Ok'],
                                    type: 'warning',
                                    message: 'For creating a video you must open an existing project or create a new one.',
                                });
                            }
                        }
                    },
                    {
                        label: 'New Movie',
                        click: async () => {
                            // ONLY IF PROJECT STARTED
                            if(shared.projectStarted) {
                                Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = true;
                                // if videowin exists and is different that this one, show dialog
                                if(shared.videowin && shared.typeVideoWin !== 'HD Video') {
                                    console.log("warning, video window already open")
                                    dialog.showMessageBox({
                                        title: 'Warning',
                                        buttons: ['Ok'],
                                        type: 'warning',
                                        message: `Please, close the ${shared.typeVideoWin} modal window and try again.`,
                                    });
                                    return;
                                }
                                // if videowin exists and is this one, do nothing
                                if(shared.videowin && shared.typeVideoWin === 'HD Video') return;
                                // if videowin doesn't exist, open it
                                const win = shared.mainWindow
                                shared.videowin = await openHDVideo(win)
                                shared.typeVideoWin = 'HD Video'
                            } else {
                                console.log("warning, no project started")
                                dialog.showMessageBox({
                                    title: 'Warning',
                                    buttons: ['Ok'],
                                    type: 'warning',
                                    message: 'For creating a video you must open an existing project or create a new one.',
                                });
                            }
                        }
                    },
                    {
                        label: 'New GIF',
                        click: async () => {
                            // ONLY IF PROJECT STARTED
                            if(shared.projectStarted) {
                                Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = true;
                                // if videowin exists and is different that this one, show dialog
                                if(shared.videowin && shared.typeVideoWin !== 'Animated GIF') {
                                    console.log("warning, video window already open")
                                    dialog.showMessageBox({
                                        title: 'Warning',
                                        buttons: ['Ok'],
                                        type: 'warning',
                                        message: `Please, close the ${shared.typeVideoWin} modal window and try again.`,
                                    });
                                    return;
                                }
                                // if videowin exists and is this one, do nothing
                                if(shared.videowin && shared.typeVideoWin === 'Animated GIF') return;
                                // if videowin doesn't exist, open it
                                const win = shared.mainWindow
                                shared.videowin = await openGIFVideo(win)
                                shared.typeVideoWin = 'Animated GIF'
                            } else {
                                console.log("warning, no project started")
                                dialog.showMessageBox({
                                    title: 'Warning',
                                    buttons: ['Ok'],
                                    type: 'warning',
                                    message: 'For creating a GIF you must open an existing project or create a new one.',
                                });
                            }
                        }
                    },
                    {
                        type: 'separator'
                    },
                    {
                        id: 'close-movie-win',
                        label: 'Close Video Window',
                        accelerator: 'CommandOrControl+Shift+W',
                        enabled: false,
                        click() {
                            // close video window (if opened)
                            if(shared.projectStarted && shared.videowin) {
                                shared.videowin.close();
                                Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = false;
                            }
                        }
                    }
                ]
            }
        ]
    },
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
                    shell.openExternal(`${settings.repo}blob/master/LICENSE`)
                }
            }
        ]
    }
]

// this menu only in debug mode
// ***************
// ***************
// ***************
// TO REMOVE WHEN FINISHING TESTS!!!!
// REMOVE win.webContents.openDevTools() FROM background.js AS WELL
// ***************
// ***************
// ***************
//if (process.env.DEBUG) {
    template.push(
        {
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
                }/*,
                {
                    role: 'reload'
                }*/
            ]
        }
    )
//}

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


const template2 = [
    // { role: 'appMenu' }
    ...(settings.isMac ? [{
        label: name,
        submenu: [
            { role: 'about' },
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
            { type: 'separator' },
            { 
                role: 'quit',
                label: 'Exit',
                accelerator: 'CommandOrControl+Q' 
            }
        ]
    }]),
    // the text fields of the start screen (PDB code, MDposit accession) only get Cmd+X/C/V/A and undo from a menu on macOS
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
                label: 'New Project from PDB Code…',
                accelerator: 'CommandOrControl+Shift+P',
                async click() {
                    if(downloadInProgress()) return
                    // the code is typed in the start screen (Home.vue), which then asks the main process to download it
                    if(!shared.projectStarted) (await shared.ensureMainWindow()).webContents.send('show-pdb-form')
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
                                console.log(`Error: ${status.msg}`)
                                dialog.showErrorBox('Error',`Error: ${status.msg}` )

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
                label: 'Import Template',
                accelerator: !settings.isMac ? 'CommandOrControl+Alt+I' : 'CommandOrControl+Shift+I',
                click: async ()  => {
                    if(downloadInProgress()) return
                    if(!shared.projectStarted) {
                        console.log("import template")
                        const win = await shared.ensureMainWindow()
                        const status = await openTemplate(win, settings.template_extensions, settings.structure_extensions, settings.trajectory_extensions)

                        if(status !== undefined) {

                            if(status.error) {
                                console.log(`Error: ${status.msg}`)
                                dialog.showErrorBox('Error',`Error: ${status.msg}` )

                            } else {

                                console.log(`open template from ${status.tmp_path}`)

                                if(!checkVersion(status.files.json.version)) {
                                    removeTmpFolder()
                                    return false;
                                }

                                // send structure file path and json object
                                win.webContents.send('file-open', status.files.structure, status.files.json, true)
                                // send file name for putting it into window's title
                                win.webContents.send('file-path', path.basename(status.path))

                                shared.projectStarted = true
                                //shared.projectCreated = true

                                //app.addRecentDocument(status.path)

                                resizeWindow(win, 1)

                            }
                        }
                    } else {
                        dialog.showMessageBox({
                            title: 'Warning',
                            buttons: ['Ok'],
                            type: 'warning',
                            message: 'Before import a template, please save and close the current project.',
                        });
                    }
                }
            },
        ]
    },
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
                    shell.openExternal(`${settings.repo}blob/master/LICENSE`)
                }
            }
        ]
    }
]

// this menu only in debug mode
// ***************
// ***************
// ***************
// TO REMOVE WHEN FINISHING TESTS!!!!
// REMOVE win.webContents.openDevTools() FROM background.js AS WELL
// ***************
// ***************
// ***************
//if (process.env.DEBUG) {
    template2.push(
        {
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
                }/*,
                {
                    role: 'reload'
                }*/
            ]
        }
    )
//}

/*const menu_init = Menu.buildFromTemplate(template2)
module.exports = menu_init*/

module.exports.menu_init = Menu.buildFromTemplate(template2)