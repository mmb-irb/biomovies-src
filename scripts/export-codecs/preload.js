const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('bench', {
    log: (line) => ipcRenderer.send('log', line),
    save: (name, data) => ipcRenderer.send('save', { name, data }),
    report: (report) => ipcRenderer.send('report', report)
})
