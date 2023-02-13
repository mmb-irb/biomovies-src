const { contextBridge, ipcRenderer } = require('electron')

/*contextBridge.exposeInMainWorld(
  'electron',
  {
    videoSave: (data, type) => ipcRenderer.send('video-save', data, type),
    getInputSources: (id) => ipcRenderer.on('input-sources', id)
  }
)*/

contextBridge.exposeInMainWorld('ipcRenderer', {
  // provar de posar totes les variables en una sola crida
  /*videoSave: (data, type) => ipcRenderer.send('video-save', data, type),
  askInputSources: () => ipcRenderer.send('ask-input-sources'),*/

  send: (channel, data) => ipcRenderer.send(channel, data),

  /*getInputSources: (fn) => {
    // Deliberately strip event as it includes `sender` 
    ipcRenderer.on('input-sources', (event, ...args) => fn(...args));
  },*/

  on: (channel, fn) => {
    // Deliberately strip event as it includes `sender` 
    ipcRenderer.on(channel, (event, ...args) => fn(...args));
  },

  invoke: async (channel, data) => ipcRenderer.invoke(channel, data)
})



/*const { contextBridge, ipcRenderer } = require("electron");

console.log(ipcRenderer);
contextBridge.exposeInMainWorld(
    "electron",
    {
        ipcRenderer: ipcRenderer
    }
);*/