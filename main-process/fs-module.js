const { dialog, app, Notification } = require('electron')
const fs  = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const settings = require('./settings');
const shared = require('./shared-vars');
const { logToRenderer } = require('./logger')
const { getResourceDirectory } = require('./common')
const { isContainer, readIndex, readEntry, extractEntry, ContainerError } = require('./container')

// Entries of a project/template zip, without the macOS metadata a Finder-made archive carries
// (`__MACOSX/._project.json` and other `._*` AppleDouble files). Matching by "includes" on the raw list picked
// `__MACOSX/._project.json` as the project file as soon as an archive rewrite put it first (adm-zip sorts entries
// when it saves), and the project then failed to open with "Malformed project file".
const projectEntries = (zip) => zip.getEntries()
    .map(item => item.entryName)
    .filter(name => !name.startsWith('__MACOSX/') && !path.basename(name).startsWith('._'))

// the entry whose file name is exactly `name` (any folder), or the first one that contains it (older archives)
const findEntry = (files, name) => files.find(item => path.basename(item) === name) || files.find(item => item.includes(name))

// A project or template in biomovies' own container (0.12.0 on; container.js): project.json read, the structure and
// the trajectory written to a new temporary folder. Remembers where each file came from (shared.containerSource): a
// save that did not change them copies their stored bytes instead of compressing them again (background.js).
const openContainer = (pth, template = false) => {
    const damaged = (error) => ({ error: true, newer: !!error.newer, msg: error instanceof ContainerError ? error.message : 'Malformed project file' })
    let index
    try {
        index = readIndex(pth)
    } catch(error) {
        return damaged(error)
    }
    const entryOf = (role) => index.entries.find(entry => entry.role === role)
    const projectEntry = entryOf('project')
    if(!projectEntry) return { error: true, msg: 'Malformed project file' }
    let json_obj
    try {
        json_obj = JSON.parse(readEntry(pth, projectEntry).toString('utf8'))
    } catch(error) {
        return damaged(error)
    }
    const tmp_path = path.join(app.getPath('temp'), (Math.random() * 100).toString(36))
    try {
        fs.mkdirSync(tmp_path)
    } catch(error) {
        return { error: true, msg: error.message }
    }
    settings.tmpPath = tmp_path
    if(template) return { error: false, path: pth, tmp_path, files: { json: json_obj, structure: null, trajectory: null } }

    // the structure, and the trajectory when the project has one
    const sources = {}
    const extract = (role) => {
        const entry = entryOf(role)
        if(!entry) throw new ContainerError('Malformed project file')
        const file = path.join(tmp_path, path.basename(entry.name))
        extractEntry(pth, entry, file)
        sources[file] = entry
        return file
    }
    let structure
    let trajectory = null
    try {
        structure = extract('structure')
        if(json_obj.trajectory) trajectory = extract('trajectory')
    } catch(error) {
        return damaged(error)
    }
    if(trajectory) {
        shared.isTraj = true
        shared.trajPath = trajectory
    }
    shared.containerSource = { path: pth, mtimeMs: fs.statSync(pth).mtimeMs, files: sources }
    return { error: false, path: pth, tmp_path, files: { json: json_obj, structure, trajectory } }
}

