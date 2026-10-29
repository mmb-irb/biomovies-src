const { app, BrowserWindow, screen, ipcMain, dialog, shell, Menu, MenuItem } = require('electron')
//const { saveProject, removeFolder } = require('./fs-module')
const settings = require('./settings')
const shared = require('./shared-vars')
const { checkReleases } = require('./updates');
const { relockMenu } = require('./menuLock');
const path = require('path')

// The window opens at full size: the start screen (Home.vue) already looks like the editor, with an empty stage and
// timeline behind the start dialog, and keeps that size when a project is closed (resizeWindow type 2).
module.exports.openMainWindow = () => {
    const primaryDisplay = screen.getPrimaryDisplay()
    const win = new BrowserWindow({
        x: settings.main_window.x,
        y: settings.main_window.y,
        width: primaryDisplay.size.width,
        height: primaryDisplay.size.height,
        minWidth: settings.main_window.width,
        minHeight: settings.main_window.height,
        //icon: __dirname + "assets/icon.png",
        webPreferences: {
          preload: path.join(__dirname, '../preload/preload.js'),
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: false,
          // keep timers and requestAnimationFrame at full speed when the window is in the background: the video
          // export (useExport.js) waits for each frame with timers, which Chromium slows to once per second in a
          // background window -- an export would almost stop while the user works in another app
          backgroundThrottling: false
        }
      })

    return win
}

module.exports.resizeWindow = (win, type) => {
  const { menu, menu_init } = require('./menu')
    // increase window size
    if(type === 1) {
        // this timeout avoids overlap between home and main screens
        setTimeout(() => {
            const primaryDisplay = screen.getPrimaryDisplay()
            win.setBounds({ x: settings.main_window.x, y: settings.main_window.y, width: primaryDisplay.size.width, height: primaryDisplay.size.height }, true)
        }, 100)

        Menu.setApplicationMenu(menu)
        // a project made by Claude Code while it works: the editor's menu locked too (menuLock.js)
        relockMenu()

    // back to the start screen: the window keeps its size (the start screen is full size too), only the menu changes
    } else {
        Menu.setApplicationMenu(menu_init)

        checkReleases(win);

    }
}

module.exports.onWindowClose = async (e, win) => {

    const { menu_init } = require('./menu')

    /*if(settings.tmpPath) {
      console.log(`removing tmp folder ${settings.tmpPath}`)
      removeFolder(settings.tmpPath)
      settings.tmpPath = null;
    }*/

    //if(settings.quitting) app.quit()

    //if(!disableWindowClose) {

    // only works once
    console.log("trying to close window?")

    settings.allowDialogConfirmation = true

    // avoid default behavior
    e.preventDefault();

    // avoid dialog in home
    if(shared.projectStarted) {

      // check to renderer if project is saved or not
      win.webContents.send('get-saved-status', 'win');

    } else {
      // if home, close without dialog
      //win.close()
      // **************
      //console.log("seriously???")

      Menu.setApplicationMenu(menu_init)

      win.destroy()
      win = null
      //app.quit()
      return false;
    }

    //}

}

module.exports.onNewWindow = (url) => {
  shell.openExternal(url);
}
