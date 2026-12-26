const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld(
  'verticalNovaDesktop',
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
    ...(process.argv.includes('--vn-platform')
      ? {
          platform: Object.freeze({
            status: () => ipcRenderer.invoke('platform:request', 'status'),
            scores: (board, scope, page) =>
              ipcRenderer.invoke(
                'platform:request',
                'scores',
                board,
                scope,
                page,
              ),
            submit: (board, ms, ship) =>
              ipcRenderer.invoke('platform:request', 'submit', board, ms, ship),
            award: (id) => ipcRenderer.invoke('platform:request', 'award', id),
            presence: (message) =>
              ipcRenderer.invoke('platform:request', 'presence', message),
            lobby: (action, ...args) =>
              ipcRenderer.invoke('platform:request', 'lobby', action, ...args),
            send: (to, data, reliable) =>
              ipcRenderer.send('platform:packet', to, data, reliable),
            subscribe(callback) {
              const listener = (_event, data) => callback(data);
              ipcRenderer.on('platform:event', listener);
              return () =>
                ipcRenderer.removeListener('platform:event', listener);
            },
          }),
        }
      : {}),
    ...(process.argv.includes('--vn-full')
      ? {
          exportCareer: (text, backup) =>
            ipcRenderer.invoke('career:export', text, backup),
          tracks: Object.freeze({
            list: () => ipcRenderer.invoke('tracks:list'),
            read: (id) => ipcRenderer.invoke('tracks:read', id),
            save: (document) => ipcRenderer.invoke('tracks:save', document),
            remove: (id) => ipcRenderer.invoke('tracks:remove', id),
            import: () => ipcRenderer.invoke('tracks:import'),
            export: (document) => ipcRenderer.invoke('tracks:export', document),
          }),
        }
      : {}),
  }),
);
