const { app, BrowserWindow, screen, ipcMain, dialog, shell, Menu, MenuItem } = require('electron')
//const { saveProject, removeFolder } = require('./fs-module')
const settings = require('./settings')
const shared = require('./shared-vars')
const { loadRoute } = require('./routing')
const { checkReleases } = require('./updates');
const path = require('path')

const isDevelopment = process.env.NODE_ENV !== 'production'

module.exports.openMainWindow = () => {
    const win = new BrowserWindow({
        width: settings.main_window.width,
        height: settings.main_window.height,
        minWidth: settings.main_window.width,
        minHeight: settings.main_window.height,
        //icon: __dirname + "assets/icon.png",
        webPreferences: {
          // put preload.js into public folder seems to be the only solution for loading it in production...
          preload: isDevelopment ? path.join(process.cwd(), 'public/preload.js') : path.join(__dirname, './preload.js'),
          nodeIntegration: false,
          enableRemoteModule: false,
          contextIsolation: true,
          webSecurity: false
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

    // reduce window size
    } else {
        const primaryDisplay = screen.getPrimaryDisplay()
        const win_x = primaryDisplay.workAreaSize.width / 2 - settings.main_window.width / 2
        const win_y = primaryDisplay.workAreaSize.height / 2 - settings.main_window.height / 2
        // this timeout avoids overlap between home and main screens
        setTimeout(() => {
            win.setBounds({ x: Math.round(win_x), y: Math.round(win_y), width: settings.main_window.width, height: settings.main_window.height }, true)
        }, 100)

        Menu.setApplicationMenu(menu_init)

        checkReleases(win);

    }
}

module.exports.openLowResVideo = async (parent) => {
    console.log("Open lowres video modal")
    const primaryDisplay = screen.getPrimaryDisplay()
    const win_x = primaryDisplay.workAreaSize.width / 2 - settings.lowres_window.width / 2
    const win_y = primaryDisplay.workAreaSize.height / 2 - settings.lowres_window.height / 2
    let lowreswin = new BrowserWindow(
        { 
            width: settings.lowres_window.width, 
            height: settings.lowres_window.height,
            x: win_x,
            y: win_y,
            frame:true,
            // only resizable in development mode
            resizable: process.env.DEBUG, 
            minimizable: false,
            parent: parent, 
            fullscreen: false,
            ////////////////////
            modal: false,
            ////////////////////
            webPreferences: {
                // put preload.js into public folder seems to be the only solution for loading it in production...
                preload: isDevelopment ? path.join(process.cwd(), 'public/preload.js') : path.join(__dirname, './preload.js'),
                nodeIntegration: false,
                enableRemoteModule: false,
                contextIsolation: true,
                webSecurity: false
            }
        })

    loadRoute(lowreswin, '#video/low')

    //lowreswin.loadFile("about.html")
    // **************************
    // **************************
    // **************************
    // CHECK BACKGROUND!!!!
    // WILL NOT WORK IN PROD, SEE:
    // https://stackoverflow.com/questions/53990214/how-to-fix-blank-page-if-i-am-using-vue-router-with-electron-js
    //const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
    //lowreswin.loadURL(`${url}/video/low`)
    // **************************
    // **************************
    // **************************
    // ************************

    /*if (process.env.WEBPACK_DEV_SERVER_URL) {
    // Load the url of the dev server if in development mode
    await win.loadURL(process.env.WEBPACK_DEV_SERVER_URL)
    if (!process.env.IS_TEST) win.webContents.openDevTools()
  } else {
    createProtocol('app')
    // Load the index.html when not in development
    win.loadURL('app://./index.html#video/low')
  }*/

  lowreswin.setMenu(null)
  lowreswin.setFullScreen(false)
  // ************************

  // when lowres window open, main window to fullscreen
  parent.setFullScreen(true)  
  // viewport to 100% (TODO) in order to record only it
  parent.webContents.send('full-screen', true, 'low');

  // this hangs the app in windows
  // TODO: test in a real windows (maybe it's a matter of memory in the UTM windows)
  // parent.setMenu(null)

  // when lowres window closed, main window to normal state
  lowreswin.on('closed', function () {
      console.log("Close lowres video modal")
      shared.videowin = null
      shared.typeVideoWin = null
      parent.setFullScreen(false)
      parent.webContents.send('full-screen', false, 'low');
      Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = false;
  });

  return lowreswin
}

module.exports.openGIFVideo = async (parent) => {
  console.log("Open GIF modal")
  const primaryDisplay = screen.getPrimaryDisplay()
  const win_x = primaryDisplay.workAreaSize.width / 2 - settings.gif_window.width / 2
  const win_y = primaryDisplay.workAreaSize.height / 2 - settings.gif_window.height / 2
  let gifwin = new BrowserWindow(
      { 
          width: settings.gif_window.width, 
          height: settings.gif_window.height,
          x: win_x,
          y: win_y,
          frame:true,
          // only resizable in development mode
          resizable: process.env.DEBUG, 
          minimizable: false,
          parent: parent, 
          fullscreen: false,
          modal: false,
          webPreferences: {
              // put preload.js into public folder seems to be the only solution for loading it in production...
              preload: isDevelopment ? path.join(process.cwd(), 'public/preload.js') : path.join(__dirname, './preload.js'),
              nodeIntegration: false,
              enableRemoteModule: false,
              contextIsolation: true,
              webSecurity: false
          }
      })

  loadRoute(gifwin, '#video/gif')

  gifwin.setMenu(null)
  gifwin.setFullScreen(false)

  // when GIF window open, main window to fullscreen
  parent.setFullScreen(true)  
  // viewport to 100% (TODO) in order to record only it
  parent.webContents.send('full-screen', true, 'gif');

  // when GIF window closed, main window to normal state
  gifwin.on('closed', function () {
      console.log("Close GIF modal")
      shared.videowin = null
      shared.typeVideoWin = null
      parent.setFullScreen(false)
      parent.webContents.send('full-screen', false, 'gif');
      Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = false;
  });

  return gifwin
}

module.exports.openHDVideo = async (parent) => {
  console.log("Open HD modal")
  const primaryDisplay = screen.getPrimaryDisplay()
  const win_x = primaryDisplay.workAreaSize.width / 2 - settings.hd_window.width / 2
  const win_y = primaryDisplay.workAreaSize.height / 2 - settings.hd_window.height / 2
  let hdwin = new BrowserWindow(
      { 
          width: settings.hd_window.width, 
          height: settings.hd_window.height,
          x: win_x,
          y: win_y,
          frame:true,
          // only resizable in development mode
          resizable: process.env.DEBUG, 
          minimizable: false,
          parent: parent, 
          fullscreen: false,
          modal: false,
          webPreferences: {
              // put preload.js into public folder seems to be the only solution for loading it in production...
              preload: isDevelopment ? path.join(process.cwd(), 'public/preload.js') : path.join(__dirname, './preload.js'),
              nodeIntegration: false,
              enableRemoteModule: false,
              contextIsolation: true,
              webSecurity: false
          }
      })

  loadRoute(hdwin, '#video/hd')

  hdwin.setMenu(null)
  hdwin.setFullScreen(false)

  // when HD window open, main window to fullscreen
  parent.setFullScreen(true)  
  // viewport to 100% (TODO) in order to record only it
  parent.webContents.send('full-screen', true, 'hd');

  // when HD window closed, main window to normal state
  hdwin.on('closed', function () {
      console.log("Close HD modal")
      shared.videowin = null
      shared.typeVideoWin = null
      parent.setFullScreen(false)
      parent.webContents.send('full-screen', false, 'hd');

      // reset HD vars
      shared.hd.w = null
      shared.hd.h = null
      shared.hd.frames = null
      shared.hd.current = null
      shared.hd.path = null

      Menu.getApplicationMenu().getMenuItemById('close-movie-win').enabled = false;
  });

  return hdwin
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

module.exports.onNewWindow = (e, url) => {
  e.preventDefault();
  shell.openExternal(url);
}