const decompressProject = (pth) => {

    console.log(`opening ${pth} project`)

    const log = {
        msg: 'Opening project',
        filePath: pth
    }
    logToRenderer(log)

    // biomovies' own container (0.12.0 on); else a zip (the files of earlier versions)
    shared.containerSource = null
    if(isContainer(pth)) return openContainer(pth)

    // open .biomovies file
    try{
        var zip = new AdmZip(pth);
    } catch(error) {
        return {
            error: true,
            msg: error.message
        }
    }

    // create folder in temp and extract files into it
    const tmp_folder = app.getPath("temp")
    const project_folder = (Math.random()*100).toString(36)
    const tmp_path = path.join(tmp_folder, project_folder)
    try {
        fs.mkdirSync(tmp_path)
        zip.extractAllTo(tmp_path, true);
    } catch(error) {
        return {
            error: true,
            msg: error.message
        }
    }

    // get files inside .biomovies file
    const files = projectEntries(zip);

    // search json file
    const has_json = (findEntry(files, 'project.json') || files.find(item => item.endsWith('.json')));
    if(has_json === undefined) {
        return {
            error: true,
            msg: 'Malformed project file'
        }
    }

    // get json file name
    const json_file = files[files.indexOf(has_json)]
    // get json file content and convert to object
    let json_obj
    try {
        const json_path = fs.readFileSync(path.join(tmp_path, json_file));
        json_obj = JSON.parse(json_path);
    } catch(error) {
        return {
            error: true,
            msg: 'Malformed project file'
        }
    }

    // check if structure file has the same name than in json
    const has_structure = findEntry(files, json_obj.structure);
    if(has_structure === undefined) {
        return {
            error: true,
            msg: 'Malformed project file'
        }
    }

    // get structure file name
    const structure_file = files[files.indexOf(has_structure)]

    // check if it's a trajectory file
    let trajectory_file = null
    if(json_obj.trajectory) {
        // check if structure file has the same name than in json
        const has_trajectory = findEntry(files, json_obj.trajectory);
        if(has_trajectory === undefined) {
            return {
                error: true,
                msg: 'Malformed project file'
            }
        }

        // get trajectory file name
        trajectory_file = files[files.indexOf(has_trajectory)]

        shared.isTraj = true
        shared.trajPath = path.join(tmp_path, trajectory_file)
    }

    settings.tmpPath = tmp_path;

    return {
        error: false,
        path: pth,
        tmp_path: tmp_path, 
        files: {
            json: json_obj,
            structure: path.join(tmp_path, structure_file),
            trajectory: trajectory_file ? path.join(tmp_path, trajectory_file) : null
        }
    }

}

const decompressTemplate = (pth) => {

    console.log(`opening ${pth} template`)

    const log = {
        msg: 'Opening template',
        filePath: pth
    }
    logToRenderer(log)

    // biomovies' own container (0.12.0 on); else a zip (the files of earlier versions)
    if(isContainer(pth)) return openContainer(pth, true)

    // open .tbiomovies file
    try{
        var zip = new AdmZip(pth);
    } catch(error) {
        return {
            error: true,
            msg: error.message
        }
    }

    // create folder in temp and extract files into it
    const tmp_folder = app.getPath("temp")
    const project_folder = (Math.random()*100).toString(36)
    const tmp_path = path.join(tmp_folder, project_folder)
    try {
        fs.mkdirSync(tmp_path)
        zip.extractAllTo(tmp_path, true);
    } catch(error) {
        return {
            error: true,
            msg: error.message
        }
    }

    // get files inside .biomovies file
    const files = projectEntries(zip);

    // search json file
    const has_json = (findEntry(files, 'project.json') || files.find(item => item.endsWith('.json')));
    if(has_json === undefined) {
        return {
            error: true,
            msg: 'Malformed project file'
        }
    }

    // get json file name
    const json_file = files[files.indexOf(has_json)]
    // get json file content and convert to object
    let json_obj
    try {
        const json_path = fs.readFileSync(path.join(tmp_path, json_file));
        json_obj = JSON.parse(json_path);
    } catch(error) {
        return {
            error: true,
            msg: 'Malformed project file'
        }
    }

    settings.tmpPath = tmp_path;

    return {
        error: false,
        path: pth,
        tmp_path: tmp_path, 
        files: {
            json: json_obj,
            structure: null,
            trajectory: null
        }
    }

}

