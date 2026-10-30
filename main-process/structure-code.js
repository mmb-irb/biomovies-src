// New project from a structure code: one text box for a PDB ID, an AlphaFold DB ID or a UniProt accession. The code is
// checked (form, then existence) and the structure (mmCIF) is downloaded into a temporary folder, which then opens like
// any structure file chosen in "New project" (see background.js 'new-project-code').
//
// - PDB ID (2ci2; extended pdb_00002ci2): the PDBe. A code it does not have is looked up in the PDBe's status API to
//   say why (obsolete, replaced by..., not released yet); otherwise the RCSB is asked, which has the few released
//   entries without a PDBe file (integrative structures), or says there is no such entry.
// - AlphaFold DB ID (AF-P69905-F1) or UniProt accession (P69905, isoform P04637-2): the AlphaFold DB model, through its
//   API (which gives the URL of the latest model version: older versions are gone). For an accession without a model,
//   UniProt says why (no such entry, merged into another -- whose model is then taken --, split, deleted, or an
//   entry AlphaFold has no model of, with its experimental structures from the PDBe if any).
// Every request goes through Electron's net.fetch with its own (Chromium) User-Agent: AlphaFold's file server refuses
// curl's.
const { app, net } = require('electron')
const fs = require('fs')
const path = require('path')
const settings = require('./settings')

const PDBE_FILE = (id) => `https://www.ebi.ac.uk/pdbe/entry-files/download/${id}.cif`
const PDBE_STATUS = (id) => `https://www.ebi.ac.uk/pdbe/api/pdb/entry/status/${id}`
const RCSB_FILE = (id) => `https://files.rcsb.org/download/${id}.cif`
const ALPHAFOLD_API = (q) => `https://alphafold.ebi.ac.uk/api/prediction/${q}`
const UNIPROT_SEARCH = (acc) => `https://rest.uniprot.org/uniprotkb/search?query=accession:${acc}&fields=accession,protein_name,organism_name,length&format=json`
const PDBE_BEST_STRUCTURES = (acc) => `https://www.ebi.ac.uk/pdbe/api/mappings/best_structures/${acc}`

// UniProt accession (https://www.uniprot.org/help/accession_numbers), optionally with an isoform number
const UNIPROT = '(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})'
const PATTERNS = {
    pdb: /^[1-9][a-z0-9]{3}$/i,
    pdbExtended: /^pdb_[0-9a-z]{8}$/i,
    alphafold: new RegExp(`^(AF-${UNIPROT}(?:-\\d+)?-F\\d+|AF-\\d{16})(?:-model_v\\d+)?$`, 'i'),
    uniprot: new RegExp(`^${UNIPROT}(?:-\\d+)?$`, 'i')
}

// what kind of code `raw` is: { kind, id } (id normalised), or null
const classify = (raw) => {
    const code = String(raw || '').trim()
    if(PATTERNS.pdb.test(code)) return { kind: 'pdb', id: code.toLowerCase() }
    if(PATTERNS.pdbExtended.test(code)) {
        const id = code.toLowerCase()
        // pdb_0000 + a classic code is that code (the PDBe only knows the short form)
        return /^pdb_0000[1-9][a-z0-9]{3}$/.test(id) ? { kind: 'pdb', id: id.slice(8) } : { kind: 'pdbExtended', id }
    }
    const af = code.match(PATTERNS.alphafold)
    if(af) return { kind: 'alphafold', id: af[1].toUpperCase() }
    if(PATTERNS.uniprot.test(code)) return { kind: 'uniprot', id: code.toUpperCase() }
    return null
}

class CodeError extends Error {}

// GET; resolves to the response (any status), throws a CodeError when the service cannot be reached
const get = async (url, service, accept = 'application/json') => {
    try {
        return await net.fetch(url, { headers: { Accept: accept } })
    } catch (e) {
        throw new CodeError(`Could not reach ${service} (${e.message}). Please check your network connection.`)
    }
}

const getJson = async (url, service) => {
    const response = await get(url, service)
    let body = null
    try { body = await response.json() } catch (e) { body = null }
    return { status: response.status, ok: response.ok, body }
}

const serviceError = (service, response) =>
    new CodeError(`${service} answered with an error (${response.status}${response.statusText ? ` ${response.statusText}` : ''}). Please try again later.`)

// the text of an mmCIF file with coordinates, or a CodeError
const getStructureFile = async (url, service, label) => {
    const response = await get(url, service, '*/*')
    if(!response.ok) return { response }
    const content = await response.text()
    if(!content.startsWith('data_')) throw new CodeError(`No structure file came back for ${label} (from ${service}).`)
    if(!content.includes('_atom_site.')) throw new CodeError(`The entry ${label} has no atom coordinates (from ${service}), so it cannot be opened.`)
    return { content }
}

