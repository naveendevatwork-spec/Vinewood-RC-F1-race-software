const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vinewoodElectron', {
  isElectron: true,
  getDisplays: () => ipcRenderer.invoke('vinewood:get-displays'),
  openSpectatorWindow: (opts) => ipcRenderer.invoke('vinewood:open-spectator', opts),
  closeSpectatorWindow: () => ipcRenderer.invoke('vinewood:close-spectator'),
  setSpectatorFullscreen: (fullscreen) => ipcRenderer.invoke('vinewood:set-spectator-fullscreen', fullscreen),
  moveSpectatorToDisplay: (displayId) => ipcRenderer.invoke('vinewood:move-spectator-display', displayId),
  sendSnapshot: (snapshot) => ipcRenderer.send('vinewood:snapshot', snapshot),
  sendSpectatorAck: (payload) => ipcRenderer.send('vinewood:spectator-ack', payload),
  onSnapshot: (cb) => {
    const handler = (_evt, snap) => cb(snap);
    ipcRenderer.on('vinewood:snapshot', handler);
    return () => ipcRenderer.removeListener('vinewood:snapshot', handler);
  },
  onSpectatorAck: (cb) => {
    const handler = (_evt, ack) => cb(ack);
    ipcRenderer.on('vinewood:spectator-ack', handler);
    return () => ipcRenderer.removeListener('vinewood:spectator-ack', handler);
  },
  onSpectatorState: (cb) => {
    const handler = (_evt, st) => cb(st);
    ipcRenderer.on('vinewood:spectator-state', handler);
    return () => ipcRenderer.removeListener('vinewood:spectator-state', handler);
  },
  onDisplaysChanged: (cb) => {
    const handler = (_evt, displays) => cb(displays);
    ipcRenderer.on('vinewood:displays-changed', handler);
    return () => ipcRenderer.removeListener('vinewood:displays-changed', handler);
  },
});
