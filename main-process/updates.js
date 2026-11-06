// Updates (roadmap item 7): the releases of biomovies on GitHub (mmb-irb/biomovies-app), asked without a token (GitHub's
// public API); a newer one is announced on the start screen and in the editor's status bar ('update-available'), and
// biomovies > Check for Updates... asks again and shows the update window ('show-update', ModalUpdate.vue). Its file for
// this computer (the macOS .dmg of this architecture) is downloaded to the Downloads folder with its progress
// ('update-progress') and checked against GitHub's checksum; Quit and Install quits biomovies (asking to save an open
// project, as a quit does) and opens it. Without a file for this computer, the window offers the release page. No
// automatic install: that needs an app signed with an Apple Developer ID.
// The repo was gbayarri/biomovies-app until 0.11.1 (transferred to mmb-irb on 2026-11-06): versions before it ask the
// old address, which GitHub redirects (301) for as long as no repo of that name is made in gbayarri again.
const { app, ipcMain, net } = require('electron')
const { spawn } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { version } = require('../package.json')
const { compareVersions } = require('./common')
const settings = require('./settings')
const shared = require('./shared-vars')

const RELEASES_URL = 'https://api.github.com/repos/mmb-irb/biomovies-app/releases?per_page=30'

// this computer's file in a release's assets: on macOS the .dmg of this architecture (or one without architecture)
const assetFor = (assets) => {
    if(process.platform !== 'darwin') return null
    const dmgs = assets.filter(asset => asset.name.toLowerCase().endsWith('.dmg'))
    return dmgs.find(asset => asset.name.includes(`-${process.arch}.`)) || dmgs.find(asset => !/-(arm64|x64)\./.test(asset.name)) || null
}

// The newest release (pre-releases too: biomovies is published as such for now): { version, name, notes, url, asset:
// { name, url, size, sha256 } | null }, or null when there is none. Throws with a message saying why it could not ask.
const fetchLatestRelease = async () => {
    let response
    try {
        response = await net.fetch(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } })
    } catch(error) {
        throw new Error('GitHub could not be reached (no connection?)')
    }
    if(response.status === 403 || response.status === 429) throw new Error('GitHub asks to wait before asking again (too many checks from this network): try later')
    if(!response.ok) throw new Error(`GitHub answered ${response.status}`)
    const releases = (await response.json()).filter(release => !release.draft)
    if(!releases.length) return null
    // compared as version numbers: as strings, v0.10.0 sorted before v0.9.0
    releases.sort((a, b) => compareVersions(a.tag_name, b.tag_name))
    const release = releases[releases.length - 1]
    const asset = assetFor(release.assets || [])
    return {
        version: release.tag_name.replace(/^v/, ''),
        name: release.name || release.tag_name,
        notes: release.body || '',
        url: release.html_url,
        asset: asset ? { name: asset.name, url: asset.browser_download_url, size: asset.size, sha256: (asset.digest || '').startsWith('sha256:') ? asset.digest.slice(7) : null } : null
    }
}

// The latest release is asked to GitHub only ONCE per app session and reused: checkReleases is called at start-up,
// whenever the start screen comes back (every project close) and when the window is recreated, and unauthenticated
// GitHub API calls are limited to 60 per hour per IP address -- shared by everybody behind the same institute network.
// A failed check (offline, rate limit) is retried, at most every 30 minutes; Check for Updates... always asks.
let latestRelease = null
let pendingCheck = null
let lastFailure = 0
const RETRY_AFTER_MS = 30 * 60 * 1000

const askGitHub = () => {
    if(!pendingCheck) {
        pendingCheck = fetchLatestRelease()
            .then(release => { latestRelease = release; return release })
            .finally(() => { pendingCheck = null })
    }
    return pendingCheck
}

const isNewer = (release) => !!release && compareVersions(version, release.version) < 0

// the newest release, asked to GitHub once per session (again after RETRY_AFTER_MS when it failed), a check under way
// waited for; null when unknown
const knownRelease = async () => {
    if(!latestRelease && (pendingCheck || Date.now() - lastFailure > RETRY_AFTER_MS)) {
        try {
            await askGitHub()
        } catch(error) {
            lastFailure = Date.now()
            console.log(`Releases check skipped: ${error.message}`)
        }
    }
    return latestRelease
}

