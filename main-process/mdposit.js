// MDposit (https://mdposit.mddbr.eu): look up a simulation and download its structure (PDB) and trajectory (XTC) into a
// temporary folder, for "New Project from MDposit" (structure + trajectory, opened like "New project with trajectory")
// and "Load Trajectory from MDposit" (trajectory only, attached like Project > Load Trajectory). See background.js.
//
// API notes (checked 2026-10-15 against the server's own OpenAPI description, /api/rest/docs):
// - the global server answers every data request with a 302 to the node that holds the simulation; net.fetch follows it
// - a project can hold several replicas ("mds"), addressed as ACCESSION.N (1-based); the bare accession is the default one
// - /structure?selection= (PDB, 206 when filtered) and /trajectory?format=xtc&frames=&selection= (chunked, no length)
//   take the same NGL-syntax selection, so both files always describe the same atoms in the same order
// - frames: 1-based, "a-b" ranges and "start:end:step", comma separated
// - a selection that matches no atoms is NOT an error: the server returns the whole system (same status, 200, as a
//   real selection), so a selection that gives back every atom is confirmed with the user (confirmWholeSystem)
// - a request occasionally got no answer at all for minutes (then the same request answered in under a second), hence
//   the retries when nothing arrives within ANSWER_TIMEOUT
const { app, net } = require('electron')
const fs = require('fs')
const path = require('path')
const settings = require('./settings')

const API = 'https://mdposit.mddbr.eu/api/rest/v1/projects'
// no answer (headers) within this time: abort and ask again, up to ATTEMPTS times
const ANSWER_TIMEOUT = 30000
const ATTEMPTS = 3
// data stops arriving for this long in the middle of a download: give up
const STALL_TIMEOUT = 60000
// first 4 bytes of an XTC file: the magic number 1995, big endian
const XTC_MAGIC = 1995

// "MD-A00001", "MD-A001R6.2", also found inside a pasted MDposit URL
const ACCESSION = /MD-[A-Z0-9]{6}(\.[0-9]{1,3})?/i
const parseAccession = (raw) => {
    const match = String(raw || '').trim().match(ACCESSION)
    return match ? match[0].toUpperCase() : null
}
const NOT_AN_ACCESSION = (raw) => `"${raw}" is not an MDposit accession: it looks like MD-A00001 (optionally with a replica number, MD-A00001.2).`

// the download in progress, so that it can be cancelled
let current = null
// while it runs, nothing else may start a project (menu.js, background.js)
module.exports.isMdpositBusy = () => current !== null
module.exports.cancelMdposit = () => {
    if(current) current.cancelled = true
    if(current && current.controller) current.controller.abort()
}

// fetch with retries when the server does not answer at all; resolves to the response or throws
const fetchAnswer = async (url, job, onWaiting) => {
    for(let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        if(job.cancelled) throw new Error('cancelled')
        job.controller = new AbortController()
        const timer = setTimeout(() => { job.timedOut = true; job.controller.abort() }, ANSWER_TIMEOUT)
        job.timedOut = false
        try {
            const response = await net.fetch(url, { signal: job.controller.signal })
            clearTimeout(timer)
            return response
        } catch (e) {
            clearTimeout(timer)
            if(job.cancelled) throw new Error('cancelled')
            if(!job.timedOut) throw e
            if(attempt < ATTEMPTS && onWaiting) onWaiting(attempt + 1)
        }
    }
    throw new Error(`MDposit did not answer after ${ATTEMPTS} attempts (${ATTEMPTS * ANSWER_TIMEOUT / 1000} s). The server may be busy; please try again later.`)
}

const errorMessage = (e, what, job) => {
    // an abort from Cancel surfaces as whatever the pending read/fetch throws
    if(e.message === 'cancelled' || (job && job.cancelled)) return { cancelled: true }
    return { error: e.message.startsWith('MDposit') ? e.message : `Could not download the ${what} from MDposit (${e.message}).` }
}

// the project's main data, for the form: { accession, name, replicas: [names], replica (1-based), atoms, frames } or { error }
module.exports.getMdpositInfo = async (raw) => {
    const accession = parseAccession(raw)
    if(!accession) return { error: NOT_AN_ACCESSION(raw) }
    if(!net.isOnline()) return { error: 'No network connection: MDposit cannot be reached right now.' }
    let response
    try {
        response = await net.fetch(`${API}/${accession}`)
    } catch (e) {
        return { error: `Could not reach MDposit (${e.message}). Please check your network connection.` }
    }
    if(response.status === 404) return { error: `There is no MDposit simulation ${accession}.` }
    if(!response.ok) return { error: `MDposit answered with an error (${response.status} ${response.statusText}). Please try again later.` }
    let data
    try {
        data = await response.json()
    } catch (e) {
        return { error: 'MDposit did not return the data of this simulation.' }
    }
    const meta = data.metadata || {}
    return {
        accession: data.accession || accession.split('.')[0],
        name: meta.NAME || '',
        replicas: Array.isArray(data.mds) ? data.mds.map(md => (typeof md === 'string' ? md : md && md.name) || '') : [],
        replica: (data.mdNumber || 1),
        atoms: meta.atomCount || meta.SYSTATS || null,
        frames: meta.frameCount || meta.SNAPSHOTS || null
    }
}

// the temporary folder of the project (created when it has none yet; removed when the project is closed, removeTmpFolder)
const tmpFolder = () => {
    if(settings.tmpPath && fs.existsSync(settings.tmpPath)) return settings.tmpPath
    const folder = fs.mkdtempSync(path.join(app.getPath('temp'), 'biomovies-mdposit-'))
    settings.tmpPath = folder
    return folder
}

