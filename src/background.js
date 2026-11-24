import { app, BrowserWindow, ipcMain, Menu, Notification, dialog, globalShortcut, shell } from 'electron'
import unhandled from 'electron-unhandled';
import { openNewGitHubIssue, debugInfo } from 'electron-util';
//import sharedVars from '../main-process/shared-vars';
const isDevelopment = process.env.NODE_ENV !== 'production'

const path = require('path');
// projects and templates in biomovies' own container (roadmap item 13; the zips of earlier versions are read in fs-module.js)
const { writeContainer, isContainer } = require('../main-process/container')

//const path = require('path')
const settings = require('../main-process/settings')
// the start screen's menu read when used (menu.js menu_init): showing or hiding the Debugging menu builds it again
const menus = require('../main-process/menu')
const { template_in, toggleDebugging } = menus
const shared = require('../main-process/shared-vars')
const { openSingleFile, openRecentFile, openTrajectoryFiles, openProject, /*decompressProject,*/
        openFileContent, openTrajectoryContent, saveImage,
        /*checkDirectory,*/ saveProject, getFileStat, removeTmpFolder } = require('../main-process/fs-module')
const { reportOpenError } = require('../main-process/projectFormat')
const { openMainWindow, resizeWindow, onWindowClose, onNewWindow } = require('../main-process/windows-module')
const { loadRoute } = require('../main-process/routing')
const { checkVersion, getResourceDirectory } = require('../main-process/common');
const { addRecent, getRecent } = require('../main-process/recent');
const { downloadStructureCode, fetchStructureCode, classify } = require('../main-process/structure-code');
const { getMdpositInfo, downloadMdposit, cancelMdposit, isMdpositBusy } = require('../main-process/mdposit');
const { registerScriptHandlers } = require('../main-process/scripts');
const { registerTourHandlers } = require('../main-process/tours');
const { registerClaudeCodeHandlers } = require('../main-process/claudeCode');
// the in-app assistant's model: settings, keys, requests (roadmap item 9, part 4)
import { registerAssistantHandlers } from '../main-process/assistant'
const { registerTemplateHandlers } = require('../main-process/templateImport');
const { lockMenu, unlockMenu, relockMenu } = require('../main-process/menuLock');
const fs = require('fs');

