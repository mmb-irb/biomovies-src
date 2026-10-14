// Recent projects shown in the start screen (Home.vue). Kept by the app in userData/recent.json, newest first,
// because the OS recent-documents list (app.addRecentDocument) cannot be read back and only exists on macOS.
const { app } = require('electron')
const fs = require('fs')
const path = require('path')

const MAX_RECENT = 8
const recentFile = () => path.join(app.getPath('userData'), 'recent.json')

const readRecent = () => {
    try {
        const list = JSON.parse(fs.readFileSync(recentFile(), 'utf8'))
        return Array.isArray(list) ? list : []
    } catch {
        return []
    }
}

// adds (or moves to the top) a project path; also feeds the OS list
module.exports.addRecent = (filePath) => {
    if(!filePath) return
    try {
        app.addRecentDocument(filePath)
        const list = readRecent().filter(item => item.path !== filePath)
        list.unshift({ path: filePath, name: path.basename(filePath), date: new Date().toISOString() })
        fs.writeFileSync(recentFile(), JSON.stringify(list.slice(0, MAX_RECENT)))
    } catch (e) {
        console.log(`Could not update the recent projects list: ${e.message}`)
    }
}

// the stored list, without the files that no longer exist
module.exports.getRecent = () => readRecent().filter(item => fs.existsSync(item.path))
