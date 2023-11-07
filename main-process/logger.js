//const { BrowserWindow } = require('electron')
const shared = require('./shared-vars')

// THIS FUNCTION DOES NOT WORK IN UBUNTU!
module.exports.logToRenderer = (log) => {
    //const win = BrowserWindow.getFocusedWindow()
    const win = shared.mainWindow;
    win.webContents.send('background-log', log)
}

// TODO: WRITE LOG FILE TO DISK??