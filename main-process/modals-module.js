const { BrowserWindow, screen } = require('electron')
const settings = require('./settings')

module.exports.openControls = (parent) => {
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
            closable: false,
            parent: parent, 
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        })
    const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
    aboutwin.loadURL(`${url}/controls`)
    parent.focus();   
}

module.exports.openTimeline = (parent) => {
    console.log("Open timeline")                       
    const primaryDisplay = screen.getPrimaryDisplay()
    const twin_y = settings.main_window.height + settings.window_margin_v
    let aboutwin = new BrowserWindow(
        { 
            width: primaryDisplay.size.width, 
            height: settings.timeline_window.height,
            x: settings.timeline_window.x,
            y: twin_y,
            frame: true,
            resizable: false, 
            closable: false,
            parent: parent, 
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        })
    const url = process.env.DEBUG ? process.env.DEV_URL : `file://${__dirname}/dist-vue/index.html`   
    aboutwin.loadURL(`${url}/timeline`)
    parent.focus();   
}