const sweepOldDownloads = () => {
  const tmp = app.getPath('temp')
  const limit = Date.now() - 2 * 24 * 3600 * 1000
  try {
    for(const name of fs.readdirSync(tmp)) {
      if(!/^biomovies-(code|pdbe|mdposit)-/.test(name)) continue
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
const { checkReleases, registerUpdateHandlers } = require('../main-process/updates');
const { name, version, contributors, copyright, versionName, website } = require('../package.json')
/*const isMac = process.platform === 'darwin';
const isLinux = process.platform === 'linux';
const isWindows = process.platform === 'win32';*/

process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = true;
process.setMaxListeners(0);
// the editor frees what a closed project held at once (molstar/useStage.js disposeStage, window.gc): V8 alone did not
// collect it while the start screen sat idle, and gigabytes stayed taken after closing a big project
app.commandLine.appendSwitch('js-flags', '--expose-gc');
// a computer without a usable graphics card (a virtual machine, a remote desktop): Chromium draws WebGL on the processor
// (SwiftShader) only with this switch, and the app is started from its icon, never with switches typed. Nothing changes
// where there is a graphics card. ("Unsafe" is for web pages misusing that renderer: the app shows only its own pages.)
// Mol* is allowed to use it too (molstar/useStage.js createStage).
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

// the console's output gone (the terminal or the program that started the app closed): a write to it fails with EPIPE,
// an "Unhandled Error" on quitting otherwise. Nobody reads that output any more, so the failure is ignored.
for(const stream of [process.stdout, process.stderr]) {
  stream?.on?.('error', (error) => {
    if(error?.code !== 'EPIPE' && error?.code !== 'ERR_STREAM_DESTROYED') throw error
  })
}

// the Debugging menu, hidden in the released app: Cmd+Alt+Shift+D (Ctrl+Alt+Shift+D) shows or hides it, in any window
// (main-process/menu.js toggleDebugging; by its key code: with Alt held, macOS gives D another character)
app.on('browser-window-created', (event, win) => {
  win.webContents.on('before-input-event', (inputEvent, input) => {
    const command = process.platform === 'darwin' ? input.meta : input.control
    if(input.type === 'keyDown' && input.code === 'KeyD' && command && input.alt && input.shift) {
      inputEvent.preventDefault()
      toggleDebugging()
    }
  })
})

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

// Save, chosen when a project closes (Close Project, closing the window or quitting): the project closes once it is
// saved, not if the save dialog is cancelled or the save fails. The main process asks the renderer for the project
// (fs-module.js saveProject), which sends it to 'save-project' below. It used to close at once: the save then came
// after the project was reset (no trajectory in the file, or an error for a structure in the deleted temporary
// folder), it made the closed project's file the one the next project saved to, and a cancelled dialog closed the
// project unsaved.
let saveBeforeClose = null
const saveBeforeClosing = async (win) => {
  if(!(await saveProject(win, settings.project_extensions))) return false
  return new Promise(resolve => {
    // the renderer sends the project at once; if it never comes (an error there), the project stays open
    const timer = setTimeout(() => {
      saveBeforeClose = null
      resolve(false)
    }, 15000)
    saveBeforeClose = { timer, resolve }
  })
}

// A project closed, back to the start screen (Close Project, and Apply Template, main-process/templateImport.js): the
// renderer leaves the editor ('project-close', MolstarViewport.vue) and the project's temporary folder is removed
const closeProject = (win) => {
  shared.projectStarted = false
  shared.projectCreated = false
  shared.currPath = null
  shared.openPath = null
  shared.trajPath = null
  shared.isTraj = false
  // the container its files came from (a save copies unchanged ones from it): none for the next project
  shared.containerSource = null
  resizeWindow(win, 2)
  win.webContents.send('project-close')
  removeTmpFolder()
}

// Before a project that is not `saved` closes: Save (it closes once saved, saveBeforeClosing), Don't Save or Cancel.
// True when it may close.
const confirmClose = async (win, saved) => {
  if(saved) return true
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    title: 'Confirmation',
    message: 'Please, before closing the current project, save it or your changes will be lost.',
    buttons: ['Save', 'Don\'t Save', 'Cancel']
  })
  if(response === 2) return false
  if(response === 0) return await saveBeforeClosing(win)
  return true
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
        // a file of a newer biomovies: says so, with Check for Updates (projectFormat.js)
        reportOpenError(status)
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
          message: fileExt === `t${name}` ? `For a template, please use "New project from template" (its "From a file" entry)` : `Incorrect extension, please try with a .${name} file.`,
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
          message: fileExt === `t${name}` ? `For a template, please use "New project from template" (its "From a file" entry)` : `Incorrect extension, please try with a .${name} file.`,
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
  Menu.setApplicationMenu(menus.menu_init)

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

  // downloads (New project from structure code / MDposit; "biomovies-pdbe-" before 0.8.0) left behind by a crash or a
  // forced quit: they are normally removed when their project is closed (removeTmpFolder); only folders two days old,
  // in case another instance is using one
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
  Menu.setApplicationMenu(menus.menu_init)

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
  // same as app.on('open-file', (event, filePath) => { ... }) but for linux and windows: the first argument that is
  // a file (Chromium's flags come before or after it: --no-sandbox, which some Linux systems need, or a test tool's)
  const fileFromArgs = !settings.isMac && process.env.DEBUG !== 'true'
    ? process.argv.slice(1).find(arg => !arg.startsWith('-') && fs.existsSync(arg) && fs.statSync(arg).isFile())
    : null
  if (fileFromArgs) {
    let filePath = fileFromArgs;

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
            message: fileExt === `t${name}` ? `For a template, please use "New project from template" (its "From a file" entry)` : `Incorrect extension, please try with a .${name} file.`,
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
        message: fileExt === `t${name}` ? `For a template, please use "New project from template" (its "From a file" entry)` : `Incorrect extension, please try with a .${name} file.`,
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

  // A new project from a structure file (and its trajectory) on this computer, once it is there: the start screen opens
  // it ('file-open', Home.vue) and the window takes the editor's size. A structure code, an MDposit simulation and the
  // createProject command (below). `assembly`: the structure shown as its biological assembly, not as deposited (the
  // start screen's box under a structure code; createProject's option)
  // `template`: a ready-made template's id, its script run once the editor is ready (main-process/templateImport.js)
  const startNewProject = (structurePath, name, trajectoryPath = null, { assembly = false, template = null } = {}) => {
    const win = shared.mainWindow
    shared.isTraj = !!trajectoryPath
    shared.trajPath = trajectoryPath
    shared.projectStarted = true
    win.webContents.send('file-open', structurePath, null, false, { assembly, template })
    win.webContents.send('file-path', name)
    resizeWindow(win, 1)
  }

  // new project from a structure code (start screen): download it (PDB, AlphaFold DB), then open it like 'new-project'
  ipcMain.handle('new-project-code', async (event, { code: id, assembly = false }) => {
    if(shared.projectStarted) return { error: 'Before creating a new project, please save and close the current one.' }
    if(isMdpositBusy()) return { error: 'An MDposit download is in progress.' }
    const result = await downloadStructureCode(id)
    if(result.error) return result
    startNewProject(result.path, result.name, null, { assembly })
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
    startNewProject(result.structure.path, result.structure.name, result.trajectory.path)
    return { ok: true }
  })

  // The createProject command (src/modules/commands/projectCommands.js): { code } | { mdposit: the MDposit form's
  // request } | { file, trajectory, baseDir } (relative paths in baseDir, the script's folder), started as the start
  // screen's buttons do. { ok, name } or { error } saying why. MDposit's progress goes to 'command-progress'; a selection
  // MDposit answers with the whole system is an error (the form asks instead).
  ipcMain.handle('command-create-project', async (event, request) => {
    if(shared.projectStarted) return { error: 'A project is open: createProject starts one from the start screen. Close this one first (Project > Close Project).' }
    if(isMdpositBusy()) return { error: 'An MDposit download is in progress: wait until it finishes, or cancel it.' }
    const elsewhere = { error: 'Another project was opened during the download.' }
    if(request.code) {
      const result = await downloadStructureCode(request.code)
      if(result.error) return result
      if(shared.projectStarted) return elsewhere
      startNewProject(result.path, result.name, null, { assembly: !!request.assembly })
      return { ok: true, name: result.name }
    }
    if(request.mdposit) {
      const report = (progress) => { if(!event.sender.isDestroyed()) event.sender.send('command-progress', { mdposit: progress }) }
      let whole = null
      const result = await downloadMdposit({ ...request.mdposit, withStructure: true }, report, async (atoms) => { whole = atoms; return false })
      if(whole !== null) return { error: `MDposit gave back the whole system (${whole.toLocaleString('en-US')} atoms) for the atoms "${request.mdposit.selection}": it does so when a selection matches no atoms or is not valid (NGL selection syntax, e.g. "protein and not hydrogen").` }
      if(result.error) return result
      if(result.cancelled) return { error: 'The MDposit download was cancelled.' }
      if(shared.projectStarted) return elsewhere
      startNewProject(result.structure.path, result.structure.name, result.trajectory.path)
      return { ok: true, name: result.structure.name }
    }
    // a file on this computer, and its trajectory
    const located = (file, kind, extensions) => {
      if(!path.isAbsolute(file) && !request.baseDir) return { error: `"${file}": give the full path of the ${kind} (relative paths are in a script's folder; the console has none).` }
      const full = path.isAbsolute(file) ? file : path.resolve(request.baseDir, file)
      if(!fs.existsSync(full) || !fs.statSync(full).isFile()) return { error: `There is no ${kind} file ${full}.` }
      const ext = path.extname(full).slice(1).toLowerCase()
      if(!extensions.includes(ext)) return { error: `${path.basename(full)} is not a ${kind} file: give a ${extensions.map(e => `.${e}`).join(', ')} file.` }
      return { path: full }
    }
    const structure = located(request.file, 'structure', settings.structure_extensions)
    if(structure.error) return structure
    const trajectory = request.trajectory ? located(request.trajectory, 'trajectory', settings.trajectory_extensions) : null
    if(trajectory && trajectory.error) return trajectory
    startNewProject(structure.path, path.basename(structure.path), trajectory ? trajectory.path : null, { assembly: !!request.assembly && !trajectory })
    return { ok: true, name: path.basename(structure.path) }
  })
  // the describeEntry command: the text of a PDB entry's file (downloaded once for the createProject that follows), to
  // tell what it holds as deposited and as its biological assembly; an AlphaFold model has nothing to choose
  ipcMain.handle('command-entry-file', async (event, rawCode) => {
    const code = classify(rawCode)
    if(code && (code.kind === 'alphafold' || code.kind === 'uniprot')) return { kind: code.kind, id: code.id }
    const fetched = await fetchStructureCode(rawCode)
    if(fetched.error) return fetched
    return { kind: fetched.code.kind, id: fetched.code.id, name: fetched.file.name, content: fetched.file.content }
  })

  // a yes / no question of the renderer (e.g. the trajectory window's fit, which moves what follows the clip): true for
  // the first button
  ipcMain.handle('confirm-dialog', async (event, { title, message, detail, ok }) => {
    const parent = shared.mainWindow && !shared.mainWindow.isDestroyed() ? shared.mainWindow : undefined
    const { response } = await dialog.showMessageBox(parent, { type: 'question', title, message, detail, buttons: [ok || 'OK', 'Cancel'], defaultId: 0, cancelId: 1 })
    return response === 0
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

        reportOpenError(status)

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

  // New Project from Template: the templates window, then the template's structure from the start screen
  // (main-process/templateImport.js)
  registerTemplateHandlers({ startNewProject, closeProject, confirmClose })

  // the update window (main-process/updates.js): the download of a newer release, Quit and Install
  registerUpdateHandlers()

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

  // export pipeline (src/modules/videos/useExport.js, ModalExport.vue): saves the video/GIF made in the renderer;
  // returns the path, or null when the dialog was cancelled. Default name: the project's.
  ipcMain.handle('export-save', async(event, obj) => {
    const ext = obj.extension === 'gif' ? 'gif' : 'mp4'
    const base = shared.currPath ? path.basename(shared.currPath, path.extname(shared.currPath)) : 'movie'
    // a 3D video says its layout in its name (ModalExport.vue: "_3D-SBS-half"...), as 3D players expect
    const suffix = String(obj.suffix || '').replace(/[^A-Za-z0-9_-]/g, '')
    const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: ext === 'gif' ? 'Save GIF' : 'Save video',
      defaultPath: `${base}${suffix}.${ext}`,
      filters: [{ name: ext === 'gif' ? 'Animated GIF' : 'MP4 video', extensions: [ext] }]
    })
    if(canceled || !filePath) return null
    await fs.promises.writeFile(filePath, Buffer.from(obj.data))
    return filePath
  })

  ipcMain.on('export-show-file', (event, filePath) => shell.showItemInFolder(filePath))

  // PNG frames (useExport.js exportPngFrames): the folder is chosen here and kept, and frames are only written into it
  let pngExportFolder = null
  ipcMain.handle('export-png-folder', async(event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Folder for the PNG frames',
      properties: ['openDirectory', 'createDirectory']
    })
    pngExportFolder = canceled || !filePaths.length ? null : filePaths[0]
    return pngExportFolder
  })
  ipcMain.handle('export-png-frame', async(event, obj) => {
    if(!pngExportFolder) throw new Error('No folder chosen for the PNG frames.')
    await fs.promises.writeFile(path.join(pngExportFolder, path.basename(obj.name)), Buffer.from(obj.data))
  })

  // While an export runs the timeline is driven frame by frame: every menu item that acts on the project (undo, save,
  // close, the timeline shortcuts, another export...) is disabled, and the same items enabled again afterwards
  // (main-process/menuLock.js)
  ipcMain.on('export-busy', (event, busy) => {
    shared.exporting = !!busy
    if(busy) lockMenu('export')
    else {
      unlockMenu('export')
      exportIdleResolvers.forEach(resolve => resolve())
      exportIdleResolvers = []
    }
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

    // a close waiting for this save (saveBeforeClosing): it goes on once the file is written, however long that takes
    const closing = saveBeforeClose
    saveBeforeClose = null
    if(closing) clearTimeout(closing.timer)

    // a project file of an earlier version (a zip) saved over: from now on in biomovies' own format, which versions
    // before 0.12.0 cannot open (roadmap item 13: a notice, no copy for them)
    if(type === 'save' && fs.existsSync(prj_path) && !isContainer(prj_path)) {
      const { response } = await dialog.showMessageBox(shared.mainWindow, {
        type: 'info',
        title: 'Save',
        message: 'This project will be saved in the format of biomovies 0.12.0',
        detail: 'From 0.12.0, projects are saved in a format of their own. Versions before 0.12.0 will not open the saved file (0.11.5 and 0.11.6 say that a newer biomovies is needed).',
        buttons: ['Save', 'Cancel'],
        defaultId: 0,
        cancelId: 1
      })
      if(response !== 0) {
        closing?.resolve(false)
        return false
      }
    }

    try {
      // project.json, the structure and the trajectory, in biomovies' own container (main-process/container.js). A file
      // that came from a container and did not change since (the structure, a trajectory) is copied as it is stored
      // there, not compressed again: a save of a project with a large trajectory stays fast.
      const fileItem = (role, file) => {
        const source = shared.containerSource
        const entry = source?.files?.[file]
        const unchanged = entry && fs.existsSync(source.path) && fs.statSync(source.path).mtimeMs === source.mtimeMs && fs.statSync(file).size === entry.length
        return unchanged ? { name: path.basename(file), role, copy: { path: source.path, entry } } : { name: path.basename(file), role, file }
      }
      const items = [{ name: 'project.json', role: 'project', buffer: Buffer.from(JSON.stringify(jsonData), 'utf8') }, fileItem('structure', str_path)]
      if(shared.isTraj && trj_path) items.push(fileItem('trajectory', trj_path))
      const entries = await writeContainer(prj_path, items)
      // the files as the saved file now holds them: the next save copies them from it
      const files = { [str_path]: entries[1] }
      if(entries[2]) files[trj_path] = entries[2]
      shared.containerSource = { path: prj_path, mtimeMs: fs.statSync(prj_path).mtimeMs, files }
    } catch(error) {
      dialog.showMessageBox({
        title: 'Error',
        buttons: ['Ok'],
        type: 'error',
        message: `Could not save project: ${error.message}`,
      });
      closing?.resolve(false)
      return false
    }

    console.log(`saving current project to ${prj_path}`)

    // SEND MESSAGE TO FRONT-END (SPECIALLY IN CASE OF TRAJECTORIES)

    shared.currPath = prj_path
    shared.projectCreated = true
    addRecent(prj_path)

    closing?.resolve(true)
    return true

  })

  // Project > Export Project Contents... (fs-module.js exportContents, Home.vue): project.json, the structure and the
  // trajectory in a new folder inside the one chosen, named after the project ("1hsg contents", "1hsg contents 2"...);
  // the folder shown when done. Nothing is saved: the project as it is now.
  ipcMain.handle('export-project-contents', async (event, { folder, str_path, trj_path, jsonData }) => {
    const name = path.basename(shared.currPath || str_path || 'project').replace(/\.[^.]+$/, '')
    let target = path.join(folder, `${name} contents`)
    for(let n = 2; fs.existsSync(target); n++) target = path.join(folder, `${name} contents ${n}`)
    try {
      fs.mkdirSync(target)
      fs.writeFileSync(path.join(target, 'project.json'), JSON.stringify(jsonData, null, 2))
      await fs.promises.copyFile(str_path, path.join(target, path.basename(str_path)))
      if(trj_path) await fs.promises.copyFile(trj_path, path.join(target, path.basename(trj_path)))
    } catch(error) {
      dialog.showMessageBox(shared.mainWindow, { title: 'Error', buttons: ['Ok'], type: 'error', message: `Could not export the project's contents: ${error.message}` })
      return false
    }
    shell.showItemInFolder(path.join(target, 'project.json'))
    return true
  })

  // save template to .biomovies file
  ipcMain.handle('save-template', async(event, obj) => {
    
    const temp_path = obj.temp_path
    const jsonData = obj.jsonData

    try {
      // project.json alone, in biomovies' own container (main-process/container.js)
      await writeContainer(temp_path, [{ name: 'project.json', role: 'project', buffer: Buffer.from(JSON.stringify(jsonData), 'utf8') }])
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
          // the window closes once the project is saved (saveBeforeClosing); a cancelled or failed save keeps it open,
          // and the app with it
          if(!(await saveBeforeClosing(win))) {
            settings.quitting = false
            return false
          }

          shared.projectStarted = false;
          shared.projectCreated = false;
          shared.currPath = null
          shared.openPath = null
          shared.trajPath = null
          shared.isTraj = false

          win.close()
          // saved: everything is in the project file, the temporary copies can go (as for Don't Save)
          removeTmpFolder()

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
          // a later close of the window is not a quit
          settings.quitting = false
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

  // check from renderer if project has been saved (Close Project): asked to save it first when it is not
  ipcMain.on('is-saved-project', async(event, obj) => {
    const win = shared.mainWindow
    if(await confirmClose(win, obj.saved)) closeProject(win)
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

  // an item of the editor's menu template, by its id. The items were found by their position in the View menu, and
  // adding View > Explore Stage moved them: the theme's label went to the new item.
  const templateItem = (id, items = template_in) => {
    for(const item of items || []) {
      if(item.id === id) return item
      const found = Array.isArray(item.submenu) ? templateItem(id, item.submenu) : null
      if(found) return found
    }
    return null
  }

  // modify menu when changing theme
  ipcMain.on('modify-menu-theme', async(event, obj) => {
    const thm = obj.theme.charAt(0).toUpperCase() + obj.theme.slice(1)
    templateItem('menu-theme').label = `${thm} Theme`;

    // update tools checked status in template for repopulate menu from template
    const tls = Menu.getApplicationMenu().getMenuItemById('tools').checked
    templateItem('tools').checked = tls

    // update status-bar checked status in template for repopulate menu from template
    const sbst = Menu.getApplicationMenu().getMenuItemById('status-bar').checked
    templateItem('status-bar').checked = sbst

    const mn = Menu.buildFromTemplate(template_in);
    Menu.setApplicationMenu(mn);
    relockMenu()
  })

  // control checked of tools in case of delay (press multiple times Alt+Shift+O)
  ipcMain.on('modify-menu-tools', async(event, obj) => {
    templateItem('tools').checked = obj.checked;
    const mn = Menu.buildFromTemplate(template_in);
    Menu.setApplicationMenu(mn);
    relockMenu()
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

  // scripts of the editor's commands (Assistant > Run Script..., roadmap item 9)
  registerScriptHandlers()
  registerTourHandlers({ saveBeforeClosing, closeProject })
  // the assistant connection (Assistant > Connection...: Claude Code, opencode; roadmap item 9): on again if it was on
  registerClaudeCodeHandlers()
  registerAssistantHandlers()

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

  

  setMainWindowHandlers(win)

})

// Quit when all windows are closed.
app.on('before-quit', (e) => {

  //if(settings.quitting) app.quit();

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
  removeTmpFolder()
})

app.setAboutPanelOptions({
  applicationName: name, 
  applicationVersion: version,
  version: versionName,
  credits: contributors.join(', '),
  authors: contributors,
  // the GPL's notice for interactive programs (its section "How to Apply These Terms")
  copyright: `${copyright}\nGNU GPL v3.0, provided without warranty.`,
  website: website,
  iconPath: path.resolve(getResourceDirectory('public', settings.isWindows ? '' : 'unpacked'), "favicon.png")
});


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
