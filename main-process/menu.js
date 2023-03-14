const { ipcMain, Menu, shell, BrowserWindow, dialog, app } = require('electron');
const { openSingleFile, openTrajectoryFiles, openProject, saveProject, saveProjectAs } = require('./fs-module');
const { openMainWindow, resizeWindow, openLowResVideo, openGIFVideo, openHDVideo, onWindowClose, onNewWindow } = require('./windows-module');
const shared = require('./shared-vars');
const settings = require('./settings');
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
                    console.log('Undo!!')
                }
            },
            {
                label: 'Redo',
                accelerator: 'CommandOrControl+Shift+Z',
                click() {
                    console.log('Redo!!')
                }
            },
            { type: 'separator' },
            { label: "Cut", accelerator: "CmdOrCtrl+X", selector: "cut:" },
            { label: "Copy", accelerator: "CmdOrCtrl+C", selector: "copy:" },
            { label: "Paste", accelerator: "CmdOrCtrl+V", selector: "paste:" },
        ]

    },

    // { role: 'fileMenu' }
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
            },
            {
                type: 'separator'
            },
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
                            }

                        });

                    }
                }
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
        id: 'windowMenu',
        label: 'Window',
        submenu: [
            { role: 'minimize' },
            { role: 'zoom' },
            { type: 'separator' },
            { role: 'close' }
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
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
                }
            },
            {
                label: 'Release Notes',
                click() {
                    // link to read the docs release notes
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Tutorials',
                click() {
                    // link to read the docs tutorials????
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Source Code',
                click() {
                    // As open source, should it have a link to the repo?
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
                }
            },
            {
                label: 'License',
                click() {
                    // link to license (read the docs?? github???)
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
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

const menu = Menu.buildFromTemplate(template)

module.exports = menu