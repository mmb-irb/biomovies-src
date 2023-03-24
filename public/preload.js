const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ipcRenderer', {

  send: (channel, data) => ipcRenderer.send(channel, data),

  on: (channel, fn) => {
    // Deliberately strip event as it includes `sender` 
    ipcRenderer.on(channel, (event, ...args) => fn(...args));
  },

  invoke: async (channel, data) => ipcRenderer.invoke(channel, data),

  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
  
})
