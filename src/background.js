import { app, BrowserWindow, ipcMain, Menu, Notification, dialog, globalShortcut, shell } from 'electron'
import unhandled from 'electron-unhandled';
import { openNewGitHubIssue, debugInfo } from 'electron-util';
//import sharedVars from '../main-process/shared-vars';
const isDevelopment = process.env.NODE_ENV !== 'production'

const path = require('path');
const AdmZip = require('adm-zip');

//const path = require('path')
const settings = require('../main-process/settings')
const { menu_init, template_in } = require('../main-process/menu')
const shared = require('../main-process/shared-vars')
const { getVideoSources } = require('../main-process/render')
const { openSingleFile, openRecentFile, openTrajectoryFiles, openProject, /*decompressProject,*/ openFolder,
        openFileContent, openTrajectoryContent, createHDFolder, saveImage, 
        saveImageHD, saveVideo, saveGIF, /*checkDirectory,*/ createArrayOfImages, saveProject, openTemplate, getFileStat, removeTmpFolder } = require('../main-process/fs-module')
const { openMainWindow, resizeWindow, onWindowClose, onNewWindow } = require('../main-process/windows-module')
const { loadRoute } = require('../main-process/routing')
const { checkVersion, getResourceDirectory } = require('../main-process/common');
const { addRecent, getRecent } = require('../main-process/recent');
const { downloadPdbe } = require('../main-process/pdbe');
const { getMdpositInfo, downloadMdposit, cancelMdposit, isMdpositBusy } = require('../main-process/mdposit');
const fs = require('fs');

const sweepOldDownloads = () => {
  const tmp = app.getPath('temp')
  const limit = Date.now() - 2 * 24 * 3600 * 1000
  try {
    for(const name of fs.readdirSync(tmp)) {
      if(!/^biomovies-(pdbe|mdposit)-/.test(name)) continue
      const dir = path.join(tmp, name)
      try {
        if(fs.statSync(dir).mtimeMs < limit) fs.rmSync(dir, { recursive: true, force: true })
      } catch (e) { /* in use or already gone */ }
    }
  } catch (e) {
    console.error(`could not sweep old downloads: ${e.message}`)
  }
}
const { logToRenderer } = require('../main-process/logger');
const { checkReleases } = require('../main-process/updates');
const { name, version, contributors, copyright, versionName, website } = require('../package.json')
/*const isMac = process.platform === 'darwin';
const isLinux = process.platform === 'linux';
const isWindows = process.platform === 'win32';*/

process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = true;
process.setMaxListeners(0);

unhandled({
  logger: () => {
      console.error('throwing error');
  },
  showDialog: true,
  reportButton: (error) => {
    const repo = settings.repo.split('/')
    openNewGitHubIssue({
      user: repo[3],
      repo: repo[4],
      body: `\`\`\`\n${error.stack}\n\`\`\`\n\n---\n\n${debugInfo()}`
    });
  }
});

let win = null
//let allowDialogConfirmation = false

const createWindow = async () => {
  // Create the browser window.
  win = openMainWindow()

  // load routing
  await loadRoute(win, '')

  shared.mainWindow = win;

  return win;

}

// opens all the frontend links with target="_blank" in a browser, and asks before closing a window with a project;
// registered once per window
// Export pipeline (useExport.js): `shared.exporting` follows the renderer's 'export-busy'; these resolve when it ends
let exportIdleResolvers = []
const waitExportIdle = (timeoutMs) => new Promise((resolve) => {
  if(!shared.exporting) return resolve()
  exportIdleResolvers.push(resolve)
  setTimeout(resolve, timeoutMs)
})

// Quitting or closing the window while a video is being made: ask first. Keep making it -> the quit (Cmd+Q sets
// settings.quitting in before-quit) is called off; stop -> the export is cancelled (it ends after the frame being
// drawn) and the window is closed again, which goes on with the usual "save the project?" flow.
let confirmingExportClose = false
const confirmCloseDuringExport = async (wndw) => {
  // a second Cmd+Q / close while the question is on screen
  if(confirmingExportClose) return
  confirmingExportClose = true
  const quitting = settings.quitting
  const { response } = await dialog.showMessageBox(wndw, {
    type: 'warning',
    title: 'Confirmation',
    message: quitting ? 'A video is being made. Quit anyway?' : 'A video is being made. Close the window anyway?',
    detail: 'The video will be lost.',
    buttons: ['Keep making it', quitting ? 'Stop and quit' : 'Stop and close'],
    defaultId: 0,
    cancelId: 0
  })
  confirmingExportClose = false
  if(response === 0) {
    settings.quitting = false
    return
  }
  if(!wndw.isDestroyed()) wndw.webContents.send('export-cancel')
  await waitExportIdle(15000)
  shared.exporting = false
  if(!wndw.isDestroyed()) wndw.close()
}

const setMainWindowHandlers = (wndw) => {
      if(wndw.__biomoviesHandlers) return
      wndw.__biomoviesHandlers = true

      wndw.webContents.setWindowOpenHandler(({ url }) => {
        onNewWindow(url)
        return { action: 'deny' }
      });

      wndw.on('close', async (e) => {

        if(shared.exporting) {
          e.preventDefault()
          await confirmCloseDuringExport(wndw)
          return
        }

        if(!shared.projectStarted && !shared.projectCreated) {
          return false;
        }

        console.log("window.close (main window)")
        await onWindowClose(e, wndw)
      })
}

// the main window, created again (start screen) if it was closed while the app stayed alive (macOS): opening a
// project from the dock / "Open Recent" menu with no window threw "Object has been destroyed"
const ensureMainWindow = async () => {
      let wndw = shared.mainWindow
      if(wndw && !wndw.isDestroyed()) return wndw

      // the start screen must be listening before 'file-open' is sent: Home.vue says so when it is mounted (a fixed
      // wait was not enough with the dev server, which loads the page much more slowly)
      const ready = new Promise((resolve) => {
        const timer = setTimeout(() => { ipcMain.removeListener('start-screen-ready', onReady); resolve() }, 15000)
        const onReady = () => { clearTimeout(timer); resolve() }
        ipcMain.once('start-screen-ready', onReady)
      })
      wndw = await createWindow()
      setMainWindowHandlers(wndw)
      checkReleases(wndw)
      await ready
      return wndw
}

