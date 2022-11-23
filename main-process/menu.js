const { Menu, shell, BrowserWindow, dialog, app, screen } = require('electron')
const { openSingleFile, openTrajectoryFiles, openProject, saveFile } = require('./fs-module')
const { /*openControlsWindow, openTimelineWindow,*/ resizeWindow, openLowResVideo/*, openAbout*/ } = require('./modals-module')
const shared = require('./shared-vars')
const { name } = require('../package.json')
const isMac = process.platform === 'darwin'

//console.log(shared)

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

    // { role: 'fileMenu' }
    {
        label: 'Project',
        submenu: [
            {
                label: 'New Project',
                accelerator: 'CommandOrControl+Shift+N',
                click() {
                    console.log("create new project")
                    const win = BrowserWindow.getFocusedWindow()
                    const path = openSingleFile(win, ['pdb'])
                    if(path !== undefined) resizeWindow(win, 1)
                    //openControlsWindow(win)
                    //openTimelineWindow(win)
                }
            },
            {
                label: 'New Project with Trajectory',
                accelerator: 'CommandOrControl+Shift+T',
                click() {
                    console.log("create new project with trajectory")
                    const win = BrowserWindow.getFocusedWindow()
                    const path = openTrajectoryFiles(win, ['pdb', 'xtc', 'netcdf', 'dcd'])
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
                }
            },
            {
                type: 'separator'
            },
            {
                label: 'Open Project',
                accelerator: 'CommandOrControl+Shift+O',
                click() {
                    console.log("open existing project")
                    const win = BrowserWindow.getFocusedWindow()
                    const path = openProject(win, ['biomovies'])
                    if(path !== undefined) resizeWindow(win, 1)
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
                    console.log("Save current project")
                    /*const win = BrowserWindow.getFocusedWindow()
                    win.webContents.send('editor-channel', 'file-save')*/
                }
            },
            {
                label: 'Save Project As',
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
                label: 'Close Project',
                accelerator: 'CommandOrControl+W',
                click() {
                    if(shared.projectStarted) {
                        console.log("Close current project")
                        const win = BrowserWindow.getFocusedWindow()
                        win.webContents.send('file-close')
                        resizeWindow(win, 2)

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
                label: 'Create HD Video',
                accelerator: 'Shift+V',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        /*const win = BrowserWindow.getFocusedWindow()
                        openLowResVideo(win)*/
                        const primaryDisplay = screen.getPrimaryDisplay()
                        console.log(`HIGH RES VIDEO (${primaryDisplay.size.width}x${primaryDisplay.size.height})`)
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
                label: 'Create Fast Video',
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
                label: 'Create animated GIF',
                accelerator: 'Shift+G',
                click() {
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        /*const win = BrowserWindow.getFocusedWindow()
                        openLowResVideo(win)*/
                        console.log("GIF")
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
            {
                label: 'Move to Retina / Whatever',
                click() {
                    /* put this option and the separator below in a conditional with a variable (like isMac) depending on
                    the number of displays. On click, move ???? HOW????
                    https://dev.to/abulhasanlakhani/conditionally-appending-developer-tools-menuitem-to-an-existing-menu-in-electron-236k
                    */
                }
            },
            { type: 'separator' },
            { role: 'close' }
        ]
      },
    {
        role: 'help',
        // for disabling the search box
        //label: 'help',
        submenu: [
            {
                label: 'Documentation',
                accelerator: 'Shift+D',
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
if (process.env.DEBUG) {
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