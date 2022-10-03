const { app, BrowserWindow, ipcMain, Menu } = require('electron')
const dotenv = require('dotenv').config();
const mydb = require("./database")
const menu = require('./menu')
const { getVideoSources } = require('./render')
const { openFile, saveFile, saveImage, saveVideo } = require('./fs-module')
const { openControls, openTimeline } = require('./modals-module')
const shared = require('./shared-vars')
const settings = require('./settings')

process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = true;

let win

createWindow = () => {

    win = new BrowserWindow(
        {
            width: settings.main_window.width,
            height: settings.main_window.height,
            x: settings.main_window.x,
            y: settings.main_window.y,
            // hide for maximizing
            show: false,
            icon: "./assets/icon.png",
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        }
    )
    // maximize window
    //win.maximize();
    win.show(); 
    
    // load vue server in dev mode and dist/index.html in production
    const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
    win.loadURL(url)

    // if dev mode, open console automatically
    if(process.env.DEBUG) win.webContents.openDevTools()

    //mydb.create_db()

}

app.whenReady().then(createWindow)

app.on('ready', () => {
    mydb.create_db()

    ipcMain.on('item-send', (e, d) => {
        mydb.item_all()
    })

    ipcMain.on('close-modal', (e, d) => {
        shared.aboutwin.close()
    })

    // open new pdb
    ipcMain.on('file-open', (event, message) => {
        console.log("opening file")
        //const win = BrowserWindow.getFocusedWindow()
        //const primaryWin = BrowserWindow.getFocusedWindow().id
        openFile(win)
        openControls(win)
        openTimeline(win)
    })

    // save screenshot
    ipcMain.on('image-save', (event, path, buffer) => {
        //const win = BrowserWindow.getFocusedWindow()
        saveImage(win, path, buffer)
    })

    //console.log(getVideoSources())
    
    //win.webContents.send('source-id', getVideoSources())

    // hide main menu for recording video
    ipcMain.on('hide-menu', async(event) => {
        
        //const win = BrowserWindow.getFocusedWindow()
        win.setMenu(null)
    
    })

    // show main menu for recording video
    ipcMain.on('show-menu', async(event) => {
        
        //const win = BrowserWindow.getFocusedWindow()
        win.setMenu(menu)
    
    })

    // window source id
    ipcMain.on('request-source-id', async(event) => {
        console.log(id)
        const id = await getVideoSources()

        //console.log(id)

        //const win = BrowserWindow.getFocusedWindow()
        //console.log(win)

        win.webContents.send('source-id', id);

        //console.log(id)
    
    })

    // save video
    ipcMain.on('video-save', async(event, buffer) => {
        
        //const win = BrowserWindow.getFocusedWindow()
        saveVideo(win, buffer)
        
    })

    // start recording low-res video
    ipcMain.on('start-record-low', async(event) => {
        
        const id = await getVideoSources()

        //const win = BrowserWindow.getFocusedWindow()
        win.webContents.send('start-record-low', id);

        console.log(id)
    
    })

    // start recording low-res video
    ipcMain.on('stop-record-low', async(event) => {
        
        //const win = BrowserWindow.getFocusedWindow()
        win.webContents.send('stop-record-low');

        //console.log(id)
    
    })

})

Menu.setApplicationMenu(menu)

