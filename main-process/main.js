const { app, BrowserWindow, ipcMain, Menu } = require('electron')
const dotenv = require('dotenv').config();
const mydb = require("./database")
const menu = require('./menu')
const { getVideoSources } = require('./render')
const { openFile, saveFile, saveImage, saveVideo } = require('./fs-module')
const { openMainWindow, /*openControlsWindow, openTimelineWindow*/ resizeWindow } = require('./modals-module')
const shared = require('./shared-vars')
//const settings = require('./settings')

process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = true;

let win

createMainWindow = () => {
    win = openMainWindow()
    //mydb.create_db()

    win.on('resize', function () {
        /*var size   = win.getSize();
        var width  = size[0];
        var height = size[1];
        console.log("width: " + width);
        console.log("height: " + height);*/
        win.webContents.send('main-win-resize', win.getSize());
    });
}

app.whenReady().then(createMainWindow)

app.on('ready', () => {
    mydb.create_db()

    // NOT USING IT!!!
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
        resizeWindow(win)
        //openControlsWindow(win)
        //openTimelineWindow(win)
    })

    // save screenshot
    ipcMain.on('image-save', (event, path, buffer) => {
        //const win = BrowserWindow.getFocusedWindow()
        saveImage(win, path, buffer)
    })

    // hide main menu for recording video
    // DEPRECATED!!!
    /*ipcMain.on('hide-menu', async(event) => {
        
        //const win = BrowserWindow.getFocusedWindow()
        win.setMenu(null)
    
    })

    // show main menu for recording video
    // DEPRECATED!!!
    ipcMain.on('show-menu', async(event) => {
        
        //const win = BrowserWindow.getFocusedWindow()
        win.setMenu(menu)
    
    })*/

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

