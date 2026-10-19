// module for sharing vars between modules
module.exports = {
    projectStarted: false,
    projectCreated: false,
    currRepr: null,
    currPath: null,
    trajPath: null,
    openPath: null,
    isTraj: false,
    // a video is being made in the editor (useExport.js, 'export-busy')
    exporting: false,
    mainWindow: null
};