const { dialog, app, Notification } = require('electron')
const fs  = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const settings = require('./settings');
const shared = require('./shared-vars');
const { logToRenderer } = require('./logger')
const { getResourceDirectory } = require('./common')

// Entries of a project/template zip, without the macOS metadata a Finder-made archive carries
// (`__MACOSX/._project.json` and other `._*` AppleDouble files). Matching by "includes" on the raw list picked
// `__MACOSX/._project.json` as the project file as soon as an archive rewrite put it first (adm-zip sorts entries
// when it saves), and the project then failed to open with "Malformed project file".
const projectEntries = (zip) => zip.getEntries()
    .map(item => item.entryName)
    .filter(name => !name.startsWith('__MACOSX/') && !path.basename(name).startsWith('._'))

// the entry whose file name is exactly `name` (any folder), or the first one that contains it (older archives)
const findEntry = (files, name) => files.find(item => path.basename(item) === name) || files.find(item => item.includes(name))

const decompressProject = (pth) => {

    console.log(`opening ${pth} project`)

    const log = {
        msg: 'Opening project',
        filePath: pth
    }
    logToRenderer(log)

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

module.exports.openTemplate = async (win, t_extensions, s_extensions, trj_extensions) => {
    const option = {
        title: 'Open template',
        message: `Please select .${t_extensions[0]} file`,
        filters: [
            {
                name: 'file',
                extensions: t_extensions
            }
        ]
    }

    const paths = dialog.showOpenDialogSync(/*win,*/ option)

    //console.log(paths)

    if(paths && paths.length > 0) {

        const status = decompressTemplate(paths[0])

        if(status.error) return status

        const trj = 'trajectory' in status.files.json

        if(!status.error) {

            await dialog.showMessageBox({
                'type': 'info',
                'title': 'Structure',
                'message': trj ? 
                            'Please choose the structure and the trajectory to load with the selected template.\n\nBe aware that, if the new trajectory has a number of frames different than the original one with which the template was created, this may result in some issues.' : 
                            'Please choose the structure to load with the selected template.',
                'buttons': [
                    'Ok'
                ]
              })

            // TODO WITH TRAJECTORIES????
            const option2 = {
                title: 'Open files',
                message: trj ? 'Please ensure that the trajectory fits with the topology file' : 'Please ensure that the input structure is a proper PDB / CIF file',
                filters: [
                    {
                        name: 'file',
                        extensions: trj ? [...s_extensions, ...trj_extensions] : s_extensions
                    }
                ],
                properties: trj ? ['openFile', 'multiSelections'] : ['openFile']
            }
        
            const paths2 = dialog.showOpenDialogSync(option2)

            if(paths2 && paths2.length > 0) {

                if(!trj) {

                    status.files.structure = paths2[0];
                    status.files.json.structure = paths2[0].replace(/^.*[\\/]/, '');

                } else {
                    const obj_chk = checkTrajectoryAndStructure(paths2)

                    if(!obj_chk) {
                        console.log(`removing tmp folder ${settings.tmpPath}`)
                        try {
                            fs.rmSync(settings.tmpPath, { recursive: true, force: true });
                        } catch(error) {
                            console.error(`could not remove folder ${settings.tmpPath}: ${error.message}`)
                        }
                        settings.tmpPath = null;
                        return undefined;
                    }

                    const structure = obj_chk.str
                    const trajectory = obj_chk.trj

                    console.log(`opening structure ${structure} & trajectory ${trajectory}`)

                    status.files.structure = structure;
                    status.files.trajectory = trajectory;
                    status.files.json.structure = structure.replace(/^.*[\\/]/, '');
                    status.files.json.trajectory = trajectory.replace(/^.*[\\/]/, '');
    
                    shared.isTraj = true
                    shared.trajPath = trajectory

                } 

                return status;

            } else {

                // closing dialog without selecting structure / trajectory
                console.log(`removing tmp folder ${settings.tmpPath}`)
                try {
                    fs.rmSync(settings.tmpPath, { recursive: true, force: true });
                } catch(error) {
                    console.error(`could not remove folder ${settings.tmpPath}: ${error.message}`)
                }
                settings.tmpPath = null;
        
                dialog.showMessageBox({
                    title: 'Warning',
                    buttons: ['Ok'],
                    type: 'warning',
                    message: trj ? 'In order to complete the process of inporting a template, you must select a structure and a trajectory after selecting the template file.' : 'In order to complete the process of inporting a template, you must select a structure after selecting the template file.',
                });

                return undefined;
                
            }

        } else return status;

    } else {

        // closing dialog without selecting

        return undefined;

        /*return {
            error: true,
            msg: "File not found"
        }*/
        
    }
    
}

module.exports.saveProject = (win, extensions) => {

    // if project saved, save automatically
    if(shared.projectCreated) {

        console.log(`current path: ${shared.currPath}`)

        if(shared.currPath === null) console.log(`current path is null?? what about ${settings.tmpPath}??`)

        if(shared.currPath !== undefined && shared.currPath !== null) win.webContents.send('get-project-data', 'save', shared.currPath)
        else {
            // something weird happened??? open dialog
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
                    if(path !== undefined && !result.canceled) win.webContents.send('get-project-data', 'save', path)

                }).catch(err => {
                    console.log(err)
                })

            } else {

                path = dialog.showSaveDialogSync(win, option)
                if(path !== undefined) win.webContents.send('get-project-data', 'save', path)
            
            }

        }


    } else {
        // else, open dialog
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
                if(path !== undefined && !result.canceled) win.webContents.send('get-project-data', 'save', path)

            }).catch(err => {
                console.log(err)
            })

        } else {
    
            path = dialog.showSaveDialogSync(win, option)
            if(path !== undefined) win.webContents.send('get-project-data', 'save', path)

        }
    }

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

