const path = require('path')

module.exports.loadRoute = async (win, route) => {
    if (process.env['ELECTRON_RENDERER_URL']) {
        // Load the url of the dev server if in development mode
        await win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${route}`)
        if (!process.env.IS_TEST) win.webContents.openDevTools()
    } else {
        // Load the index.html when not in development
        win.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: route.replace(/^#/, '') })
    }
}
