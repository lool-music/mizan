// The only bridge between the page and the computer: load and save the projects file. Nothing else of Node is exposed.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('meezanDesktop', {
  desktop: true,
  load: () => ipcRenderer.sendSync('meezan:load'),
  save: txt => ipcRenderer.send('meezan:save', String(txt)),
  dataFolder: () => ipcRenderer.invoke('meezan:dataFolder')
});
