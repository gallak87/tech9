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
  const pending = new Map(),
    boards = new Map();
  function call(op, ...args) {
    const id = native(op, ...args.map(String));
    if (!id || id === '0') return Promise.resolve(false);
    return new Promise((resolve) => {
      const timeout = setTimeout(() => finish(false), 15000);
      function finish(value) {
        clearTimeout(timeout);
        pending.delete(id);
        resolve(value);
      }
      pending.set(id, finish);
    });
  }
  async function board(op, name, a, b) {
    if (
      typeof name !== 'string' ||
      !/^vn_v\d+_[a-z0-9-]{1,48}_(standing|flying|sprint)_(all|needle|bastion|shrike|kestrel)$/.test(
        name,
      )
    )
      return false;
    if (
      op === 'scores' &&
      (!['global', 'friends', 'near'].includes(a) ||
        !Number.isInteger(b) ||
        b < 0 ||
        b > 100000)
    )
      return false;
    if (
      op === 'submit' &&
      (!Number.isInteger(a) ||
        a < 1 ||
        a > 2147483647 ||
        !Number.isInteger(b) ||
        b < 0 ||
        b > 3)
    )
      return false;
    const handle = boards.get(name) || (await call('find', name));
    if (!handle) return false;
    boards.set(name, handle);
    return call(op, handle, a, op === 'scores' ? 1 + b * 10 : b);
  }
  const tag = 'vector-nova/1';
  let room = null,
    joining = false;
  function leave() {
    if (room) native('leave', room);
    room = null;
  }
  async function lobby(action, arg, open) {
    if (action === 'list') return call('list', tag);
    if (action === 'friends') {
      const ids = new Set(native('friends'));
      if (ids.size) await new Promise((resolve) => setTimeout(resolve, 600));
      return [...ids]
        .map((id) => native('preview', id))
        .filter((r) => r.tag === tag);
    }
    if (action === 'create' || action === 'join') {
      if (room || joining || typeof arg !== 'string') return false;
      if (
        action === 'create'
          ? !['private', 'public', 'friends'].includes(arg)
          : !/^\d{15,20}$/.test(arg)
      )
        return false;
      joining = true;
      try {
        room = await call(action, arg);
        if (!room) return false;
        if (action === 'join' && native('room', room).tag !== tag) {
          leave();
          return false;
        }
        if (!native('connect', room)) {
          leave();
          return false;
        }
        return room;
      } finally {
        joining = false;
      }
    }
    if (!room) return false;
    if (action === 'leave') {
      leave();
      return true;
    }
    if (action === 'invite' || action === 'room') return native(action, room);
    if (typeof arg !== 'string' || arg.length > 2048) return false;
    if (action === 'rules' && native('room', room).owner === status.id)
      return native('rules', room, arg, tag, open ? 'open' : 'locked');
    if (action === 'pilot') return native('pilot', room, arg);
    return false;
  }
  const timer = setInterval(() => {
    for (const event of native('poll')) {
      if (event.type === 'result') pending.get(event.call)?.(event.data);
      else send(event);
    }
  }, 10);
  return {
    request(op, ...args) {
      if (
        op === 'send' &&
        room &&
        typeof args[0] === 'string' &&
        /^\d{15,20}$/.test(args[0]) &&
        typeof args[1] === 'string' &&
        args[1].length <= 16384
      )
        return native(
          'send',
          args[0],
          args[1],
          args[2] === true ? 'reliable' : 'fast',
        );
      if (op === 'lobby') return lobby(...args);
      if (
        op === 'presence' &&
        typeof args[0] === 'string' &&
        args[0].length <= 120
      )
        return native('presence', args[0]);
      if (
        !test &&
        op === 'award' &&
        ['VN_FINISH', 'VN_CUP', 'VN_CLEAN'].includes(args[0])
      )
        return native(op, args[0]);
      if (!test && (op === 'scores' || op === 'submit'))
        return board(op, ...args);
      if (op === 'status') return native('status');
      return null;
    },
    stop() {
      clearInterval(timer);
      for (const finish of pending.values()) finish(false);
      leave();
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
  ipcMain.on('platform:packet', (event, ...args) => {
    if (trustedSender(event, getWindow())) service?.request('send', ...args);
  });
  ipcMain.handle('platform:request', (event, op, ...args) => {
    if (!trustedSender(event, getWindow())) return null;
    return service?.request(op, ...args) ?? null;
  });
  app.once('before-quit', () => service?.stop());
}
module.exports = { startPlatform, registerPlatform };
