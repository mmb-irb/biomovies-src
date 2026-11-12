// The container of project and template files (roadmap item 13, decided 2026-11-12): from 0.12.0, .biomovies and
// .tbiomovies files are biomovies' own (a header with this signature, then their contents), not zips; 0.12.0 reads both.
// This version only recognises the new ones, to say that a newer biomovies opens them (instead of the zip library's
// "Invalid or unsupported zip format"). The signature, as PNG's: a byte above 127 first (the file is binary), the name,
// then CR LF, 0x1A, LF (broken by a copy that changes line ends).
const fs = require('fs')

const SIGNATURE = Buffer.from([0x89, ...Buffer.from('BIOMOVIES', 'ascii'), 0x0d, 0x0a, 0x1a, 0x0a])

// whether the file starts with the new container's signature (false when it cannot be read: the usual error comes after)
const isNewerContainer = (file) => {
    let fd = null
    try {
        fd = fs.openSync(file, 'r')
        const head = Buffer.alloc(SIGNATURE.length)
        const read = fs.readSync(fd, head, 0, head.length, 0)
        return read === SIGNATURE.length && head.equals(SIGNATURE)
    } catch (e) {
        return false
    } finally {
        if(fd !== null) fs.closeSync(fd)
    }
}

const NEWER_MESSAGE = 'It was saved by a newer version of biomovies (0.12.0 or later), in a format this version cannot read. Update biomovies to open it.'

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

module.exports = { SIGNATURE, isNewerContainer, NEWER_MESSAGE, showNewerDialog, reportOpenError }
