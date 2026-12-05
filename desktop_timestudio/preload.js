const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dreDesktop', {
  isDesktopApp: true,
  updateTimer: (payload) => ipcRenderer.send('ts:timer-update', payload),
  sendAction: (action) => ipcRenderer.send('ts:mini-action', action),
  onCommand: (cb) => {
    if (typeof cb === 'function') {
      ipcRenderer.on('ts:command', (_ev, cmd) => cb(cmd));
    }
  }
});
