// New project from a PDB code: downloads the entry's mmCIF from the PDBe into a temporary folder, which then opens
// like any structure file chosen in "New project" (see background.js 'new-project-pdbe').
const { app, net } = require('electron')
const fs = require('fs')
const path = require('path')
const settings = require('./settings')

const PDBE_URL = (id) => `https://www.ebi.ac.uk/pdbe/entry-files/download/${id}.cif`

// a PDB code: a digit and three letters/digits (e.g. 2ci2, 1AKI)
const isPdbCode = (id) => /^[0-9][a-z0-9]{3}$/i.test(id)

// resolves to { path, name } or { error } with a message for the user
module.exports.downloadPdbe = async (rawId) => {
    const id = String(rawId || '').trim().toLowerCase()
    if(!isPdbCode(id)) return { error: `"${rawId}" is not a PDB code: it must be 4 characters, a digit followed by three letters or digits (e.g. 2ci2).` }
    if(!net.isOnline()) return { error: 'No network connection: a PDB entry cannot be downloaded right now.' }

    let response
    try {
        response = await net.fetch(PDBE_URL(id))
    } catch (e) {
        return { error: `Could not reach the PDBe (${e.message}). Please check your network connection.` }
    }
    if(response.status === 404) return { error: `There is no PDB entry ${id.toUpperCase()} in the PDBe.` }
    if(!response.ok) return { error: `The PDBe answered with an error (${response.status} ${response.statusText}). Please try again later.` }

    const content = await response.text()
    if(!content.startsWith('data_')) return { error: `The PDBe did not return a structure file for ${id.toUpperCase()}.` }
    if(!content.includes('_atom_site.')) return { error: `The PDBe entry ${id.toUpperCase()} has no atom coordinates.` }

    try {
        // same place opened projects are unpacked to: removed when the project is closed (removeTmpFolder)
        const folder = fs.mkdtempSync(path.join(app.getPath('temp'), 'biomovies-pdbe-'))
        const filePath = path.join(folder, `${id}.cif`)
        fs.writeFileSync(filePath, content)
        settings.tmpPath = folder
        return { path: filePath, name: `${id}.cif` }
    } catch (e) {
        return { error: `Could not save the downloaded file (${e.message}).` }
    }
}