// ---- PDB

// why the PDBe has no file for a code: obsolete or not released yet (a CodeError), else null (released, or unknown to
// the PDBe -- integrative structures are neither in its files nor in its status API)
const pdbStatusError = async (id) => {
    const label = id.toUpperCase()
    const { ok, body } = await getJson(PDBE_STATUS(id), 'the PDBe')
    if(!ok || !body) return null
    const entry = (body[id] || [])[0]
    if(!entry) return null
    if(entry.status_code === 'OBS') {
        // (sic: the PDBe API spells it "superceded_by")
        const by = entry.superceded_by || entry.superseded_by || []
        return new CodeError(`The PDB entry ${label} is obsolete${by.length ? `: it was replaced by ${by.map(item => item.toUpperCase()).join(', ')}` : ''}.`)
    }
    if(entry.status_code !== 'REL') return new CodeError(`The PDB entry ${label} has not been released yet (status ${entry.status_code}).`)
    return null
}

const fetchPdb = async (id) => {
    const label = id.toUpperCase()
    const pdbe = await getStructureFile(PDBE_FILE(id), 'the PDBe', label)
    if(pdbe.content) return { content: pdbe.content, name: `${id}.cif` }
    if(pdbe.response.status !== 404) throw serviceError('The PDBe', pdbe.response)
    const reason = await pdbStatusError(id)
    if(reason) throw reason
    // released but not at the PDBe (integrative structures), or no such entry: the RCSB
    const rcsb = await getStructureFile(RCSB_FILE(id), 'the RCSB PDB', label)
    if(rcsb.content) return { content: rcsb.content, name: `${id}.cif` }
    if(rcsb.response.status === 404) throw new CodeError(`There is no PDB entry ${label}.`)
    throw serviceError('The RCSB PDB', rcsb.response)
}

// pdb_ codes beyond the 4-character ones: only the RCSB serves them
const fetchPdbExtended = async (id) => {
    const rcsb = await getStructureFile(RCSB_FILE(id), 'the RCSB PDB', id)
    if(rcsb.content) return { content: rcsb.content, name: `${id}.cif` }
    if(rcsb.response.status === 404) throw new CodeError(`There is no PDB entry ${id}.`)
    throw serviceError('The RCSB PDB', rcsb.response)
}

// ---- AlphaFold DB / UniProt

// the AlphaFold DB entry for an AF ID or an accession, or null when there is none
const alphafoldEntry = async (query, accession = null) => {
    const { status, ok, body } = await getJson(ALPHAFOLD_API(query), 'AlphaFold DB')
    if(status === 404) return null
    if(status === 400) throw new CodeError(`AlphaFold DB does not accept "${query}" as an identifier.`)
    if(!ok || !Array.isArray(body)) throw new CodeError(`AlphaFold DB answered with an error (${status}). Please try again later.`)
    // an accession can give several entries (its isoforms, several fragments of a virus polyprotein): the one of that
    // accession, its first fragment if there are more
    const entries = body.filter(item => item.cifUrl)
    if(accession) {
        const own = entries.filter(item => String(item.uniprotAccession).toUpperCase() === accession)
        return own.find(item => item.entryId === `AF-${accession}-F1`) || own[0] || null
    }
    return entries.find(item => String(item.entryId).toUpperCase() === query) || entries[0] || null
}

const fetchAlphafoldEntry = async (entry) => {
    const label = entry.entryId
    const file = await getStructureFile(entry.cifUrl, 'AlphaFold DB', label)
    if(file.content) return { content: file.content, name: `${entry.entryId}.cif` }
    throw serviceError('AlphaFold DB', file.response)
}

const fetchAlphafoldId = async (id) => {
    const entry = await alphafoldEntry(id)
    if(entry) return fetchAlphafoldEntry(entry)
    const fragment = id.match(/-F(\d+)$/)
    if(fragment && Number(fragment[1]) > 1) throw new CodeError(`There is no AlphaFold DB entry ${id}: AlphaFold DB only has the first fragment (F1) of each protein.`)
    throw new CodeError(`There is no AlphaFold DB entry ${id}.`)
}

// up to `max` experimental structures of an accession, best first (PDBe), for the message when there is no model
const experimentalStructures = async (accession, max = 3) => {
    try {
        const { ok, body } = await getJson(PDBE_BEST_STRUCTURES(accession), 'the PDBe')
        if(!ok || !body) return []
        return [...new Set((body[accession] || []).map(item => item.pdb_id))].slice(0, max)
    } catch (e) {
        return []
    }
}

