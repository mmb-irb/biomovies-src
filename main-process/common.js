const { dialog } = require('electron')
const path = require('path');
const { name, version } = require('../package.json')
/*const settings = require('./settings')
const { removeFolder } = require('./fs-module')*/
const shared = require('./shared-vars')

const errorVersionMessage = (type, reccomended = null) => {
    let msg
    switch(type) {
        case 'undefined': msg = `It seems that your file is too old for the ${version} version of ${name}`
                        break;
        case 'oldest': msg = `It seems that your file is too old for the ${version} version of ${name}. Please try with ${name} ${reccomended}`
                        break;
        case 'newest': msg = `It seems that your file is too new for the ${version} version of ${name}. Please try with ${name} ${reccomended}`
                        break;
    }
  
    dialog.showErrorBox('Version error', msg)
}

const removePatch = (v) => {
    var parts = v.split(".");
    parts.pop()
    return parts.join(".")
}

module.exports.checkVersion = (v) => {
    if(!v || v === undefined) {
        errorVersionMessage('undefined')
        shared.projectStarted = false;
        shared.projectCreated = false;
        shared.currPath = null
        shared.openPath = null
        shared.trajPath = null
        shared.isTraj = false
        return false;
    }

    const sw_version = removePatch(version)
    const file_version = removePatch(v)

    const comp = sw_version.localeCompare(file_version, undefined, { numeric: true, sensitivity: 'base' })

    if(comp > 0) {
        errorVersionMessage('oldest', `${file_version}.x`)
        shared.projectStarted = false;
        shared.projectCreated = false;
        shared.currPath = null
        shared.openPath = null
        shared.trajPath = null
        shared.isTraj = false
        return false;
    }

    if(comp < 0) {
        errorVersionMessage('newest', `${file_version}.x`)
        shared.projectStarted = false;
        shared.projectCreated = false;
        shared.currPath = null
        shared.openPath = null
        shared.trajPath = null
        shared.isTraj = false
        return false;
    }

    return true;
}

module.exports.getResourceDirectory = (internal = '', type = '') => {
    return process.env.NODE_ENV === "development"
      ? path.join(process.cwd(), internal)
      : path.join(process.resourcesPath, `app.asar${ type != '' ? `.${type}` : '' }`, 'dist_electron/bundled/renderer');
};