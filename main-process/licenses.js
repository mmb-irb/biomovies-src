// The licences shipped with the app, in Resources/licenses (package.json build.extraResources): biomovies' own
// (LICENSE.txt, GPL-3.0), the third-party ones (THIRD_PARTY_LICENSES.txt, scripts/build-licenses.mjs), Electron's and
// Chromium's. Opened by Help > License and Help > Third-Party Licenses with the system's text viewer. Running from the
// sources, the repo's own files (the third-party file only once a build has written it).
const { app, dialog, shell } = require('electron')
const fs = require('fs')
const path = require('path')
const settings = require('./settings')

const FROM_SOURCES = {
    'LICENSE.txt': 'LICENSE',
    'THIRD_PARTY_LICENSES.txt': 'dist_electron/bundled/licenses/THIRD_PARTY_LICENSES.txt'
}

const licenseFile = (name) => app.isPackaged
    ? path.join(process.resourcesPath, 'licenses', name)
    : path.join(process.cwd(), FROM_SOURCES[name])

const openLicense = async (name) => {
    const file = licenseFile(name)
    // the repo's LICENSE has no extension, which no viewer may claim: GitHub's copy then
    if(!app.isPackaged && name === 'LICENSE.txt') return shell.openExternal(`${settings.repo}blob/master/LICENSE`)
    const error = fs.existsSync(file) ? await shell.openPath(file) : 'it is written when the app is built (npm run build:licenses)'
    if(error) dialog.showMessageBox({ type: 'info', message: `${name} could not be opened`, detail: `${file}: ${error}` })
}

module.exports = { openLicense }
