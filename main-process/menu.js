const { ipcMain, Menu, shell, BrowserWindow, dialog, app } = require('electron');
const { openSingleFile, openTrajectoryFiles, openProject, saveProject, saveProjectAs } = require('./fs-module');
const { openMainWindow, resizeWindow, openLowResVideo, openGIFVideo, openHDVideo, onWindowClose, onNewWindow } = require('./windows-module');
const { checkVersion } = require('./common');
const shared = require('./shared-vars');
const settings = require('../main-process/settings');
const { loadRoute } = require('../main-process/routing')
const { name } = require('../package.json');
const isMac = process.platform === 'darwin';

const path = require('path');

//console.log(shared)

let allowCloseDialogConfirmation = false;

const createWindow = async () => {
    // Create the browser window.
    win = openMainWindow()

    // load routing
    await loadRoute(win, '')

    return win;

}

const template = [
    // { role: 'appMenu' }
    ...(isMac ? [{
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
            { role: 'quit' }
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
                    const win = BrowserWindow.getFocusedWindow()
                    win.webContents.send('undo')
                }
            },
            {
                label: 'Redo',
                accelerator: 'CommandOrControl+Shift+Z',
                click() {
                    const win = BrowserWindow.getFocusedWindow()
                    win.webContents.send('redo')
                }
            },
            { type: 'separator' },
            { label: "Cut", accelerator: "CmdOrCtrl+X", selector: "cut:" },
            { label: "Copy", accelerator: "CmdOrCtrl+C", selector: "copy:" },
            { label: "Paste", accelerator: "CmdOrCtrl+V", selector: "paste:" },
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
                        const win = BrowserWindow.getFocusedWindow()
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
                        const win = BrowserWindow.getFocusedWindow()
                        saveProjectAs(win, settings.project_extensions)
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

                        const wdw = BrowserWindow.getFocusedWindow()
                        // check to renderer if project is saved or not
                        wdw.webContents.send('get-saved-status', 'project');

                        console.log("calling ctrl + W")

                    }

                    /*if(shared.projectStarted) {

                        allowCloseDialogConfirmation = true;
                        
                        console.log("Close current project")
                        let win = BrowserWindow.getFocusedWindow()

                        // check to renderer if project is saved or not
                        win.webContents.send('get-saved-status', 'project');

                        // check from renderer if project has been saved
                        ipcMain.on('is-saved-project', async(event, obj) => {

                            const saved = obj.saved

                            if(!saved) {

                                if(allowCloseDialogConfirmation) {

                                    allowCloseDialogConfirmation = false;

                                    console.log('project not saved (closing)!');
                                    // not saved, show dialog
                                    const { response } = await dialog.showMessageBox( {
                                        'type': 'warning',
                                        'title': 'Confirmation',
                                        'message': 'Please, before closing the current project, save it or your changes will be lost.',
                                        'buttons': [
                                            'Save',
                                            'Don\'t Save',
                                            'Cancel'
                                        ]
                                    })

                                    if(response === 0) {
                                        console.log("Save project (before closing)");
                                        saveProject(win, settings.project_extensions)

                                        shared.projectStarted = false;
                                        shared.currPath = null

                                        //win.webContents.send('file-close')
                                        //resizeWindow(win, 2)

                                        try {
                                            win.close()
                                        } catch(error) {
                                            //console.log(error)
                                        }
                                        
                                        // add here win on close actions
                                        win = await createWindow()
                                        settings.newWin = win

                                        // opens all the frontend links with target="_blank" in a browser
                                        win.webContents.on('new-window', (e, url) => {
                                            onNewWindow(e, url)
                                        });
                                    
                                        // window on close actions
                                        win.on('close', async (e) => { 
                                            await onWindowClose(e, win)
                                        })

                                        var mi = Menu.buildFromTemplate(template2)
                                        Menu.setApplicationMenu(mi)
                                    }

                                    if(response === 1) {
                                        console.log("Close without saving (closing)");
                                        shared.projectStarted = false;
                                        shared.currPath = null
                                        
                                        //win.webContents.send('file-close')
                                        //resizeWindow(win, 2)

                                        try {
                                            win.close()
                                        } catch(error) {
                                            //console.log(error)
                                        }
            
                                        // add here win on close actions
                                        win = await createWindow()
                                        settings.newWin = win

                                        // opens all the frontend links with target="_blank" in a browser
                                        win.webContents.on('new-window', (e, url) => {
                                            onNewWindow(e, url)
                                        });
                                    
                                        // window on close actions
                                        win.on('close', async (e) => { 
                                            await onWindowClose(e, win)
                                        })

                                        //app.quit()
                                        var mi = Menu.buildFromTemplate(template2)
                                        Menu.setApplicationMenu(mi)
                                    }

                                    if(response === 2) {
                                        console.log("Do nothing, keep window working (closing)");
                                        //return false;
                                    }
                                }

                            } else {
                                shared.projectStarted = false;
                                shared.currPath = null
                                // if project saved, close window
                                //win.close()
                                
                                //win.webContents.send('file-close')
                                //resizeWindow(win, 2)

                                try {
                                    win.close()
                                } catch(error) {
                                    //console.log(error)
                                }
    
                                // add here win on close actions
                                win = await createWindow()
                                settings.newWin = win

                                // opens all the frontend links with target="_blank" in a browser
                                win.webContents.on('new-window', (e, url) => {
                                    onNewWindow(e, url)
                                });
                            
                                // window on close actions
                                win.on('close', async (e) => { 
                                    await onWindowClose(e, win)
                                })

                                var mi = Menu.buildFromTemplate(template2)
                                Menu.setApplicationMenu(mi)

                            }

                        });

                    }*/
                }
            }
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
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'new-clip')
                        }
                    },
                    {
                        label: 'Create New Cloned Clip',
                        accelerator: 'Alt+CommandOrControl+C',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'new-cloned-clip')
                        }
                    },
                    {
                        label: 'Create New Transition',
                        accelerator: 'Shift+CommandOrControl+T',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'new-transition')
                        }
                    },
                    {
                        label: 'Create New Fade In Transition',
                        accelerator: 'Shift+CommandOrControl+I',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'new-fade-in')
                        }
                    },
                    {
                        label: 'Create New Fade Out Transition',
                        accelerator: 'Shift+CommandOrControl+O',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'new-fade-out')
                        }
                    },
                    {
                        label: 'Create New Description',
                        accelerator: 'Shift+CommandOrControl+D',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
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
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'reset')
                        }
                    },
                    {
                        label: 'Pan Mode',
                        accelerator: 'Alt+CommandOrControl+A',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'pan')
                        }
                    },
                    {
                        label: 'Zoom Mode',
                        accelerator: 'Alt+CommandOrControl+Z',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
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
                        accelerator: 'Alt+CommandOrControl+Shift+Left',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'align-kfs-left')
                        }
                    },
                    {
                        label: 'Align to Last',
                        accelerator: 'Alt+CommandOrControl+Shift+Right',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'align-kfs-right')
                        }
                    },
                    {
                        label: 'Move to Left',
                        accelerator: 'CommandOrControl+Shift+Left',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'move-left')
                        }
                    },
                    {
                        label: 'Move to Right',
                        accelerator: 'CommandOrControl+Shift+Right',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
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
                        accelerator: 'Alt+CommandOrControl+Up',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'first')
                        }
                    },
                    {
                        label: 'Go to Previous Frame',
                        accelerator: 'Alt+CommandOrControl+Left',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'previous')
                        }
                    },
                    {
                        label: 'Play / Pause',
                        accelerator: 'Alt+CommandOrControl+P',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'play')
                        }
                    },
                    {
                        label: 'Go to Next Frame',
                        accelerator: 'Alt+CommandOrControl+Right',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'next')
                        }
                    },
                    {
                        label: 'Go to Last Frame',
                        accelerator: 'Alt+CommandOrControl+Down',
                        click: ()  => {
                            const win = BrowserWindow.getFocusedWindow()
                            win.webContents.send('shortcut', 'last')
                        }
                    }
                ]
            }
        ]
    },
    {
        id: 'videoMenu',
        label: 'Video',
        submenu: [
            {
                label: 'Create Movie',
                accelerator: 'CommandOrControl+M',
                click: async ()  => {
                    // ONLY IF PROJECT STARTED
                    if(shared.projectStarted) {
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
                        const win = BrowserWindow.getFocusedWindow()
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
                label: 'Create HD Movie',
                accelerator: 'CommandOrControl+Shift+M',
                click: async () => {
                    // ONLY IF PROJECT STARTED
                    if(shared.projectStarted) {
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
                        const win = BrowserWindow.getFocusedWindow()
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
                label: 'Create Animated GIF',
                accelerator: 'CommandOrControl+G',
                click: async () => {
                    // ONLY IF PROJECT STARTED
                    if(shared.projectStarted) {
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
                        const win = BrowserWindow.getFocusedWindow()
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
                label: 'Release Notes',
                click() {
                    // link to read the docs release notes
                    shell.openExternal(settings.readthedocs)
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
            {
                label: 'Source Code',
                click() {
                    shell.openExternal(settings.repo)
                }
            },
            {
                label: 'Report Issue',
                click() {
                    shell.openExternal(`${settings.repo}issues/new`)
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


const template2 = [
    // { role: 'appMenu' }
    ...(isMac ? [{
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
            { role: 'quit' }
        ]
    }]),
    {
        id: 'projectMenu',
        label: 'Project',
        submenu: [
            {
                label: 'New Project',
                accelerator: 'CommandOrControl+Shift+N',
                click() {
                    if(!shared.projectStarted) {
                        console.log("create new project")
                        const win = BrowserWindow.getFocusedWindow()
                        const path = openSingleFile(win, settings.structure_extensions)
                        //Menu.getApplicationMenu().getMenuItemById('close-project').enabled = true;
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
                label: 'New Project with Trajectory',
                accelerator: 'CommandOrControl+Shift+T',
                click() {
                    if(!shared.projectStarted) {
                        console.log("create new project with trajectory")
                        const win = BrowserWindow.getFocusedWindow()
                        const path = openTrajectoryFiles(win, settings.trajectory_extensions)
                        //Menu.getApplicationMenu().getMenuItemById('close-project').enabled = true;
                        /* if not pdb + ONE trajectory, show warning!!!!
                        dialog.showMessageBox({
                                title: 'Warning',
                                buttons: ['Ok'],
                                type: 'warning',
                                message: 'For creating a video you must open an existing project or create a new one.',
                            });*/
                        /*if(path !== undefined) {
                            resizeWindow(win)
                        }*/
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
                click() {
                    if(!shared.projectStarted) {
                        const win = BrowserWindow.getFocusedWindow()
                        const status = openProject(win, settings.project_extensions)

                        if(status !== undefined) {

                            if(status.error) {
                                console.log(`Error: ${status.msg}`)
                                dialog.showErrorBox('Error',`Error: ${status.msg}` )

                            } else {

                                console.log(`open project from ${status.tmp_path}`)

                                if(!checkVersion(status.files.json.version)) return false;
                            
                                // send structure file path and json object
                                win.webContents.send('file-open', status.files.structure, status.files.json)
                                // send file name for putting it into window's title
                                win.webContents.send('file-path', path.basename(status.path))

                                shared.projectStarted = true
                                shared.projectCreated = true

                                app.addRecentDocument(status.path)

                                //Menu.getApplicationMenu().getMenuItemById('close-project').enabled = true;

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
            {
                label: 'Open Recent',
                accelerator: 'CommandOrControl+Shift+R',
                role: 'recentdocuments',
                submenu: [
                  {
                    label: 'Clear Recent',
                    role: 'clearrecentdocuments'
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
                label: 'Release Notes',
                click() {
                    // link to read the docs release notes
                    shell.openExternal(settings.readthedocs)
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
            {
                label: 'Source Code',
                click() {
                    shell.openExternal(settings.repo)
                }
            },
            {
                label: 'Report Issue',
                click() {
                    shell.openExternal(`${settings.repo}issues/new`)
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
// ***************
// ***************
// ***************
if (process.env.DEBUG) {
    template2.push(
        {
            label: 'Debugging',
            submenu: [
                {
                    role: 'toggledevtools'
                }/*,
                {
                    role: 'reload'
                }*/
            ]
        }
    )
}

/*const menu_init = Menu.buildFromTemplate(template2)
module.exports = menu_init*/

module.exports.menu_init = Menu.buildFromTemplate(template2)