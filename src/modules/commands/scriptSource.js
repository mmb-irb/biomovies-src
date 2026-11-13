// A script that makes its project from files on this computer that are not there any more (Assistant > Run Script...
// of a script saved after a movie made from a local structure, the file moved since): instead of failing, the start
// screen asks for the structure to use, as for a template (views/Home.vue): a file, or a structure code to download;
// for a trajectory, the files, or an MDposit simulation. What is chosen replaces the script's source (scriptFormat.js
// withSource) and the script runs (runner.js runScriptWithSource); Back runs nothing.
import { reactive } from 'vue'

// `name`: the script's file name (null: nothing asked); `dir`: its folder; `script`: the script parsed; `index`: its
// createProject; `trajectory`: whether it had a trajectory; `missing`: [{ kind, path }]; `assembly`: as it asked
export const scriptSource = reactive({ name: null, dir: null, script: null, index: null, trajectory: false, missing: [], assembly: false })

export const askForSource = ({ name, dir, script, source, missing }) => {
    Object.assign(scriptSource, { name, dir, script, index: source.index, trajectory: !!source.trajectory, missing, assembly: source.assembly })
}

export const clearScriptSource = () => {
    Object.assign(scriptSource, { name: null, dir: null, script: null, index: null, trajectory: false, missing: [], assembly: false })
}

// what the start screen says: which file was not found, by its name, then its folder (a whole path is one long word)
const nameOf = (file) => file.split(/[\\/]/).pop()
const folderOf = (file) => file.slice(0, file.length - nameOf(file).length).replace(/[\\/]$/, '') || file
export const missingText = (missing) => {
    const folders = new Set(missing.map(item => folderOf(item.path)))
    // both in one folder: said once, at the end
    if(folders.size === 1 && missing.length > 1) return `${missing.map(item => `the ${item.kind} file ${nameOf(item.path)}`).join(' and ')} (in ${[...folders][0]})`
    return missing.map(item => `the ${item.kind} file ${nameOf(item.path)} (in ${folderOf(item.path)})`).join(' and ')
}
