const { BrowserWindow } = require('electron')

// THIS FUNCTION DOES NOT WORK IN UBUNTU!
module.exports.logToRenderer = (log) => {
    const win = BrowserWindow.getFocusedWindow()
    win.webContents.send('background-log', log)
}

// TODO: WRITE LOG FILE TO DISK??