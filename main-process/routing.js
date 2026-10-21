const path = require('path')

module.exports.loadRoute = async (win, route) => {
    if (process.env['ELECTRON_RENDERER_URL']) {
        // Load the url of the dev server if in development mode
        try {
            await win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${route}`)
        } catch (e) {
            // The first run after an import of something new: Vite pre-bundles it and reloads the page while it is still
            // loading, which aborts this first load (an "Unhandled Promise Rejection" otherwise); the reload shows the app.
            if (e.code !== 'ERR_ABORTED') throw e
            console.log('[dev] first load aborted by the dev server reloading the page (new dependencies pre-bundled)')
        }
        if (!process.env.IS_TEST) win.webContents.openDevTools()
    } else {
        // Load the index.html when not in development
        win.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: route.replace(/^#/, '') })
    }
}