const checkTrajectoryAndStructure = (paths) => {
    // two files mandatory
    if(paths.length !== 2) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: 'You must select two files: a topology structure and its corresponding trajectory',
        });
        return false;
    }

    let structure, trajectory

    // check if at least one structure
    const str = paths.some((item) => {
        var fileExt = path.extname(item).substring(1);
        if(settings.structure_extensions.indexOf(fileExt) !== -1) structure = item
        return settings.structure_extensions.indexOf(fileExt) !== -1;
    });

    // check if at least one trajectory
    const trj = paths.some((item) => {
        var fileExt = path.extname(item).substring(1);
        if(settings.trajectory_extensions.indexOf(fileExt) !== -1) trajectory = item
        return settings.trajectory_extensions.indexOf(fileExt) !== -1;
    });

    // if no structure, return error
    if(!str) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Wrong structure format, it must be one of ${settings.structure_extensions.join(', ')}`,
        });
        return false;
    }

    // if no trajectory, return error
    if(!trj) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Wrong trajectory format, it must be one of ${settings.trajectory_extensions.join(', ')}`,
        });
        return false;
    }

    return {str: structure, trj: trajectory}
}

module.exports.openFileContent = (pth, win) => {
    //console.log(`getting ${pth} content`)

    let content
    try {
        content = fs.readFileSync(pth).toString()
    } catch(error) {
        throw new Error(`Could not read file ${pth}: ${error.message}`)
    }
    //win.webContents.send('file-content', content)

    return content
}

module.exports.openTrajectoryContent = (pth) => {
    console.log(`getting ${pth} trajectory`)

    let content
    try {
        content = fs.readFileSync(pth)
    } catch(error) {
        throw new Error(`Could not read trajectory file ${pth}: ${error.message}`)
    }
    //win.webContents.send('file-content', content)

    return content
}

module.exports.openSingleFile = (win, extensions) => {
    const option = {
        title: 'Open file',
        message: 'Please ensure that the input structure is a proper PDB / CIF file',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    const paths = dialog.showOpenDialogSync(/*win,*/ option)

    if(paths && paths.length > 0) {
        console.log(`opening ${paths[0]}`)

        // test for bg log
        const log = {
            msg: 'Opening structure file',
            filePath: paths[0]
        }
        logToRenderer(log)

        //const content = fs.readFileSync(paths[0]).toString()
        
        // send file path (not content for now)
        //win.webContents.send('file-open', content, paths[0])
        win.webContents.send('file-open', /*content,*/ paths[0])
        // send file name for putting it into window's title
        win.webContents.send('file-path', path.basename(paths[0]))

        shared.projectStarted = true

        //app.addRecentDocument(paths[0])

        return paths
    } else {

        return undefined
        
    }

    
}

module.exports.openRecentFile = (win, pth) => {
    console.log(`opening recent ${pth}`)

    // get extension
    const ext = pth.split('.').pop()

    // if .biomovies
    if(settings.project_extensions.indexOf(ext) !== -1) {

        shared.projectCreated = true
        shared.currPath = pth

        return decompressProject(pth)

    } else if(settings.structure_extensions.indexOf(ext) !== -1) {
    // if .pdb / .cif

        return {
            error: false,
            path: pth,
            tmp_path: pth, 
            files: {
                json: null,
                structure: pth
            }
        }

    } else {

        return {
            error: true,
            msg: 'Malformed project file'
        }

    }
    
}

module.exports.openTrajectoryFiles = (win, extensions) => {
    const option = {
        title: 'Open files',
        message: 'Please ensure that the trajectory fits with the topology file',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ],
        properties: ['openFile', 'multiSelections']
    }

    const paths = dialog.showOpenDialogSync(/*win,*/ option)

    if(paths === undefined) return false;

    const obj_chk = checkTrajectoryAndStructure(paths)

    if(!obj_chk) return false;

    const structure = obj_chk.str
    const trajectory = obj_chk.trj

    // two files mandatory
   /* if(paths.length !== 2) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: 'You must select two files: a topology structure and its corresponding trajectory',
        });
        return false;
    }

    let structure, trajectory

    // check if at least one structure
    const str = paths.some((item) => {
        var fileExt = path.extname(item).substring(1);
        if(settings.structure_extensions.indexOf(fileExt) !== -1) structure = item
        return settings.structure_extensions.indexOf(fileExt) !== -1;
    });

    // check if at least one trajectory
    const trj = paths.some((item) => {
        var fileExt = path.extname(item).substring(1);
        if(settings.trajectory_extensions.indexOf(fileExt) !== -1) trajectory = item
        return settings.trajectory_extensions.indexOf(fileExt) !== -1;
    });

    // if no structure, return error
    if(!str) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Wrong structure format, it must be one of ${settings.structure_extensions.join(', ')}`,
        });
        return false;
    }

    // if no trajectory, return error
    if(!trj) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Wrong trajectory format, it must be one of ${settings.trajectory_extensions.join(', ')}`,
        });
        return false;
    }*/

    //console.log(structure, trajectory)

    console.log(`opening structure ${structure} & trajectory ${trajectory}`)
    
    // send file path (not content for now)
    win.webContents.send('file-open', structure)
    // send file name for putting it into window's title
    win.webContents.send('file-path', path.basename(structure))
    
    shared.isTraj = true
    shared.trajPath = trajectory
    shared.projectStarted = true

    return true
}

