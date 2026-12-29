const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('jingleDesktop', Object.freeze({
  isElectron: true,
  requestPointerLock: () => ipcRenderer.invoke('jingle:request-pointer-lock')
}));
