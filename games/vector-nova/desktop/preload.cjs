const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld(
  'vectorNovaDesktop',
  Object.freeze({
    toggleFullscreen: () => ipcRenderer.send('window:fullscreen'),
    getFullscreen: () => ipcRenderer.invoke('window:get-fullscreen'),
    onFullscreenChange: (callback) => {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, fullscreen) => callback(fullscreen === true);
      ipcRenderer.on('window:fullscreen-changed', listener);
      return () =>
        ipcRenderer.removeListener('window:fullscreen-changed', listener);
    },
    quit: () => ipcRenderer.send('window:quit'),
    platform: Object.freeze({
      status: () => ipcRenderer.invoke('platform:request', 'status'),
      subscribe(callback) {
        const listener = (_event, data) => callback(data);
        ipcRenderer.on('platform:event', listener);
        return () => ipcRenderer.removeListener('platform:event', listener);
      },
    }),
    tracks: Object.freeze({
      list: () => ipcRenderer.invoke('tracks:list'),
      read: (id) => ipcRenderer.invoke('tracks:read', id),
      save: (document) => ipcRenderer.invoke('tracks:save', document),
      remove: (id) => ipcRenderer.invoke('tracks:remove', id),
      import: () => ipcRenderer.invoke('tracks:import'),
      export: (document) => ipcRenderer.invoke('tracks:export', document),
    }),
  }),
);