// the start-screen menu (main-process/menu.js) needs it too, and cannot import this file
shared.ensureMainWindow = ensureMainWindow

const openDirectProject = async(filePath) => {

      let sleep = ms => new Promise(r => setTimeout(r, ms) )
      if(!settings.isMac) await sleep(500)

      const wndw = await ensureMainWindow()
      setMainWindowHandlers(wndw)

      openProjectFile(wndw, filePath)
}

// opens a .biomovies project (or a structure file) from a path: double click / drag on the icon, the OS "Open
// recent" menu, and the start screen's recent projects (Home.vue). Returns false if it could not be opened.
const openProjectFile = (wndw, filePath) => {
      // an MDposit download is preparing a new project (Open Recent, a file opened from the Finder / dock)
      if(isMdpositBusy()) {
        dialog.showMessageBox({ title: 'Download in progress', buttons: ['Ok'], type: 'info', message: 'An MDposit download is in progress. Please wait until it finishes, or cancel it.' })
        return false
      }
      const status = openRecentFile(wndw, filePath);
      if(status.error) {
        console.log(`Error: ${status.msg}`)
        dialog.showErrorBox('Error',`Error: ${status.msg}` )
        return false

      } else {

        const log = {
          msg: 'Opening recent',
          filePath: status.tmp_path
        }
        logToRenderer(log)

        console.log(`open ${status.tmp_path}`)

        const fileExt = path.extname(filePath).substring(1);
        if(settings.project_extensions.indexOf(fileExt) !== -1 && !checkVersion(status.files.json.version)) {
          removeTmpFolder()
          return false;
        }

        // send structure file path and json object
        wndw.webContents.send('file-open', status.files.structure, status.files.json)
        // send file name for putting it into window's title
        wndw.webContents.send('file-path', path.basename(status.path))

        shared.projectStarted = true
        if(fileExt === name) addRecent(filePath)

        resizeWindow(wndw, 1)

        return true
      }
}

const controlOpenDirect = (event, filePath) => {

  if(app.isReady()) {

    if(!shared.projectStarted) {

      event.preventDefault();

      const fileExt = path.extname(filePath).substring(1);
      if(fileExt === name) openDirectProject(filePath);
      else {
        console.log(filePath, fileExt)
        dialog.showMessageBox({
          title: 'Warning',
          buttons: ['Ok'],
          type: 'warning',
          message: fileExt === `t${name}` ? `For opening a template, please click the "Import template" button` : `Incorrect extension, please try with a .${name} file.`,
        });
      }

    } else {
      dialog.showMessageBox({
          title: 'Warning',
          buttons: ['Ok'],
          type: 'warning',
          message: 'Before creating a new project, please save and close the current one.',
      });
    }

  } else {

    shared.openPath = filePath

  }

} 

// when double clicking a .biomovies, dragging a pdb / biomovies to the icon or clicking in open recent
app.on('open-file', async (event, filePath) => {

  controlOpenDirect(event, filePath)

  /*if(app.isReady()) {

    if(!shared.projectStarted) {

      event.preventDefault();

      const fileExt = path.extname(filePath).substring(1);
      if(fileExt === name) openDirectProject(filePath);
      else {
        dialog.showMessageBox({
          title: 'Warning',
          buttons: ['Ok'],
          type: 'warning',
          message: fileExt === `t${name}` ? `For opening a template, please click the "Import template" button` : `Incorrect extension, please try with a .${name} file.`,
        });
      }

    } else {

      dialog.showMessageBox({
          title: 'Warning',
          buttons: ['Ok'],
          type: 'warning',
          message: 'Before creating a new project, please save and close the current one.',
      });

    }

  } else {

    shared.openPath = filePath

  }*/

});

