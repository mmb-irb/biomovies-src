const { BrowserWindow, screen } = require('electron')
const settings = require('./settings')
const shared = require('./shared-vars')
const { loadRoute } = require('./routing')

/*module.exports.openMainWindow = () => {
    //const primaryDisplay = screen.getPrimaryDisplay()
    //const mwin_height = primaryDisplay.size.height - settings.window_margin_v - settings.timeline_window.height
    //console.log(mwin_height)
    let win = new BrowserWindow(
        {
            width: settings.main_window.width,
            height: settings.main_window.height,
            // hide for maximizing
            show: false,
            icon: "assets/icon.png",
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

    return win
}*/

module.exports.openMainWindow = () => {
    const win = new BrowserWindow({
        width: settings.main_window.width,
        height: settings.main_window.height,
        minWidth: settings.main_window.width,
        minHeight: settings.main_window.height,
        //icon: __dirname + "assets/icon.png",
        webPreferences: {
          
          // Use pluginOptions.nodeIntegration, leave this alone
          // See nklayman.github.io/vue-cli-plugin-electron-builder/guide/security.html#node-integration for more info
          nodeIntegration: true,
          contextIsolation: false
          //enableRemoteModule: process.env.ELECTRON_NODE_INTEGRATION
        }
      })

    return win
}

module.exports.resizeWindow = (win, type) => {
    // incrase window size
    if(type === 1) {
        // this timeout avoids overlap between home and main screens
        setTimeout(() => {
            const primaryDisplay = screen.getPrimaryDisplay()
            win.setBounds({ x: settings.main_window.x, y: settings.main_window.y, width: primaryDisplay.size.width, height: primaryDisplay.size.height }, true)
        }, 100)
    // reduce window size
    } else {
        const primaryDisplay = screen.getPrimaryDisplay()
        const win_x = primaryDisplay.workAreaSize.width / 2 - settings.main_window.width / 2
        const win_y = primaryDisplay.workAreaSize.height / 2 - settings.main_window.height / 2
        // this timeout avoids overlap between home and main screens
        setTimeout(() => {
            win.setBounds({ x: Math.round(win_x), y: Math.round(win_y), width: settings.main_window.width, height: settings.main_window.height }, true)
        }, 100)
    }
}

/*module.exports.openControlsWindow = (parent) => {
    console.log("Open NGL controls")                       
    const primaryDisplay = screen.getPrimaryDisplay()
    const cwin_width = primaryDisplay.size.width - settings.main_window.width - settings.window_margin_h
    const cwin_x = settings.main_window.width + settings.window_margin_h
    let aboutwin = new BrowserWindow(
        { 
            width: cwin_width, 
            height: settings.controls_window.height,
            x: cwin_x,
            y: settings.controls_window.y,
            frame: true,
            resizable: false, 
            minimizable: false,
            closable: false,
            parent: parent, 
            alwaysOnTop: true,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        })
    const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
    aboutwin.loadURL(`${url}/controls`)
    parent.focus();   
}*/

/*module.exports.openTimelineWindow = (parent) => {
    console.log("Open timeline")                       
    const primaryDisplay = screen.getPrimaryDisplay()
    //console.log(primaryDisplay.size.height - settings.main_window.height)
    const twin_y = settings.main_window.height + settings.window_margin_v
    let aboutwin = new BrowserWindow(
        { 
            width: primaryDisplay.size.width, 
            height: settings.timeline_window.height,
            x: settings.timeline_window.x,
            y: twin_y,
            frame: true,
            resizable: false, 
            minimizable: false,
            closable: false,
            parent: parent, 
            alwaysOnTop: true,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        })
    const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
    aboutwin.loadURL(`${url}/timeline`)
    parent.focus();   
}*/

module.exports.openLowResVideo = async (parent) => {
    console.log("Open lowres video modal")
    const primaryDisplay = screen.getPrimaryDisplay()
    const lrwin_x = primaryDisplay.workAreaSize.width / 2 - settings.lowres_window.width / 2
    const lrwin_y = primaryDisplay.workAreaSize.height / 2 - settings.lowres_window.height / 2
    let lowreswin = new BrowserWindow(
        { 
            width: settings.lowres_window.width, 
            height: settings.lowres_window.height,
            x: lrwin_x,
            y: lrwin_y,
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
                nodeIntegration: true,
                contextIsolation: false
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
    parent.webContents.send('full-screen', true);

    // this hangs the app in windows
    // TODO: test in a real windows (maybe it's a matter of memory in the UTM windows)
    // parent.setMenu(null)

    // when lowres window closed, main window to normal state
    lowreswin.on('closed', function () {
        console.log("Close lowres video modal")
        parent.setFullScreen(false)
        parent.webContents.send('full-screen', false);
    });

    return lowreswin
}

/*module.exports.openAbout = (parent) => {
    let aboutwin = new BrowserWindow({ 
        width: settings.about_window.width, 
        height: settings.about_window.height, 
        frame:true,
        resizable: true, 
        parent: parent, 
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
}*/