const { dialog } = require('electron')
const path = require('path');
const { name, version } = require('../package.json')
/*const settings = require('./settings')
const { removeFolder } = require('./fs-module')*/
const shared = require('./shared-vars')

// compares two version strings ("0.6.0", "v0.10.1") part by part, as numbers: < 0, 0 or > 0
const compareVersions = (a, b) => {
    const pa = String(a).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0)
    const pb = String(b).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0)
    for(let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0)
        if(d !== 0) return d
    }
    return 0
}
module.exports.compareVersions = compareVersions

const majorOf = (v) => parseInt(String(v).replace(/^v/, '').split('.')[0], 10)

const resetShared = () => {
    shared.projectStarted = false;
    shared.projectCreated = false;
    shared.currPath = null
    shared.openPath = null
    shared.trajPath = null
    shared.isTraj = false
}

// Oldest file version this app opens. 0.6.0 is the baseline of the current (Molstar) file format; files saved by
// earlier versions use a different one and are refused. See "Versioning policy" in docs/plans/enhancements-roadmap.md.
const MIN_SUPPORTED_VERSION = '0.6.0'

// Opens every project/template from MIN_SUPPORTED_VERSION up to this app's own version, and files of a NEWER
// minor/patch of the same major with a warning (what they use that this version does not know is ignored). Files from
// an older version are brought up to date by src/modules/structure/projectMigrations.js when they reach the renderer.
// Older than MIN_SUPPORTED_VERSION, a newer major, or no version at all: refused.
module.exports.checkVersion = (v) => {
    if(!v || compareVersions(v, MIN_SUPPORTED_VERSION) < 0) {
        dialog.showErrorBox('Version error', `This file was saved with ${name} ${v || 'an unknown version'}. ${name} ${version} opens files saved with version ${MIN_SUPPORTED_VERSION} or later.`)
        resetShared()
        return false;
    }

    if(majorOf(v) > majorOf(version)) {
        dialog.showErrorBox('Version error', `This file was saved with ${name} ${v}, a newer major version. Please update ${name} to ${majorOf(v)}.x to open it.`)
        resetShared()
        return false;
    }

    if(compareVersions(v, version) > 0) {
        dialog.showMessageBoxSync({
            type: 'warning',
            title: 'Newer file',
            buttons: ['Ok'],
            message: `This file was saved with ${name} ${v}, newer than this version (${version}). It will be opened, but anything it uses that this version does not support will be ignored. Consider updating ${name}.`
        })
    }

    return true;
}

// The same rules as checkVersion in words, without its dialogs or resetting the project open (the templates window,
// main-process/templateImport.js, shows them): { error } (refused), { warning } (a newer minor or patch) or {}
module.exports.versionProblem = (v) => {
    if(!v || compareVersions(v, MIN_SUPPORTED_VERSION) < 0) return { error: `It was saved with ${name} ${v || 'an unknown version'}; ${name} ${version} opens files saved with version ${MIN_SUPPORTED_VERSION} or later.` }
    if(majorOf(v) > majorOf(version)) return { error: `It was saved with ${name} ${v}, a newer major version: update ${name} to ${majorOf(v)}.x to use it.` }
    if(compareVersions(v, version) > 0) return { warning: `It was saved with ${name} ${v}, newer than this version (${version}): what it uses that this version does not know is ignored.` }
    return {}
}

module.exports.getResourceDirectory = (internal = '', type = '') => {
    return process.env.NODE_ENV === "development"
      ? path.join(process.cwd(), internal)
      : path.join(process.resourcesPath, `app.asar${ type != '' ? `.${type}` : '' }`, 'dist_electron/bundled/renderer');
};