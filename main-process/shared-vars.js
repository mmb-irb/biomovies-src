// module for sharing vars between modules
module.exports = {
    projectStarted: false,
    projectCreated: false,
    videowin: null,
    typeVideoWin: null,
    hd: {
        w: null,
        h: null,
        frames: null,
        current: null,
        path: null,
        custom_path: null,
        running: false
    },
    currRepr: null,
    currPath: null,
    trajPath: null,
    openPath: null,
    isTraj: false,
    // a video is being made in the editor (useExport.js, 'export-busy')
    exporting: false,
    mainWindow: null
};