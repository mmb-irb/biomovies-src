// The signature of biomovies' own container for project and template files (roadmap item 13; container.js reads and
// writes it, from 0.12.0). Fixed in 0.11.5, which recognises it and says that a newer biomovies is needed. As PNG's: a
// byte above 127 first (the file is binary), the name, then CR LF, 0x1A, LF (broken by a copy that changes line ends).
// A file of a later container version gets the same dialog here (container.js readIndex: `newer`).
const SIGNATURE = Buffer.from([0x89, ...Buffer.from('BIOMOVIES', 'ascii'), 0x0d, 0x0a, 0x1a, 0x0a])

const NEWER_MESSAGE = 'It was saved by a newer version of biomovies, in a format this version cannot read. Update biomovies to open it.'

// the dialog for such a file (`what`: 'project', 'template'), with Check for Updates
const showNewerDialog = async (what = 'project') => {
    const { dialog } = require('electron')
    const { response } = await dialog.showMessageBox({
        type: 'info',
        title: 'A newer biomovies is needed',
        message: `This ${what} needs a newer biomovies`,
        detail: NEWER_MESSAGE,
        buttons: ['Check for Updates', 'Ok'],
        defaultId: 0,
        cancelId: 1
    })
    if(response === 0) require('./updates').checkForUpdates()
}

// a file that could not be opened (`status`: { error, msg, newer? } from fs-module.js): the dialog that fits
const reportOpenError = (status, what = 'project') => {
    if(status.newer) return showNewerDialog(what)
    const { dialog } = require('electron')
    console.log(`Error: ${status.msg}`)
    dialog.showErrorBox('Error', `Error: ${status.msg}`)
}

module.exports = { SIGNATURE, NEWER_MESSAGE, showNewerDialog, reportOpenError }
