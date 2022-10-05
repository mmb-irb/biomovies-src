const { Menu, shell, BrowserWindow, dialog } = require('electron')
const { openFile, saveFile } = require('./fs-module')
const { /*openControlsWindow, openTimelineWindow,*/ resizeWindow, openLowResVideo, openAbout } = require('./modals-module')
const shared = require('./shared-vars')
const { name } = require('../package.json')

const template = [
    {
        label: 'File',
        submenu: [
            {
                label: 'New project',
                accelerator: 'CommandOrControl+Shift+N',
                click() {
                    console.log("create new project")
                    const win = BrowserWindow.getFocusedWindow()
                    openFile(win)
                    resizeWindow(win)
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
                accelerator: 'CommandOrControl+Shift+S',
                click() {
                    console.log("Save current project")
                    /*const win = BrowserWindow.getFocusedWindow()
                    win.webContents.send('editor-channel', 'file-save')*/
                }
            },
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
                type: 'separator'
            },
            {
                role: 'quit',
                accelerator: 'CommandOrControl+Q'
            }           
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
            {
                label: `About ${name}`,
                click() {
                    const win = BrowserWindow.getFocusedWindow()
                    openAbout(win)                    
                }
            }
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