const fetchUniprot = async (accession, followedFrom = null) => {
    const entry = await alphafoldEntry(accession, accession)
    if(entry) return fetchAlphafoldEntry(entry)

    // no model: UniProt says why (the isoform suffix is not part of the UniProt entry)
    const base = accession.replace(/-\d+$/, '')
    const { ok, body } = await getJson(UNIPROT_SEARCH(base), 'UniProt')
    if(!ok || !body) throw new CodeError(`AlphaFold DB has no model for ${accession}, and UniProt could not be asked why. Please try again later.`)
    const record = (body.results || [])[0]
    if(!record) throw new CodeError(`There is no UniProt entry ${base}.`)

    if(record.entryType === 'Inactive') {
        const reason = record.inactiveReason || {}
        const to = reason.mergeDemergeTo || []
        if(reason.inactiveReasonType === 'MERGED' && to[0] && !followedFrom) {
            // the model is under the entry it was merged into
            return fetchUniprot(to[0], base)
        }
        if(reason.inactiveReasonType === 'DEMERGED' && to.length) throw new CodeError(`The UniProt entry ${base} was split into ${to.join(', ')}: please use one of them.`)
        if(reason.inactiveReasonType === 'DELETED') throw new CodeError(`The UniProt entry ${base} was deleted${reason.deletedReason ? ` (${reason.deletedReason.toLowerCase()})` : ''}, and AlphaFold DB has no model for it.`)
        throw new CodeError(`The UniProt entry ${base} is no longer active${to.length ? ` (see ${to.join(', ')})` : ''}.`)
    }

    const name = record.proteinDescription?.recommendedName?.fullName?.value || record.proteinDescription?.submissionNames?.[0]?.fullName?.value
    const organism = record.organism?.scientificName
    const length = record.sequence?.length
    const about = [name, organism, length ? `${length.toLocaleString('en-US')} residues` : null].filter(Boolean).join(', ')
    const merged = followedFrom ? ` (${followedFrom} was merged into it)` : ''
    const pdbs = await experimentalStructures(base)
    const experimental = pdbs.length ? ` It has experimental structures in the PDB, e.g. ${pdbs.map(item => item.toUpperCase()).join(', ')}: type a PDB ID instead.` : ''
    throw new CodeError(`AlphaFold DB has no model for the UniProt entry ${record.primaryAccession || base}${merged}${about ? ` (${about})` : ''}.${experimental}`)
}

// the last file downloaded, for a while: the describeEntry command (what a PDB entry holds, before a project is made of
// it) and the createProject that follows download it once
const RECENT_MS = 10 * 60 * 1000
let recent = null

// resolves to { code: { kind, id }, file: { name, content } } or { error } with a message for the user
const fetchStructureCode = async (rawCode) => {
    const code = classify(rawCode)
    if(!code) return { error: `"${String(rawCode || '').trim()}" is not a structure code. Please type a PDB ID (e.g. 2ci2), an AlphaFold DB ID (e.g. AF-P69905-F1) or a UniProt accession (e.g. P69905).` }
    const key = `${code.kind}:${code.id}`
    if(recent && recent.key === key && Date.now() - recent.at < RECENT_MS) return { code, file: recent.file }
    if(!net.isOnline()) return { error: 'No network connection: a structure cannot be downloaded right now.' }

    let file
    try {
        if(code.kind === 'pdb') file = await fetchPdb(code.id)
        else if(code.kind === 'pdbExtended') file = await fetchPdbExtended(code.id)
        else if(code.kind === 'alphafold') file = await fetchAlphafoldId(code.id)
        else file = await fetchUniprot(code.id)
    } catch (e) {
        if(e instanceof CodeError) return { error: e.message }
        return { error: `The structure could not be downloaded (${e.message}).` }
    }
    recent = { key, at: Date.now(), file }
    return { code, file }
}
module.exports.fetchStructureCode = fetchStructureCode

// resolves to { path, name } or { error } with a message for the user
module.exports.downloadStructureCode = async (rawCode) => {
    const fetched = await fetchStructureCode(rawCode)
    if(fetched.error) return fetched
    const { file } = fetched

    try {
        // same place opened projects are unpacked to: removed when the project is closed (removeTmpFolder)
        const folder = fs.mkdtempSync(path.join(app.getPath('temp'), 'biomovies-code-'))
        const filePath = path.join(folder, file.name)
        fs.writeFileSync(filePath, file.content)
        settings.tmpPath = folder
        return { path: filePath, name: file.name }
    } catch (e) {
        return { error: `Could not save the downloaded file (${e.message}).` }
    }
}

// (exported for checks outside the app)
module.exports.classify = classify
