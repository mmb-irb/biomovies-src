const { Menu, shell, BrowserWindow, dialog } = require('electron')
const { openFile, saveFile } = require('./fs-module')
const { /*openControlsWindow, openTimelineWindow,*/ resizeWindow, openLowResVideo, openAbout } = require('./modals-module')
const shared = require('./shared-vars')
const { name } = require('../package.json')
const isMac = process.platform === 'darwin'

// if (process.platform != 'darwin') { // MAKE A PUSH TO TEMPLATE AND CREATE A VERSION OF appMenu FOR WIN AND LINUX

const template = [
    // { role: 'appMenu' }
    ...(isMac ? [{
        label: name,
        submenu: [
        { role: 'about' },
        /*
            {
                label: `About ${name}`,
                click() {
                    const win = BrowserWindow.getFocusedWindow()
                    openAbout(win)                    
                }
            },*/
        /*{ type: 'separator' },
        { role: 'services' },*/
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
        { role: 'about' },
        { role: 'quit' }
        ]
    }]),

    // { role: 'fileMenu' }
    {
        label: 'Project',
        submenu: [
            {
                label: 'New project',
                accelerator: 'CommandOrControl+Shift+N',
                click() {
                    console.log("create new project")
                    const win = BrowserWindow.getFocusedWindow()
                    const path = openFile(win)
                    if(path !== undefined) resizeWindow(win)
                    //openControlsWindow(win)
                    //openTimelineWindow(win)
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Open project',
                accelerator: 'CommandOrControl+Shift+O',
                click() {
                    console.log("open existing project")
                    /*const win = BrowserWindow.getFocusedWindow()
                    openFile(win)*/
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Save project',
                accelerator: 'CommandOrControl+S',
                click() {
                    console.log("Save current project")
                    /*const win = BrowserWindow.getFocusedWindow()
                    win.webContents.send('editor-channel', 'file-save')*/
                }
            },
            {
                label: 'Save project As',
                accelerator: 'CommandOrControl+Shift+S',
                click() {
                    console.log("Save current project as")
                    /*const win = BrowserWindow.getFocusedWindow()
                    win.webContents.send('editor-channel', 'file-save')*/
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Close project',
                accelerator: 'CommandOrControl+W',
                click() {
                    if(shared.projectStarted) {
                        console.log("Close current project")
                        /*const win = BrowserWindow.getFocusedWindow()
                        win.webContents.send('editor-channel', 'file-save')*/
                    }
                }
            }   
        ]
    },
    {
        label: 'Video',
        submenu: [
            {
                label: 'Create LowRes Video',
                accelerator: 'CommandOrControl+Shift+V',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        const win = BrowserWindow.getFocusedWindow()
                        openLowResVideo(win)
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
                label: 'Create HighRes Video',
                accelerator: 'Shift+V',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        /*const win = BrowserWindow.getFocusedWindow()
                        openLowResVideo(win)*/
                        console.log("HIGH RES VIDEO")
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
        ]
    },
    {
        role: 'help',
        submenu: [
            {
                label: 'Documentation',
                click() {
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
                }
            },
            
        ]
    }
]

// this menu only in debug mode
if (process.env.DEBUG) {
    template.push(
        {
            label: 'Debugging',
            submenu: [
                {
                    role: 'toggledevtools'
                },
                {
                    role: 'reload'
                }
            ]
        }
    )
}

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