const { Menu, shell, BrowserWindow, app, remote, dialog, screen } = require('electron')
const { openFile, saveFile } = require('./fs-module')
const { openControls, openTimeline } = require('./modals-module')
const shared = require('./shared-vars')
const settings = require('./settings')

const template = [
    {
        label: 'File',
        submenu: [
            {
                label: 'New project',
                accelerator: 'CommandOrControl+Shift+N',
                click() {
                    console.log("create new project")
                    //const primaryWin = BrowserWindow.getFocusedWindow().id
                    const win = BrowserWindow.getFocusedWindow()
                    openFile(win)
                    openControls(win)
                    openTimeline(win)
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
                    const primaryWin = BrowserWindow.getFocusedWindow().id
                    if(shared.projectStarted) {
                        // ONLY IF PROJECT STARTED
                        console.log("Open video modal")                       
                        // NOT WORKING
                        //const primaryDisplay = screen.getPrimaryDisplay()
                        //const { width, height } = primaryDisplay.bounds
                        //console.log(primaryDisplay.size.width, primaryDisplay.size)
                        let aboutwin = new BrowserWindow(
                            { 
                                width: 300, 
                                height: 150,
                                x: 900,
                                y: 0,
                                frame:true,
                                resizable: true, 
                                parent: BrowserWindow.fromId(primaryWin), 
                                ////////////////////
                                modal: false,
                                ////////////////////
                                webPreferences: {
                                    nodeIntegration: true,
                                    contextIsolation: false
                                }
                            })

                        //console.log(primaryWin)
                        //console.log(aboutwin.id)

                        //aboutwin.loadFile("about.html")
                        // WILL NOT WORK IN PROD, SEE:
                        // https://stackoverflow.com/questions/53990214/how-to-fix-blank-page-if-i-am-using-vue-router-with-electron-js
                        const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
                        aboutwin.loadURL(`${url}/video/low`)
                        // ************************
                        aboutwin.setMenu(null)
                        // ************************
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
                    //console.log("help")
                    shell.openExternal('https://www.electronjs.org/docs/latest/api/menu#class-menu')
                }
            },
            {
                label: 'About biomovies',
                click() {
                    const primaryWin = BrowserWindow.getFocusedWindow().id
                    let aboutwin = new BrowserWindow({ 
                        width: 300, 
                        height: 200, 
                        frame:true,
                        resizable: true, 
                        parent: BrowserWindow.fromId(primaryWin), 
                        modal: true,
                        webPreferences: {
                            nodeIntegration: true,
                            contextIsolation: false
                        }
                    })
                    //aboutwin.loadFile("about.html")
                    // WILL NOT WORK IN PROD, SEE:
                    // https://stackoverflow.com/questions/53990214/how-to-fix-blank-page-if-i-am-using-vue-router-with-electron-js
                    const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
                    aboutwin.loadURL(`${url}/about`)
                    //aboutwin.setMenu(null)
                    shared.aboutwin = aboutwin
                    //console.log(aboutwin)

                    /*setTimeout(() => {
                        aboutwin.hide()
                    }, 1000);*/

                    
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