// "MD-A001R6.2" -> "MD-A001R6-2", for file names
const fileStem = (id) => id.replace('.', '-')

const query = (params) => {
    const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    return entries.length ? '?' + entries.map(([k, v]) => `${k}=${encodeURIComponent(String(v).trim())}`).join('&') : ''
}

// the structure (PDB), with the same selection as the trajectory: { path, name, atoms } or { error } / { cancelled }
const downloadStructure = async (id, selection, job, report) => {
    try {
        const response = await fetchAnswer(`${API}/${id}/structure${query({ selection })}`, job, (attempt) => report({ stage: 'structure', retry: attempt }))
        if(response.status === 404) return { error: `There is no MDposit simulation ${id}.` }
        if(!response.ok) {
            const text = await response.text().catch(() => '')
            return { error: `MDposit could not give the structure (${response.status}${text ? `: ${text.slice(0, 200)}` : ''}). If you gave a selection, please check its syntax.` }
        }
        const content = await response.text()
        const atoms = (content.match(/^(ATOM {2}|HETATM)/gm) || []).length
        if(!atoms) return { error: selection ? `The selection "${selection}" matches no atoms of ${id}.` : `MDposit returned a structure with no atoms for ${id}.` }
        const name = `${fileStem(id)}.pdb`
        const filePath = path.join(tmpFolder(), name)
        fs.writeFileSync(filePath, content)
        return { path: filePath, name, atoms }
    } catch (e) {
        return errorMessage(e, 'structure', job)
    }
}

// the trajectory (XTC), streamed to disk with progress: { path, name, bytes } or { error } / { cancelled }
const downloadTrajectory = async (id, frames, selection, job, report) => {
    let file = null
    let filePath = null
    try {
        const response = await fetchAnswer(`${API}/${id}/trajectory${query({ format: 'xtc', frames, selection })}`, job, (attempt) => report({ stage: 'trajectory', retry: attempt }))
        if(response.status === 404) return { error: `There is no MDposit simulation ${id}.` }
        if(!response.ok) {
            const text = await response.text().catch(() => '')
            return { error: `MDposit could not give the trajectory (${response.status}${text ? `: ${text.slice(0, 200)}` : ''}). Please check the frames${selection ? ' and the selection' : ''}.` }
        }
        const name = `${fileStem(id)}.xtc`
        filePath = path.join(tmpFolder(), name)
        file = fs.openSync(filePath, 'w')
        const reader = response.body.getReader()
        let bytes = 0
        let head = Buffer.alloc(0)
        let lastReport = 0
        for(;;) {
            let stall
            const chunk = await Promise.race([
                reader.read(),
                new Promise((resolve, reject) => { stall = setTimeout(() => reject(new Error('MDposit stopped sending the trajectory. Please try again later.')), STALL_TIMEOUT) })
            ]).finally(() => clearTimeout(stall))
            if(job.cancelled) throw new Error('cancelled')
            if(chunk.done) break
            const data = Buffer.from(chunk.value)
            if(head.length < 4) head = Buffer.concat([head, data.subarray(0, 4 - head.length)])
            fs.writeSync(file, data)
            bytes += data.length
            const now = Date.now()
            if(now - lastReport > 200) {
                lastReport = now
                report({ stage: 'trajectory', bytes })
            }
        }
        fs.closeSync(file)
        file = null
        report({ stage: 'trajectory', bytes })
        if(!bytes) throw new Error('MDposit returned an empty trajectory. Please check the frames.')
        if(head.length < 4 || head.readInt32BE(0) !== XTC_MAGIC) throw new Error('MDposit did not return an XTC trajectory.')
        return { path: filePath, name, bytes }
    } catch (e) {
        if(file !== null) { try { fs.closeSync(file) } catch (err) { /* already closed */ } }
        if(filePath) fs.rmSync(filePath, { force: true })
        return errorMessage(e, 'trajectory', job)
    }
}

// { accession (with or without replica), replica (1-based, optional), selection, frames, withStructure, atoms (of the
// whole system, from getMdpositInfo) }, report(progress), confirmWholeSystem(atoms) -> Promise<boolean> (asked when a
// selection gave back the whole system); resolves to { structure?, trajectory } or { error } / { cancelled }
module.exports.downloadMdposit = async (request, report, confirmWholeSystem) => {
    const accession = parseAccession(request.accession)
    if(!accession) return { error: NOT_AN_ACCESSION(request.accession) }
    if(current) return { error: 'An MDposit download is already in progress.' }
    if(!net.isOnline()) return { error: 'No network connection: MDposit cannot be reached right now.' }
    const id = request.replica ? `${accession.split('.')[0]}.${request.replica}` : accession
    const selection = (request.selection || '').trim() || null
    const frames = (request.frames || '').trim() || null
    const job = { cancelled: false, controller: null }
    current = job
    try {
        let structure = null
        if(request.withStructure) {
            report({ stage: 'structure' })
            structure = await downloadStructure(id, selection, job, report)
            if(structure.error || structure.cancelled) return structure
            if(selection && request.atoms && structure.atoms === request.atoms && confirmWholeSystem && !(await confirmWholeSystem(structure.atoms))) {
                fs.rmSync(structure.path, { force: true })
                return { cancelled: true }
            }
        }
        report({ stage: 'trajectory', bytes: 0 })
        const trajectory = await downloadTrajectory(id, frames, selection, job, report)
        if(trajectory.error || trajectory.cancelled) {
            if(structure) fs.rmSync(structure.path, { force: true })
            return trajectory
        }
        return { structure, trajectory }
    } finally {
        current = null
    }
}
