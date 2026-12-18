const { join } = require('node:path');
const { existsSync } = require('node:fs');

function startPlatform({ native, send, test = false }) {
  let status;
  try {
    status = native('init');
    if (!status || (status.appId === 480) !== test) {
      native('shutdown');
      throw new Error('Unexpected Steam application ID');
    }
  } catch (error) {
    console.warn('Steam unavailable:', error.message);
    return null;
  }
  const timer = setInterval(() => {
    for (const event of native('poll')) send(event);
  }, 10);
  return {
    request(op) {
      if (op === 'status') return native('status');
      return null;
    },
    stop() {
      clearInterval(timer);
      native('shutdown');
    },
  };
}
function registerPlatform({ app, ipcMain, getWindow, trustedSender, edition }) {
  const test = !app.isPackaged && process.argv.includes('--vn-steam-test');
  const path = join(
    test ? join(__dirname, '../steam') : process.resourcesPath,
    'vn_steam.node',
  );
  let service = null;
  if (edition === 'full' && (test || app.isPackaged) && existsSync(path)) {
    try {
      service = startPlatform({
        native: require(path),
        test,
        send(event) {
          const win = getWindow();
          if (win && !win.isDestroyed())
            win.webContents.send('platform:event', event);
        },
      });
    } catch (error) {
      console.warn('Steam module unavailable:', error.message);
    }
  }
  ipcMain.handle('platform:request', (event, op, ...args) => {
    if (!trustedSender(event, getWindow())) return null;
    return service?.request(op, ...args) ?? null;
  });
  app.once('before-quit', () => service?.stop());
}
module.exports = { startPlatform, registerPlatform };
