const { dialog, app, Notification } = require('electron')
const fs  = require('fs');
const path = require('path');
const shared = require('./shared-vars')

module.exports.openFileContent = (pth, win) => {
    console.log(`getting ${pth} content`)

    const content = fs.readFileSync(pth).toString()
    //win.webContents.send('file-content', content)

    return content
}

module.exports.openTrajectoryContent = (pth) => {
    console.log(`getting ${pth} trajectory`)

    const content = fs.readFileSync(pth)
    //win.webContents.send('file-content', content)

    return content
}

module.exports.openSingleFile = (win, extensions) => {
    const option = {
        title: 'Open file',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    const paths = dialog.showOpenDialogSync(win, option)

    if(paths && paths.length > 0) {
        console.log(`opening ${paths[0]}`)

        //const content = fs.readFileSync(paths[0]).toString()
        
        // send file path (not content for now)
        //win.webContents.send('file-open', content, paths[0])
        win.webContents.send('file-open', /*content,*/ paths[0])
        // send file name for putting it into window's title
        win.webContents.send('file-path', path.basename(paths[0]))

        shared.projectStarted = true

        app.addRecentDocument(paths[0])

        return paths
    } else {

        return undefined
        
    }

    
}

// ***************************
// ***************************
// TODO: MODIFY WHEN USING pdb AND biomovies FILES
// ***************************
// ***************************
module.exports.openRecentFile = (win, pth) => {
    console.log(`opening recent ${pth}`)

    //const content = fs.readFileSync(paths[0]).toString()
    
    // send file path (not content for now)
    //win.webContents.send('file-open', content, paths[0])
        
    win.webContents.send('file-open', /*content,*/ pth)
    // send file name for putting it into window's title
    win.webContents.send('file-path', path.basename(pth))

    // si no existeix win, crear una nova funestra!?!?!?!

    shared.projectStarted = true

    return pth
    
}

module.exports.openTrajectoryFiles = (win, extensions) => {
    const option = {
        title: 'Open files',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    const paths = dialog.showOpenDialogSync(win, option)

    console.log(paths)

    // control that paths.length == 2, otherwise, send error
    // if paths.length == 2, control that one is a pdb and the other one of extensions. otherwise, send error

    /*if(paths && paths.length > 0) {
        console.log(`opening ${paths[0]}`)

        //const content = fs.readFileSync(paths[0]).toString()
        
        // send file path (not content for now)
        //win.webContents.send('file-open', content, paths[0])
        win.webContents.send('file-open', paths[0])
        // send file name for putting it into window's title
        win.webContents.send('file-path', path.basename(paths[0]))

        shared.projectStarted = true
    }*/

    return paths
}

module.exports.openProject = (win, extensions) => {
    const option = {
        title: 'Open files',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ],
        properties: ['openFile', 'multiSelections']
    }

    const paths = dialog.showOpenDialogSync(win, option)

    console.log(paths)

    return paths;
    
}

module.exports.saveProject = (win, extensions) => {

    // if project saved, save automatically
    if(shared.projectCreated) {

        win.webContents.send('get-project-data', 'save', shared.currPath)

    } else {
        // else, open dialog
        const option = {
            title: 'Save file',
            filters: [
                {
                    name: 'file',
                    extensions: extensions
                }
            ]
        }
    
        const path = dialog.showSaveDialogSync(win, option)
        
        win.webContents.send('get-project-data', 'save', path)

    }

}

module.exports.saveProjectAs = (win, extensions) => {

    const option = {
        title: 'Save file',
        filters: [
            {
                name: 'file',
                extensions: extensions
            }
        ]
    }

    const path = dialog.showSaveDialogSync(win, option)
    
    win.webContents.send('get-project-data', 'save-as', path)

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

    fs.writeFileSync(path, data)

    console.log(`saving ${path}`)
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

    const path = dialog.showSaveDialogSync(win, option)

    //fs.writeFileSync(path, data)
    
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
}