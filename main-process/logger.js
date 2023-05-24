const { BrowserWindow } = require('electron')

module.exports.logToRenderer = (log) => {
    const win = BrowserWindow.getFocusedWindow()
    win.webContents.send('background-log', log)
}

// TODO: WRITE LOG FILE TO DISK??