// Quit when all windows are closed.
app.on('window-all-closed', () => {
  // On macOS it is common for applications and their menu bar
  // to stay active until the user quits explicitly with Cmd + Q

  // the app stays alive on macOS with no window: back to the start-screen menu, otherwise the project menu of the
  // window just closed stays (and is still there when the dock icon opens a new window on the start screen)
  Menu.setApplicationMenu(menu_init)

  // DISABLE BECAUSE OF RECENTS BUG IN DOCK MENU (??)
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', async () => {
  // On macOS it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    /*win = */await createWindow()

    checkReleases(win)

    setMainWindowHandlers(win)
  }
})

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on('ready', async (event) => {

  // downloads (New project from PDB code / MDposit) left behind by a crash or a forced quit: they are normally removed
  // when their project is closed (removeTmpFolder); only folders two days old, in case another instance is using one
  sweepOldDownloads()

  // global shortcuts (out of menu) for changing trajectory range via keyboard
  globalShortcut.register('CommandOrControl+Alt+1', () => {
    if(shared.projectStarted) win.webContents.send('traj-range', 'i', -1)
  })
  globalShortcut.register('CommandOrControl+Alt+2', () => {
    if(shared.projectStarted) win.webContents.send('traj-range', 'i', 1)
  })
  globalShortcut.register('CommandOrControl+Alt+3', () => {
    if(shared.projectStarted) win.webContents.send('traj-range', 'e', -1)
  })
  globalShortcut.register('CommandOrControl+Alt+4', () => {
    if(shared.projectStarted) win.webContents.send('traj-range', 'e', 1)
  })

  // set menu here or the open recent is disabled
  Menu.setApplicationMenu(menu_init)

  if (isDevelopment && !process.env.IS_TEST) {
    // Install Vue Devtools (imported lazily so it can't crash startup by
    // touching `app` before it's ready, as electron-devtools-installer 3.2.0 did)
    try {
      const { default: installExtension, VUEJS3_DEVTOOLS } = require('electron-devtools-installer')
      await installExtension(VUEJS3_DEVTOOLS)
    } catch (e) {
      console.error('Vue Devtools failed to install:', e.toString())
    }
  }

  createWindow()

  // the code below is for opening a file from the command line (double click, drag and drop, etc.)
  // same as app.on('open-file', (event, filePath) => { ... }) but for linux and windows
  if (!settings.isMac && process.env.DEBUG !== 'true' && process.argv.length >= 2) { // or electron.remote.process.argv
    let filePath = process.argv[1];

    controlOpenDirect(event, filePath);    

    //console.log(filePath);

    /*if(app.isReady()) {

      if(!shared.projectStarted) {

        event.preventDefault();

        const fileExt = path.extname(filePath).substring(1);
        if(fileExt === name) openDirectProject(filePath);
        else {
          console.log(filePath, fileExt)
          dialog.showMessageBox({
            title: 'Warning',
            buttons: ['Ok'],
            type: 'warning',
            message: fileExt === `t${name}` ? `For opening a template, please click the "Import template" button` : `Incorrect extension, please try with a .${name} file.`,
          });
        }

      } else {
        dialog.showMessageBox({
            title: 'Warning',
            buttons: ['Ok'],
            type: 'warning',
            message: 'Before creating a new project, please save and close the current one.',
        });
      }
 
    } else {
 
      shared.openPath = filePath
 
    }*/

  }

  // check for new releases
  checkReleases(win);

  //************** */
  //************** */
  //************** */
  // win.webContents.openDevTools()
  //************** */
  //************** */
  //************** */

  if(shared.openPath) {

    const fileExt = path.extname(shared.openPath).substring(1);
    if(fileExt !== name) {
      dialog.showMessageBox({
        title: 'Warning',
        buttons: ['Ok'],
        type: 'warning',
        message: fileExt === `t${name}` ? `For opening a template, please click the "Import template" button` : `Incorrect extension, please try with a .${name} file.`,
      });
    } else {

      const log = {
        msg: 'Opening file directly!!',
        filePath: shared.openPath
      }
      setTimeout(() => logToRenderer(log), 500);
      setTimeout(() => openDirectProject(shared.openPath), 500);

    }
  }

  // open notification on the background (not necessarily sending an order from the renderer)
  ipcMain.on('notification', (event, options) => {
    new Notification(options).show()
  })

  // open new pdb from home button
  ipcMain.on('new-project', (event) => {
    console.log("create new project")
    const win = shared.mainWindow
    const path = openSingleFile(win, settings.structure_extensions)
    if(path !== undefined) resizeWindow(win, 1)
  })

  // new project from a PDB code (start screen): download from the PDBe, then open it like 'new-project'
  ipcMain.handle('new-project-pdbe', async (event, id) => {
    if(shared.projectStarted) return { error: 'Before creating a new project, please save and close the current one.' }
    if(isMdpositBusy()) return { error: 'An MDposit download is in progress.' }
    const result = await downloadPdbe(id)
    if(result.error) return result
    const win = shared.mainWindow
    win.webContents.send('file-open', result.path)
    win.webContents.send('file-path', result.name)
    shared.projectStarted = true
    resizeWindow(win, 1)
    return { ok: true }
  })

  // MDposit (main-process/mdposit.js; the form is src/components/common/MdpositForm.vue): look up a simulation
  ipcMain.handle('mdposit-info', (event, accession) => getMdpositInfo(accession))
  // download progress goes back to the window that asked ('mdposit-progress'); Cancel stops it
  ipcMain.on('mdposit-cancel', () => cancelMdposit())
  const mdpositProgress = (event) => (progress) => { if(!event.sender.isDestroyed()) event.sender.send('mdposit-progress', progress) }
  // MDposit answers a selection that matches no atoms with the whole system: ask before downloading its trajectory
  const confirmWholeSystem = async (atoms) => {
    const { response } = await dialog.showMessageBox(shared.mainWindow, {
      type: 'warning',
      title: 'MDposit selection',
      buttons: ['Continue with all atoms', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message: `The selection gave back the whole system (${atoms.toLocaleString('en-US')} atoms).`,
      detail: 'MDposit does this when a selection matches no atoms, or is not valid. If the selection was meant to keep only part of the system, please cancel and check it (NGL selection syntax).'
    })
    return response === 0
  }
  // new project from MDposit: structure + trajectory with the same selection, opened like "New project with trajectory"
  ipcMain.handle('mdposit-new-project', async (event, request) => {
    if(shared.projectStarted) return { error: 'Before creating a new project, please save and close the current one.' }
    const result = await downloadMdposit({ ...request, withStructure: true }, mdpositProgress(event), confirmWholeSystem)
    if(result.error || result.cancelled) return result
    // the project may have been started some other way during the download
    if(shared.projectStarted) return { error: 'Another project was opened during the download.' }
    const win = shared.mainWindow
    shared.isTraj = true
    shared.trajPath = result.trajectory.path
    shared.projectStarted = true
    win.webContents.send('file-open', result.structure.path)
    win.webContents.send('file-path', result.structure.name)
    resizeWindow(win, 1)
    return { ok: true }
  })
  // trajectory from MDposit for the open project: attached like Project > Load Trajectory (menu.js), and the answer
  // ('trajectory-attached', below) resets the state if the trajectory does not fit the structure
  ipcMain.handle('mdposit-load-trajectory', async (event, request) => {
    if(!shared.projectStarted) return { error: 'There is no open project.' }
    if(shared.isTraj) return { error: 'This project already has a trajectory.' }
    const result = await downloadMdposit({ ...request, withStructure: false }, mdpositProgress(event))
    if(result.error || result.cancelled) return result
    if(!shared.projectStarted || shared.isTraj) return { error: 'The project changed during the download.' }
    shared.isTraj = true
    shared.trajPath = result.trajectory.path
    shared.mainWindow.webContents.send('attach-trajectory', result.trajectory.path)
    return { ok: true }
  })

  // mock 'new-project' for test purpose
  ipcMain.on('new-project-test', (event, filePath) => {
    const win = shared.mainWindow
    // send file path (not content for now)
    win.webContents.send('file-open', filePath)
    // send file name for putting it into window's title
    win.webContents.send('file-path', path.basename(filePath))
    shared.projectStarted = true
    resizeWindow(win, 1)
  })

  // open new pdb + traj from home button
  ipcMain.on('new-project-traj', (event) => {
    console.log("create new project with trajectory")
    const win = shared.mainWindow
    const status = openTrajectoryFiles(win, [...settings.structure_extensions, ...settings.trajectory_extensions])
    if(status) resizeWindow(win, 1)
  })

  // mock 'new-project-traj' for test purpose
  ipcMain.on('new-project-traj-test', (event, filePath, trajPath) => {
    const win = shared.mainWindow
    // send file path (not content for now)
    win.webContents.send('file-open', filePath)
    // send file name for putting it into window's title
    win.webContents.send('file-path', path.basename(filePath))
    shared.projectStarted = true
    shared.isTraj = true
    shared.trajPath = trajPath
    resizeWindow(win, 1)
  })

  // start screen (Home.vue): recent projects, and opening one of them
  ipcMain.handle('get-recent', () => getRecent())
  ipcMain.on('open-recent', (event, filePath) => {
    if(shared.projectStarted) return
    openProjectFile(shared.mainWindow, filePath)
  })

  // open existing project
  ipcMain.on('open-project', (event/*, message*/) => {
    
    const win = shared.mainWindow
    const status = openProject(win, settings.project_extensions)

    if(status) {

      if(status.error) {
      
        console.log(`Error: ${status.msg}`)
        dialog.showErrorBox('Error',`Error: ${status.msg}` )
  
      } else {

        console.log(`open project from ${status.tmp_path}`)

        if(!checkVersion(status.files.json.version)) {
          removeTmpFolder()
          return false;
        }

        // send structure file path and json object
        win.webContents.send('file-open', status.files.structure, /*status.files.trajectory,*/ status.files.json)
        // send file name for putting it into window's title
        win.webContents.send('file-path', path.basename(status.path))

        shared.projectStarted = true
        shared.projectCreated = true

        addRecent(status.path)

        resizeWindow(win, 1)
      
      }

    }

  })

  // mock 'open-project' for test purpose
  ipcMain.on('open-project-test', (event, filePath, structure, json) => {
    //const status = decompressProject(filePath)
    const win = shared.mainWindow
    // send structure file path and json object
    win.webContents.send('file-open', structure, /*null,*/ json)
    // send file name for putting it into window's title
    win.webContents.send('file-path', path.basename(filePath))
    shared.projectStarted = true
    shared.projectCreated = true
    resizeWindow(win, 1)
  })

  // open existing project
  ipcMain.on('import-template', async (event/*, message*/) => {
  
    console.log("import template")
    const win = shared.mainWindow
    const status = await openTemplate(win, settings.template_extensions, settings.structure_extensions, settings.trajectory_extensions)

    if(status !== undefined) {

        if(status.error) {
            console.log(`Error: ${status.msg}`)
            dialog.showErrorBox('Error',`Error: ${status.msg}` )

        } else {

            console.log(`open template from ${status.tmp_path}`)

            if(!checkVersion(status.files.json.version)) {
                removeTmpFolder()
                return false;
            }

            // send structure file path and json object
            win.webContents.send('file-open', status.files.structure, status.files.json, true)
            // send file name for putting it into window's title
            win.webContents.send('file-path', path.basename(status.path))

            shared.projectStarted = true
            //shared.projectCreated = true

            //app.addRecentDocument(status.path)

            resizeWindow(win, 1)

        }
    }

  })

  // mock 'import-template' for test purpose
  ipcMain.on('import-template-test', (event, filePath, structure, json) => {
    //const status = decompressProject(filePath)
    const win = shared.mainWindow
    // send structure file path and json object
    win.webContents.send('file-open', structure, /*null,*/ json)
    // send file name for putting it into window's title
    win.webContents.send('file-path', path.basename(filePath))
    shared.projectStarted = true
    //shared.projectCreated = true
    resizeWindow(win, 1)
  })

  // get pdb content
  ipcMain.handle('file-content', (event, pth) => {
    console.log(`getting content of the file ${pth}`)
    const content = openFileContent(pth/*, win*/)
    return content
  })

  // get trajectory content
  ipcMain.handle('traj-content', (event) => {
    console.log(`getting content of the trajectory ${shared.trajPath}`)
    const extension = path.extname(shared.trajPath).substring(1)
    const content = openTrajectoryContent(shared.trajPath)
    return {
      extension: settings.trajectory_equivalences[extension],
      content: content
    }
  })

  // Molstar migration dev tooling only (see molstar-migration plan, Phase 6) --
  // reads an arbitrary binary file by path, unlike 'file-content' which .toString()s
  // its result and would corrupt binary trajectory formats (xtc/dcd/etc). Reuses
  // openTrajectoryContent, which already reads raw bytes with no .toString().
  ipcMain.handle('molstar-dev-read-binary-file', (event, pth) => {
    return openTrajectoryContent(pth)
  })

  // *************
  // *************
  // save screenshot (PROVISIONAL)
  ipcMain.on('image-save', (event, obj) => {

    //console.log(obj)

    const pth = obj.path
    const buffer = obj.buffer

    //const win = shared.mainWindow
    saveImage(win, pth, buffer)
  })
  // *************
  // *************

  // ask the main window for the timeline length
  ipcMain.on('ask-timeline-length', async(event) => {
    //win.webContents.send('query-timeline-lenght');
    try {
      win.webContents.send('query-timeline-lenght');
    } catch(e) {
      settings.newWin.webContents.send('query-timeline-lenght');
    }
  })

  // send the timeline length to the videowin
  ipcMain.on('answer-timeline-length', async(event, length) => {
    shared.videowin.webContents.send('get-timeline-lenght', length);
  })

  // save video
  ipcMain.on('progress-video', async(event, progress) => {
    // send progress to videowin
    if(shared.videowin) shared.videowin.webContents.send('progress-video', progress);
  })

  // save video
  ipcMain.on('video-save', async(event, obj) => {
        
    //const win = shared.mainWindow
    
    // if videowin has been closed before, do nothing!
    if(!shared.videowin) {
      dialog.showMessageBox({
        title: 'Error',
        buttons: ['Ok'],
        type: 'error',
        message: 'Closing the record movie window during the rendering process may cause a fatal error to the application.',
      });

      return false;
    }

    const buffer = obj.data
    const type = obj.type

    if(type === 'low' || type === 'hd') saveVideo(win, buffer)
    else if(type === 'gif') saveGIF(win, buffer)

  })

  // export pipeline (src/modules/videos/useExport.js, ModalExport.vue): saves the video/GIF made in the renderer;
  // returns the path, or null when the dialog was cancelled. Default name: the project's.
  ipcMain.handle('export-save', async(event, obj) => {
    const ext = obj.extension === 'gif' ? 'gif' : 'mp4'
    const base = shared.currPath ? path.basename(shared.currPath, path.extname(shared.currPath)) : 'movie'
    const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: ext === 'gif' ? 'Save GIF' : 'Save video',
      defaultPath: `${base}.${ext}`,
      filters: [{ name: ext === 'gif' ? 'Animated GIF' : 'MP4 video', extensions: [ext] }]
    })
    if(canceled || !filePath) return null
    await fs.promises.writeFile(filePath, Buffer.from(obj.data))
    return filePath
  })

  ipcMain.on('export-show-file', (event, filePath) => shell.showItemInFolder(filePath))

  // While an export runs the timeline is driven frame by frame: every menu item that acts on the project (undo, save,
  // close, the timeline shortcuts, another export...) is disabled, and the same items enabled again afterwards. System
  // items (role: quit, copy/paste, developer tools) stay.
  let disabledForExport = []
  ipcMain.on('export-busy', (event, busy) => {
    shared.exporting = !!busy
    if(!busy) {
      exportIdleResolvers.forEach(resolve => resolve())
      exportIdleResolvers = []
    }
    const menu = Menu.getApplicationMenu()
    if(busy && menu) {
      const walk = (items) => items.forEach(item => {
        if(item.submenu) walk(item.submenu.items)
        else if(!item.role && item.type !== 'separator' && item.enabled) {
          item.enabled = false
          disabledForExport.push(item)
        }
      })
      walk(menu.items)
    } else if(!busy) {
      disabledForExport.forEach(item => { item.enabled = true })
      disabledForExport = []
    }
  })

  // resolves when the renderer sends `channel` (once), or after `timeout` ms so a failing step cannot
  // leave the recording hanging
  // (and resolves with the data it sent, if any)
  const waitForRenderer = (channel, timeout) => new Promise((resolve) => {
    const onMessage = (event, data) => { clearTimeout(timer); resolve(data) }
    const timer = setTimeout(() => { ipcMain.removeListener(channel, onMessage); resolve() }, timeout)
    ipcMain.once(channel, onMessage)
  })

  // start recording low-res video
  ipcMain.on('start-record-low', async(event, obj) => {

    shared.videowin.closable = false

    const resolution = obj.resolution
    const framerate = obj.framerate
    const type = obj.type
    const id = await getVideoSources()

    if(!id) {
      shared.videowin.closable = true
      dialog.showErrorBox('Error', 'Could not find the app window to record. Please check your OS screen-recording permissions and try again.')
      return
    }

    // The first and last frames of a preview came out wrong (the first one showed whatever the stage had
    // on screen before, the last one a half-faded ghost), because recording and playing were started
    // by two messages sent back to back, with nothing guaranteeing what was on screen when the capture
    // began. Now in order, each step waiting for the renderer:
    // 1. Timeline.vue goes to the first frame and lets it render
    win.webContents.send('prepare-play-timeline');
    const prepared = await waitForRenderer('timeline-ready', 3000)
    // 2. start recording on viewport
    win.webContents.send('start-record-low', id, resolution, framerate, type);
    await waitForRenderer('recorder-started', 10000)
    // 2b. the timeline was prepared on the first detailed frame (time 0, or the end of the fade in when the movie
    // opens on one): a recording only comes out sharp if the encoder gets a still lead-in, so let it have that
    // frame for a while, then go to the real first frame; the lead-in is cut off the output when the recording
    // is processed (see Timeline.vue 'prepare-play-timeline')
    if(prepared && prepared.preroll) {
      await new Promise(resolve => setTimeout(resolve, 500))
      win.webContents.send('rewind-play-timeline')
      await waitForRenderer('timeline-rewound', 3000)
    }
    // 3. start playing on Timeline.vue
    win.webContents.send('start-play-timeline');

  })

  // stop recording low-res video
  ipcMain.on('stop-record-low', async(event) => {
      
      //const win = shared.mainWindow
      win.webContents.send('stop-record-low');

      win.webContents.send('stop-play-timeline');

      //console.log(id)

  })

  // stop recording low-res video from timeline (after playing the whole video)
  ipcMain.on('stop-record-low-timeline', async(event) => {
      
    console.log("stop recording video autom background!!");

    // sending stop to record window
    if(shared.videowin) {
      shared.videowin.webContents.send('stop-record-low-timeline');
    } else {
      // if videowin closed before, send stop
      win.webContents.send('stop-record-low');
    }

    //console.log(id)

  })

  // start recording low-res video
  ipcMain.on('start-record-hd', async(event, obj) => {
      
    shared.videowin.closable = false

    const resolutionW = obj.resolutionW
    const resolutionH = obj.resolutionH
    const frames = obj.frames
    const folder = obj.folder

    console.log(folder)

    console.log(`starting HD video at ${resolutionW}x${resolutionH}, total frames: ${frames}`)

    // save frames to settings to control total in other function of background??
    shared.hd.w = resolutionW
    shared.hd.h = resolutionH
    shared.hd.frames = parseInt(frames)
    shared.hd.current = 0
    shared.hd.running = true

    if(!folder) {

      let hd_folder
      // create HD folder (in tmpPath if project created, directly in tmp if not)
      if(settings.tmpPath) hd_folder = await createHDFolder(settings.tmpPath)
      else {
        hd_folder = await createHDFolder(app.getPath("temp"))
        settings.tmpPath = hd_folder
      }

      //if(checkDirectory(hd_folder)) { 
      console.log(`creating HD folder ${hd_folder}`)

      shared.hd.path = hd_folder

    } else {

      shared.hd.custom_path = folder

    }

    // start recording on timeline
    try {
      win.webContents.send('record-hd', resolutionW, resolutionH, 0);
    } catch(e) {
      settings.newWin.webContents.send('record-hd', resolutionW, resolutionH, 0);
    }

    /*} else {
      console.log("ERROR CREATING HD FOLDER")
    }*/

  })

  // stop recording low-res video
  ipcMain.on('stop-record-hd', async(event) => {
      
    //const win = shared.mainWindow
    win.webContents.send('stop-record-hd');
    shared.hd.running = false

    //console.log(id)

})

  // save HD image to disk
  ipcMain.on('save-image-hd', async (event, obj) => {

    // if videowin has been closed before, do nothing!
    if(!shared.videowin) {
      dialog.showMessageBox({
        title: 'Error',
        buttons: ['Ok'],
        type: 'error',
        message: 'Closing the record movie window during the rendering process may cause a fatal error to the application.',
      });

      return false;
    }

    console.log(obj.frame)

    const fileName = obj.fileName
    const buffer = obj.buffer
    const frame = parseInt(obj.frame)

    const hdImgPth = shared.hd.custom_path ? path.join(shared.hd.custom_path, fileName) : path.join(shared.hd.path, fileName)

    //const win = shared.mainWindow
    await saveImageHD(win, fileName, hdImgPth, buffer)

    // shared.hd.frames (getLastKeyframe()/step) IS the index of the last real frame
    // (e.g. 676 for a 27040ms timeline at a 40ms step) -- continuing once frame
    // reaches that value requested one frame past the end (676 < 676 is false, so
    // this now correctly stops there instead of also capturing a blank frame at
    // frame+1, past the timeline's defined content)
    if(frame < shared.hd.frames && shared.hd.running) {

      shared.hd.current = frame + 1

      // ask timeline to make next screenshot
      //win.webContents.send('record-hd', shared.hd.w, shared.hd.h, shared.hd.current);
      try {
        win.webContents.send('record-hd', shared.hd.w, shared.hd.h, shared.hd.current);
      } catch(e) {
        settings.newWin.webContents.send('record-hd', shared.hd.w, shared.hd.h, shared.hd.current);
      }

      // send progress to videowin
      shared.videowin.webContents.send('progress-rendering', (shared.hd.current/shared.hd.frames) * 100);

    } else {

      console.log('STOP!!!!')
      
      // send a setTime(0) in order to reset the timeline (otherwise it remains at the first blank frame)
      //win.webContents.send('reset-timeline');
      try {
        win.webContents.send('reset-timeline');
      } catch(e) {
        settings.newWin.webContents.send('reset-timeline');
      }

      // send to Viewport
      const hdPth = shared.hd.custom_path ? shared.hd.custom_path : shared.hd.path
      const arrayOfImages = await createArrayOfImages(hdPth)
      //win.webContents.send('hd-raw-images', arrayOfImages, shared.hd.w, shared.hd.h);
      try {
        win.webContents.send('hd-raw-images', arrayOfImages, shared.hd.w, shared.hd.h);
      } catch(e) {
        settings.newWin.webContents.send('hd-raw-images', arrayOfImages, shared.hd.w, shared.hd.h);
      }

      // warn videowin that rendering has finished
      shared.videowin.webContents.send('start-hd-video-generation');

    }   

  })

  // get custom HD folder
  ipcMain.handle('get-hd-folder', (event) => {
    /*console.log(`getting content of the file ${path}`)
    const content = openFileContent(path)
    return content*/
    const hdf = openFolder(win);
    return hdf;
  })

  // check platform and send to front end
  ipcMain.handle('platform', (event) => {
    /*const isMac = process.platform === 'darwin'
    return isMac*/
    const platform = {
      isMac: settings.isMac,
      isLinux: settings.isLinux,
      isWindows: settings.isWindows
    }
    return platform;
  })

  // check platform and send to front end
  ipcMain.handle('file-stat', (event) => {
    return getFileStat(shared.currPath)
  })

  // check if the project has a trajectory
  ipcMain.handle('is-traj', (event) => {
    //return shared.isTraj
    return {
      isTraj: shared.isTraj,
      //trj_path: sharedVars.trajPath
      trj_path: shared.trajPath
    }

  })

  // save project to .biomovies file
  ipcMain.handle('save-project', async(event, obj) => {
    
    const prj_path = obj.prj_path
    const str_path = obj.str_path
    const trj_path = obj.trj_path
    const jsonData = obj.jsonData
    const type = obj.type

    var zip
    try {
      // project it's created, save to existing file (only modify .json)
      if(shared.projectCreated && type === 'save') {

        zip = new AdmZip(prj_path);
        // drop the macOS metadata of a Finder-made archive (see fs-module.js projectEntries)
        zip.getEntries()
          .filter(entry => entry.entryName.startsWith('__MACOSX/') || path.basename(entry.entryName).startsWith('._'))
          .forEach(entry => zip.deleteFile(entry.entryName))

        // update project.json
        zip.updateFile("project.json", Buffer.from(JSON.stringify(jsonData), "utf8"));

        // a trajectory removed from the project (Project > Remove Trajectory) is not kept in the archive
        if(!shared.isTraj) {
          zip.getEntries()
            .filter(entry => settings.trajectory_extensions.includes(path.extname(entry.entryName).substring(1).toLowerCase()))
            .forEach(entry => zip.deleteFile(entry.entryName))
        }

        // a trajectory loaded after the project was created (Project > Load Trajectory) is not in the archive yet
        if(shared.isTraj && trj_path && !zip.getEntries().some(entry => path.basename(entry.entryName) === path.basename(trj_path))) {
          zip.addLocalFile(trj_path)
        }

      // project not created or save as, save to new file (save .json and .pdb)
      } else {

        zip = new AdmZip();

        // add project.json
        zip.addFile("project.json", Buffer.from(JSON.stringify(jsonData), "utf8"));
        // add pdb
        zip.addLocalFile(str_path);

        // add trajectory
        //if(sharedVars.isTraj && trj_path) zip.addLocalFile(trj_path);
        if(shared.isTraj && trj_path) zip.addLocalFile(trj_path);

      }

      // write everything to disk
      zip.writeZip(prj_path);
    } catch(error) {
      dialog.showMessageBox({
        title: 'Error',
        buttons: ['Ok'],
        type: 'error',
        message: `Could not save project: ${error.message}`,
      });
      return false
    }

    console.log(`saving current project to ${prj_path}`)

    // SEND MESSAGE TO FRONT-END (SPECIALLY IN CASE OF TRAJECTORIES)

    shared.currPath = prj_path
    shared.projectCreated = true
    addRecent(prj_path)

    return true

  })

  // save template to .biomovies file
  ipcMain.handle('save-template', async(event, obj) => {
    
    const temp_path = obj.temp_path
    const jsonData = obj.jsonData

    var zip
    try {
      zip = new AdmZip();

      // add only project.json
      zip.addFile("project.json", Buffer.from(JSON.stringify(jsonData), "utf8"));

      // write everything to disk
      zip.writeZip(temp_path);
    } catch(error) {
      dialog.showMessageBox({
        title: 'Error',
        buttons: ['Ok'],
        type: 'error',
        message: `Could not save template: ${error.message}`,
      });
      return false
    }

    console.log(`saving current template to ${temp_path}`)

    // SEND MESSAGE TO FRONT-END (SPECIALLY IN CASE OF TRAJECTORIES)

    //shared.currPath = temp_path

    return true

  })

  // check from renderer if project has been saved
  ipcMain.on('is-saved-win', async(event, obj) => {

    const saved = obj.saved

    event.preventDefault()

    console.log(`receiving saved status: ${saved}`)

    if(!saved) {

      // necessary in order to avoid the multiple dialogs problem
      if(settings.allowDialogConfirmation) {

        settings.allowDialogConfirmation = false;

        console.log('project not saved!');
        // not saved, show dialog
        const { response } = await dialog.showMessageBox({
          'type': 'warning',
          'title': 'Confirmation',
          'message': 'Please, before closing the application, save the current project or your changes will be lost.',
          'buttons': [
              'Save',
              'Don\'t Save',
              'Cancel'
          ]
        })

        if(response === 0) {
          console.log("Save project");
          saveProject(win, settings.project_extensions)

          /*try{ 
            win.close()
          } catch(error) {
            let wndw = shared.mainWindow
            wndw.close()
          }*/
          win.close()

          shared.projectStarted = false;
          shared.projectCreated = false;
          shared.currPath = null
          shared.openPath = null
          shared.trajPath = null
          shared.isTraj = false

          if(settings.quitting) app.quit()

          //win = null
          //return false;
          
          //app.quit()
        }

        if(response === 1) {
          console.log("Close without saving");
          shared.projectStarted = false;
          shared.projectCreated = false;
          shared.currPath = null
          shared.openPath = null
          shared.trajPath = null
          shared.isTraj = false
          
          /*try{ 
            win.close()
          } catch(error) {
            let wndw = shared.mainWindow
            try {
              wndw.close()
            } catch {}
          }*/
          win.close()
          // the downloaded / unpacked files of the project (e.g. an MDposit trajectory) are not needed any more; the
          // app may stay alive with no window (macOS), and the next project would replace settings.tmpPath
          removeTmpFolder()

          if(settings.quitting) app.quit()

          //win = null
          //
          //return false;
          
          //app.quit()
        }

        if(response === 2) {
          console.log("Do nothing, keep window working");
          return false;
        }

      }

    } else {

      shared.projectStarted = false;
      shared.projectCreated = false;
      shared.currPath = null
      shared.openPath = null
      shared.trajPath = null
      shared.isTraj = false

      // if project saved, close window
      // conditional to control if win exists!!!
      /*try{ 
        win.close()
      // saved: everything is in the project file, the temporary copies can go (see the Don't Save case above)
      removeTmpFolder()
      } catch(error) {
        let wndw = shared.mainWindow
        try {
          wndw.close()
        } catch {}
      }*/
      win.close()

      if(settings.quitting) app.quit()

      //win = null
      //return false;
      
      //app.quit()

    }

  });

  // check from renderer if project has been saved
  ipcMain.on('is-saved-project', async(event, obj) => {

    let win = shared.mainWindow

    const saved = obj.saved

    event.preventDefault()

    if(!saved) {
      // if not saved, show dialog
      console.log('project not saved (closing)!');

      const { response } = await dialog.showMessageBox( {
          'type': 'warning',
          'title': 'Confirmation',
          'message': 'Please, before closing the current project, save it or your changes will be lost.',
          'buttons': [
              'Save',
              'Don\'t Save',
              'Cancel'
          ]
      })

      if(response === 0) {
        console.log("Save project (before closing)");

        saveProject(win, settings.project_extensions)

        shared.projectStarted = false;
        shared.projectCreated = false;
        shared.currPath = null
        shared.openPath = null
        shared.trajPath = null
        shared.isTraj = false

        resizeWindow(win, 2)
        win.webContents.send('project-close')

        removeTmpFolder()

      }

      if(response === 1) {
        console.log("Close without saving (closing)");

        shared.projectStarted = false;
        shared.projectCreated = false;
        shared.currPath = null
        shared.openPath = null
        shared.trajPath = null
        shared.isTraj = false

        // if closing without saving, resize window and send close project to the renderer

        resizeWindow(win, 2)
        win.webContents.send('project-close')

        removeTmpFolder()

      }

      if(response === 2) {
        console.log("Do nothing, keep window working (closing)");
      }

    } else {
      // if saved, resize window and send close project to the renderer

      console.log("closing project")

      shared.projectStarted = false;
      shared.projectCreated = false;
      shared.currPath = null
      shared.openPath = null
      shared.trajPath = null
      shared.isTraj = false

      resizeWindow(win, 2)
      win.webContents.send('project-close')

      removeTmpFolder()

    }

  })

  // warning when template and current trajectory number of frames don't fit
  ipcMain.on('warning-frames', async(event, obj) => {
    dialog.showMessageBox({
      title: 'Warning',
      buttons: ['Ok'],
      type: 'warning',
      message: `Warning! The current trajectory is ${obj.current} frames length, while the original one with which the template was created is ${obj.old} frames length, this may result in some issues.`,
    });
  })

  // modify menu when changing theme
  ipcMain.on('modify-menu-theme', async(event, obj) => {
    const thm = obj.theme.charAt(0).toUpperCase() + obj.theme.slice(1)
    //template_in[0].submenu[parseInt(obj.menu_id)].label = `${thm} Theme`;
    template_in[3].submenu[6].label = `${thm} Theme`;

    // update tools checked status in template for repopulate menu from template
    const tls = Menu.getApplicationMenu().getMenuItemById('tools').checked
    template_in[3].submenu[3].checked = tls

    // update status-bar checked status in template for repopulate menu from template
    const sbst = Menu.getApplicationMenu().getMenuItemById('status-bar').checked
    template_in[3].submenu[4].checked = sbst

    const mn = Menu.buildFromTemplate(template_in);
    Menu.setApplicationMenu(mn);
  })

  // control checked of tools in case of delay (press multiple times Alt+Shift+O)
  ipcMain.on('modify-menu-tools', async(event, obj) => {
    template_in[3].submenu[3].checked = obj.checked;
    const mn = Menu.buildFromTemplate(template_in);
    Menu.setApplicationMenu(mn);
  })

  // open warning dialog with custom message
  // answer of MolstarViewport.vue to 'attach-trajectory' (Project > Load Trajectory, menu.js)
  ipcMain.on('trajectory-attached', (event, result) => {
    if(result && result.ok) return
    shared.isTraj = false
    shared.trajPath = null
    if(result && result.error) dialog.showErrorBox('Load trajectory', `The trajectory could not be loaded. ${result.error}`)
  })

  // answer of MolstarViewport.vue to 'detach-trajectory' (Project > Remove Trajectory, menu.js)
  ipcMain.on('trajectory-detached', (event, result) => {
    if(result && result.ok) {
      shared.isTraj = false
      shared.trajPath = null
    } else if(result && result.error) {
      dialog.showErrorBox('Remove trajectory', `The trajectory could not be removed. ${result.error}`)
    }
  })

  // a warning the user can accept or not (e.g. a trajectory that does not seem to match its structure); resolves true
  // to go on
  ipcMain.handle('confirm-warning', async (event, message) => {
    const { response } = await dialog.showMessageBox(shared.mainWindow, {
      type: 'warning',
      title: 'Warning',
      buttons: ['Continue anyway', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message
    })
    return response === 0
  })

  ipcMain.on('open-warning-dialog', async(event, obj) => {
    dialog.showMessageBox({
      title: 'Warning',
      buttons: ['Ok'],
      type: 'warning',
      message: obj.msg,
    });
  }) 

  // open error dialog with custom message
  ipcMain.on('open-error-dialog', async(event, obj) => {
    dialog.showMessageBox({
      title: 'Error',
      buttons: ['Ok'],
      type: 'error',
      message: obj.msg,
    });
  }) 

  ipcMain.on('status-close-videowin', async(event, obj) => {

    shared.videowin.closable = obj.status

  })
  

  setMainWindowHandlers(win)

})