module.exports.openProject = (win, extensions) => {
    const option = {
        title: 'Open files',
        message: `Please select .${extensions[0]} file`,
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ],
        //properties: ['openFile', 'multiSelections']
    }

    const paths = dialog.showOpenDialogSync(/*win,*/ option)

    console.log(paths)

    if(paths && paths.length > 0) {
        
        shared.currPath = paths[0]

        return decompressProject(paths[0])

    } else {

        // closing dialog without selecting

        return undefined

        /*return {
            error: true,
            msg: "File not found"
        }*/
        
    }
    
}

// The templates window's "From a file" (main-process/templateImport.js): the template file chosen and opened, or undefined
// when the dialog was closed. Its structure (and trajectory) come after, from the start screen (roadmap item 28).
module.exports.chooseTemplate = (t_extensions) => {
    const paths = dialog.showOpenDialogSync({
        title: 'Open template',
        message: `Please select .${t_extensions[0]} file`,
        filters: [{ name: 'file', extensions: t_extensions }]
    })
    if(!paths || !paths.length) return undefined
    return decompressTemplate(paths[0])
}

// A template's structure file, or its structure and trajectory files (`trajectory`), chosen on this computer:
// { structure, trajectory } or undefined (the dialog closed, or the two files not a structure and a trajectory)
module.exports.chooseTemplateFiles = (trajectory, s_extensions, trj_extensions) => {
    const paths = dialog.showOpenDialogSync({
        title: 'Open files',
        message: trajectory ? 'Please ensure that the trajectory fits with the topology file' : 'Please ensure that the input structure is a proper PDB / CIF file',
        filters: [{ name: 'file', extensions: trajectory ? [...s_extensions, ...trj_extensions] : s_extensions }],
        properties: trajectory ? ['openFile', 'multiSelections'] : ['openFile']
    })
    if(!paths || !paths.length) return undefined
    if(!trajectory) return { structure: paths[0], trajectory: null }
    const checked = checkTrajectoryAndStructure(paths)
    return checked ? { structure: checked.str, trajectory: checked.trj } : undefined
}

// Asks the renderer for the project's data to save it (Home.vue 'get-project-data', then background.js 'save-project'):
// to its file when it has one, else to a file chosen in a dialog. Gives the path asked for, or null when the dialog was
// cancelled (a close waiting for the save then does not happen: background.js saveBeforeClosing).
module.exports.saveProject = async (win, extensions) => {

    let path = shared.projectCreated ? shared.currPath : null
    if(shared.projectCreated && (path === undefined || path === null)) console.log(`current path is null?? what about ${settings.tmpPath}??`)

    if(path === undefined || path === null) {
        const option = {
            title: 'Save file',
            defaultPath: 'project.biomovies',
            filters: [
                {
                    name: 'file',
                    extensions: extensions
                }
            ]
        }
        // if linux, use async dialog (not supported yet)
        if(settings.isLinux) {
            const result = await dialog.showSaveDialog(win, option).catch(err => {
                console.log(err)
                return { canceled: true }
            })
            path = result.canceled ? undefined : result.filePath
        } else {
            path = dialog.showSaveDialogSync(win, option)
        }
    }

    if(path === undefined || path === null || path === '') return null
    win.webContents.send('get-project-data', 'save', path)
    return path

}