module.exports.saveImageHD = async (win, name, hdPth, data) => {

    try {
        fs.writeFileSync(hdPth, Buffer.from(data))
    } catch(error) {
        dialog.showMessageBox({
            title: 'Error',
            buttons: ['Ok'],
            type: 'error',
            message: `Could not save HD image: ${error.message}`,
        });
        return
    }

    console.log(`saving HD ${hdPth}`)
}

const writeVideo = (path, data) => {
    if (path) {
        fs.writeFile(path, data, () => {
           
            const options = {
                title: 'Video succesfully saved',
                body: `Your video has been saved in ${path}`,
                silent: false,
                timeoutType: 'never'
            }
            new Notification(options).show()

            console.log('video saved successfully!')
        });
      }
    
    console.log(`saving ${path}`)

    shared.videowin.closable = true
}


module.exports.saveVideo = (win, data) => {
    const option = {
        title: 'Save video',
        defaultPath: 'video.mp4',
        filters: [
            {
                name: 'video',
                extensions: ['mp4']
            }
        ]
    }

    //console.log(data)

    let path
    // if linux, use async dialog (not supported yet)
    if(settings.isLinux) {
        dialog.showSaveDialog(win, option)
        .then(result => {

            path = result.filePath
            if(path !== undefined && !result.canceled) writeVideo(path, data)
            shared.videowin.webContents.send('video-recording-finished');

        }).catch(err => {
            console.log(err)
            shared.videowin.webContents.send('video-recording-finished');
        })

    } else {

        path = dialog.showSaveDialogSync(win, option)
        writeVideo(path, data)
        shared.videowin.webContents.send('video-recording-finished');

    }

    //fs.writeFileSync(path, data)

    /*if (path) {
        fs.writeFile(path, data, () => {

            const options = {
                title: 'Video succesfully saved',
                body: `Your video has been saved in ${path}`,
                silent: false,
                timeoutType: 'never'
            }
            new Notification(options).show()

            console.log('video saved successfully!')
        });
      }

    console.log(`saving ${path}`)

    shared.videowin.closable = true*/
}

const writeGIF = (path, data) => {
    if (path) {
        fs.writeFile(path, data, () => {
           
            const options = {
                title: 'GIF succesfully saved',
                body: `Your animated GIF has been saved in ${path}`,
                silent: false,
                timeoutType: 'never'
            }
            new Notification(options).show()

            console.log('GIF saved successfully!')
        });
      }
    
    console.log(`saving ${path}`)

    shared.videowin.closable = true
}
        

module.exports.saveGIF = (win, data) => {
    const option = {
        title: 'Save GIF',
        defaultPath: 'animation.gif',
        filters: [
            {
                name: 'animation',
                extensions: ['gif']
            }
        ]
    }

    //console.log(data)

    let path
    // if linux, use async dialog (not supported yet)
    if(settings.isLinux) {
        dialog.showSaveDialog(win, option)
        .then(result => {

            path = result.filePath
            if(path !== undefined && !result.canceled) writeGIF(path, data)
            shared.videowin.webContents.send('video-recording-finished');

        }).catch(err => {
            console.log(err)
            shared.videowin.webContents.send('video-recording-finished');
        })

    } else {

        path = dialog.showSaveDialogSync(win, option)
        writeGIF(path, data)
        shared.videowin.webContents.send('video-recording-finished');

    }

    //fs.writeFileSync(path, data)
    
    /*if (path) {
        fs.writeFile(path, data, () => {
           
            const options = {
                title: 'GIF succesfully saved',
                body: `Your animated GIF has been saved in ${path}`,
                silent: false,
                timeoutType: 'never'
            }
            new Notification(options).show()

            console.log('GIF saved successfully!')
        });
      }
    
    console.log(`saving ${path}`)

    shared.videowin.closable = true*/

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

module.exports.createHDFolder = async (dir) => {

    /*const folder = isProject ? dir : app.getPath("temp")

    console.log(folder, app.getPath("temp"))*/

    const hd_folder = `HD.${(Math.random()*100).toString(36)}`
    const tmp_path = path.join(dir, hd_folder)
    fs.mkdir(tmp_path, (err) => {
        if (err) {
            return {
                error: true,
                msg: err.message
            }
        } 
    });

    return tmp_path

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

module.exports.createArrayOfImages = async(dir) => {
    const files = await fs.promises.readdir(dir)
    // make sure to get only the image files
    const regex = new RegExp('new\-image\-[0-9]+\.png', 'g');
    const imageFiles = files.filter(item => item.match(regex));
    
    // order by name taking into account that the numbers have no leading zeros
    imageFiles.sort((a, b) => a.localeCompare(b, undefined, {
      numeric: true,
      sensitivity: 'base'
    }))
    //console.log(imageFiles)

    const arrayOfImages = []
    for (const item of imageFiles) {
      try {
        arrayOfImages.push(fs.readFileSync(path.join(dir, item)))
      } catch(error) {
        throw new Error(`Could not read frame ${item}: ${error.message}`)
      }
    }

    // IDK why, but I generate the 1st image duplicated, so remove it
    arrayOfImages.shift()

    return arrayOfImages
}

module.exports.openFolder = (win) => {
    const option = {
        title: 'Open folder',
        /*filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ],*/
        properties: ['openDirectory']
    }

    const paths = dialog.showOpenDialogSync(/*win,*/ option)

    if(paths && paths.length > 0) {

        return paths[0]

    } else {

        // closing dialog without selecting
        return undefined
        
    }
    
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