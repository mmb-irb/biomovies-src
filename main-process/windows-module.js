const { app, BrowserWindow, screen, ipcMain, dialog, shell, Menu, MenuItem } = require('electron')
const { saveProject, removeFolder } = require('./fs-module')
const settings = require('./settings')
const shared = require('./shared-vars')
const { loadRoute } = require('./routing')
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
  });

  return hdwin
}

module.exports.onWindowClose = async (e, win) => {

    if(settings.tmpPath) {
      console.log(`removing tmp folder ${settings.tmpPath}`)
      removeFolder(settings.tmpPath)
      settings.tmpPath = null;
    }

    if(settings.quitting) app.quit()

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

      // check from renderer if project has been saved
      ipcMain.on('is-saved-win', async(event, obj) => {

        const saved = obj.saved

        event.preventDefault()

        console.log(`receiving saved status: ${saved}`)

        if(!saved) {

          // necessary in order to avoid the multiple dialogs problem
          if(settings.allowDialogConfirmation) {

            settings.allowDialogConfirmation = false;

            console.log('project not saved!');
            // not saved, show dialog
            const { response } = await dialog.showMessageBox({
              'type': 'warning',
              'title': 'Confirmation',
              'message': 'Please, before closing the application, save the current project or your changes will be lost.',
              'buttons': [
                  'Save',
                  'Don\'t Save',
                  'Cancel'
              ]
            })

            if(response === 0) {
              console.log("Save project");
              saveProject(win, settings.project_extensions)

              try{ 
                win.close()
              } catch(error) {
                let wndw = BrowserWindow.getFocusedWindow()
                wndw.close()
              }

              shared.projectStarted = false;
              shared.projectCreated = false;
              shared.currPath = null

              //win = null
              //return false;
              
              //app.quit()
            }

            if(response === 1) {
              console.log("Close without saving");
              shared.projectStarted = false;
              shared.projectCreated = false;
              shared.currPath = null
              
              try{ 
                win.close()
              } catch(error) {
                let wndw = BrowserWindow.getFocusedWindow()
                try {
                  wndw.close()
                } catch {}
              }

              //win = null
              //
              //return false;
              
              //app.quit()
            }

            if(response === 2) {
              console.log("Do nothing, keep window working");
              return false;
            }

          }

        } else {

          shared.projectStarted = false;
          shared.projectCreated = false;
          shared.currPath = null
          // if project saved, close window
          // conditional to control if win exists!!!
          try{ 
            win.close()
          } catch(error) {
            let wndw = BrowserWindow.getFocusedWindow()
            try {
              wndw.close()
            } catch {}
          }

          //win = null
          //return false;
          
          //app.quit()

        }

      });

    } else {
      // if home, close without dialog
      //win.close()
      // **************
      //console.log("seriously???")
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