// sent to the window when known; the renderer also asks for it when it starts ('update-latest', App.vue): a page that
// loads slowly (the dev server) missed the message sent before it listened
module.exports.checkReleases = (win) => {
    setTimeout(async () => {
        const release = await knownRelease()
        if(!isNewer(release) || !win || win.isDestroyed()) return
        win.webContents.send('update-available', release)
    }, 500)
}

// biomovies > Check for Updates...: asks GitHub again and shows the update window, with the newer release, or that this
// is the latest, or why it could not ask
module.exports.checkForUpdates = async () => {
    const win = await shared.ensureMainWindow()
    let status
    try {
        const release = await fetchLatestRelease()
        latestRelease = release
        status = isNewer(release) ? { release } : { upToDate: true }
        if(isNewer(release)) win.webContents.send('update-available', release)
    } catch(error) {
        status = { error: error.message }
    }
    if(!win.isDestroyed()) win.webContents.send('show-update', { current: version, ...status })
}

// the download in progress (one at a time), and the file Quit and Install opens once biomovies has quit
let download = null
let installPath = null

// the release's file to the Downloads folder (as <name>.part until it is whole and checked); a file already there with
// the right checksum is used as it is. { path } | { error } | { cancelled }
const downloadAsset = async (asset, sender) => {
    const target = path.join(app.getPath('downloads'), asset.name)
    const sha256Of = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
    if(asset.sha256 && fs.existsSync(target) && sha256Of(target) === asset.sha256) return { path: target }
    const controller = new AbortController()
    download = { controller }
    const partial = `${target}.part`
    let out = null
    try {
        const response = await net.fetch(asset.url, { signal: controller.signal })
        if(!response.ok) return { error: `GitHub answered ${response.status}` }
        const total = Number(response.headers.get('content-length')) || asset.size || 0
        const hash = crypto.createHash('sha256')
        out = fs.createWriteStream(partial)
        let received = 0
        let lastSent = 0
        const reader = response.body.getReader()
        for(;;) {
            const { done, value } = await reader.read()
            if(done) break
            hash.update(value)
            received += value.length
            if(!out.write(value)) await new Promise(resolve => out.once('drain', resolve))
            if(Date.now() - lastSent > 100 && !sender.isDestroyed()) {
                lastSent = Date.now()
                sender.send('update-progress', { received, total })
            }
        }
        await new Promise((resolve, reject) => out.end(error => error ? reject(error) : resolve()))
        out = null
        if(asset.sha256 && hash.digest('hex') !== asset.sha256) {
            fs.rmSync(partial, { force: true })
            return { error: 'The file downloaded is not the one GitHub lists (its checksum differs): try again' }
        }
        fs.renameSync(partial, target)
        if(!sender.isDestroyed()) sender.send('update-progress', { received: total, total })
        return { path: target }
    } catch(error) {
        if(out) out.destroy()
        fs.rmSync(partial, { force: true })
        if(controller.signal.aborted) return { cancelled: true }
        return { error: error.message }
    } finally {
        download = null
    }
}

module.exports.registerUpdateHandlers = () => {
    // the newer release known, for a window opened later (the start screen's Update, the status bar's mark)
    ipcMain.handle('update-latest', async () => {
        const release = await knownRelease()
        return { current: version, release: isNewer(release) ? release : null }
    })
    ipcMain.handle('update-download', async (event) => {
        if(download) return { error: 'It is already being downloaded.' }
        const asset = isNewer(latestRelease) ? latestRelease.asset : null
        if(!asset) return { error: 'There is no file of this version for this computer.' }
        return downloadAsset(asset, event.sender)
    })
    ipcMain.on('update-cancel', () => { if(download) download.controller.abort() })
    // Quit and Install: the quit asks to save an open project, and may be called off (settings.quitting goes back to
    // false); the file is opened only when biomovies really quits
    ipcMain.handle('update-install', (event, file) => {
        if(!file || !fs.existsSync(file)) return { error: 'The downloaded file is not there any more: download it again.' }
        installPath = file
        app.quit()
        const watch = setInterval(() => {
            if(settings.quitting) return
            installPath = null
            clearInterval(watch)
        }, 500)
        return { ok: true }
    })
    app.on('quit', () => {
        if(installPath) spawn('open', [installPath], { detached: true, stdio: 'ignore' }).unref()
    })
}