// Project > Export Project Contents...: a folder chosen; the renderer sends the project as it is now (Home.vue
// 'get-project-data', 'export'), written there by background.js 'export-project-contents'
module.exports.exportContents = async (win) => {
    const result = await dialog.showOpenDialog(win, {
        title: 'Export Project Contents',
        message: 'Choose a folder: project.json, the structure and the trajectory go in a new folder inside it',
        buttonLabel: 'Export Here',
        properties: ['openDirectory', 'createDirectory']
    }).catch(() => ({ canceled: true }))
    if(result.canceled || !result.filePaths?.length) return
    win.webContents.send('get-project-data', 'export', result.filePaths[0])
}

module.exports.saveProjectAs = (win, extensions) => {

    const option = {
        title: 'Save file',
        defaultPath: 'project.biomovies',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    let path
    // if linux, use async dialog (not supported yet)
    if(settings.isLinux) {
       dialog.showSaveDialog(win, option)
       .then(result => {
          
           path = result.filePath
           if(path !== undefined && !result.canceled) win.webContents.send('get-project-data', 'save-as', path)

       }).catch(err => {
           console.log(err)
       })

   } else {

       path = dialog.showSaveDialogSync(win, option)
       if(path !== undefined) win.webContents.send('get-project-data', 'save-as', path)

   }

}

module.exports.exportTemplate = (win, extensions) => {

    const option = {
        title: 'Save file',
        defaultPath: 'template.tbiomovies',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    let path
    // if linux, use async dialog (not supported yet)
    if(settings.isLinux) {
       dialog.showSaveDialog(win, option)
       .then(result => {
          
           path = result.filePath
           if(path !== undefined && !result.canceled) win.webContents.send('get-template-data', path)

       }).catch(err => {
           console.log(err)
       })

    } else {

        path = dialog.showSaveDialogSync(win, option)
        if(path !== undefined) win.webContents.send('get-template-data', path)

    } 

}

module.exports.saveImage = (win, name, data) => {
    const option = {
        title: 'Save file',
        defaultPath: name,
        filters: [
            {
                name: 'file',
                extensions: ['png']
            }
        ]
    }

    //const path = dialog.showSaveDialogSync(win, option)
    const path = `${__dirname}/../videos/highres/${name}`

    try {
        fs.writeFileSync(path, data)
    } catch(error) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Could not save image: ${error.message}`,
        });
        return
    }

    console.log(`saving ${path}`)
}

const removeFolder = (dir) => {

    try {
        fs.rmSync(dir, { recursive: true, force: true });
    } catch(error) {
        console.error(`could not remove folder ${dir}: ${error.message}`)
    }

}

module.exports.removeTmpFolder = () => {
    if(settings.tmpPath) {
      console.log(`removing tmp folder ${settings.tmpPath}`)
      removeFolder(settings.tmpPath)
      settings.tmpPath = null;
    }
  }

module.exports.getFileStat = (pth) => {
    try {
        return fs.statSync(pth)
    } catch(error) {
        console.error(`could not stat file ${pth}: ${error.message}`)
        return null
    }
}

module.exports.checkDirectory = (dir) => {
    return fs.statSync(dir).isDirectory()
}

const writeFile = (path, data) => {
    if(path) {
        fs.writeFile(path, data, () => {
            console.log(`${path} saved successfully!`)
        });
    }
}

module.exports.saveContent = (fn, extensions) => {

    var pth = path.resolve(getResourceDirectory('public'), fn)
    var fileContent
    try {
        fileContent = fs.readFileSync(pth);
    } catch(error) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Could not read ${fn}: ${error.message}`,
        });
        return
    }

    const option = {
        title: 'Save file',
        defaultPath: fn,
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    dialog.showSaveDialog(shared.mainWindow, option)
        .then(result => {
            
            let rpath = result.filePath
            if(rpath !== undefined && !result.canceled) writeFile(rpath, fileContent)

        }).catch(err => {
            console.log(err)
        })
}