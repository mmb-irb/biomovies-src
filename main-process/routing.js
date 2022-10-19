const { createProtocol } = require('vue-cli-plugin-electron-builder/lib')

module.exports.loadRoute = async (win, route) => {
    if (process.env.WEBPACK_DEV_SERVER_URL) {
        // Load the url of the dev server if in development mode
        await win.loadURL(`${process.env.WEBPACK_DEV_SERVER_URL}${route}`)
        if (!process.env.IS_TEST) win.webContents.openDevTools()
    } else {
        createProtocol('app')
        // Load the index.html when not in development
        win.loadURL(`app://./index.html${route}`)
    }
}