// Quit when all windows are closed.
app.on('before-quit', (e) => {

  //if(settings.quitting) app.quit();

  console.log("before!!!")
  settings.quitting = true
  /*console.log(e, allowQuit)
  if(!allowQuit) {
    console.log('not quitting!!') 
    e.preventDefault()
  }*/
})

// Quit when all windows are closed.
app.on('quit', () => {
  //disableWindowClose = true
  console.log('closing application');
  removeTmpFolder()
})

app.setAboutPanelOptions({
  applicationName: name, 
  applicationVersion: version,
  version: versionName,
  credits: contributors.join(', '),
  authors: contributors,
  copyright: copyright,
  website: website,
  iconPath: path.resolve(getResourceDirectory('public', settings.isWindows ? '' : 'unpacked'), "favicon.png")
});

// workaround for fixing the SharedArrayBuffer problem (it couldn't work with newer versions of electron JS):
// https://stackoverflow.com/a/72261994
app.commandLine.appendSwitch('enable-features','SharedArrayBuffer')

// Exit cleanly on request from parent process in development mode.
if (isDevelopment) {
  if (process.platform === 'win32') {
    process.on('message', (data) => {
      if (data === 'graceful-exit') {
        app.quit()
      }
    })
  } else {
    process.on('SIGTERM', () => {
      app.quit()
    })
  }
}
