const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kabukDesktop', {
  bootstrap: () => ipcRenderer.invoke('kabuk:bootstrap'),
  openExternal: (url) => ipcRenderer.invoke('kabuk:open-external', url),
  restart: () => ipcRenderer.invoke('coderlost:restart'),
  close: () => ipcRenderer.invoke('coderlost:close'),
  notify: (payload) => ipcRenderer.invoke('coderlost:notify', payload),
});
