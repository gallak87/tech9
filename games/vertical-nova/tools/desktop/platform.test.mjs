import test from 'node:test';
import assert from 'node:assert/strict';
import { startPlatform } from '../../desktop/platform.cjs';
import { createPlatform } from '../../src/online/platform.js';

test('platform works offline without Electron or when IPC disappears', async () => {
  for (const bridge of [
    null,
    {
      status() {
        throw Error('closed');
      },
      subscribe() {},
    },
  ]) {
    const api = createPlatform(bridge);
    assert.equal((await api.refresh()).online, false);
    api.dispose();
  }
});
test('only development runs accept Spacewar, callbacks stop on shutdown', async (t) => {
  let shutdown = 0;
  const events = [];
  const native = (op) => {
    if (op === 'shutdown') shutdown++;
    if (op === 'poll') return [{ type: 'overlay', open: true }];
    return { id: '76561199000000000', appId: 480 };
  };
  assert.equal(startPlatform({ native }), null);
  const service = startPlatform({
    native,
    test: true,
    send: (event) => events.push(event),
  });
  t.after(() => service.stop());
  assert.equal(service.request('status').id, '76561199000000000');
  assert.equal(service.request('shutdown'), null);
  assert.equal(service.request('award', 'VN_CLEAN'), null);
  assert.equal(
    service.request('submit', 'vn_v1_jackpot_flying_all', 42000, 0),
    null,
  );
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert(events[0].open);
  assert.equal(shutdown, 1);
});

test('Steam 480 filters discovery, refreshes known running rooms and routes P2P only while joined', async (t) => {
  const user = '76561199000000000',
    guest = '76561199000000001';
  const lobby = '109775249000000000',
    other = '109775249000000001';
  const events = [],
    sends = [];
  let handle = 0,
    listed = true,
    tag,
    room,
    connected = false;
  const api = startPlatform({
    test: true,
    send: assert.fail,
    native(op, ...args) {
      const done = (data, call = String(++handle)) => {
        events.push({ type: 'result', call, data });
        return call;
      };
      switch (op) {
        case 'init':
        case 'status':
          return { id: user, appId: 480, online: true };
        case 'poll':
          return events.splice(0);
        case 'list':
          tag = args[0];
          assert.match(tag, /^vertical-nova\//);
          return done(
            listed ? [{ id: lobby, tag, count: 2, rules: '{}' }] : [],
          );
        case 'preview': {
          const id = args[0];
          const rules = JSON.stringify({
            phase: 'race',
            pilots: [user, guest],
          });
          return done(
            { id, tag: id === lobby ? tag : 'other', count: 0, rules },
            'preview:' + id,
          );
        }
        case 'friends':
          return [lobby, other, lobby];
        case 'join':
          room = args[0];
          return done(room);
        case 'room':
          return {
            id: room,
            owner: guest,
            tag: room === other ? 'other' : tag,
          };
        case 'connect':
          connected = true;
          return true;
        case 'send':
          sends.push(args);
          return true;
        case 'leave':
          room = null;
          connected = false;
          return true;
        case 'shutdown':
          return;
        default:
          assert.fail(op);
      }
    },
  });
  t.after(() => api.stop());
  const request = (...args) => api.request('lobby', ...args);
  assert.equal((await request('feed'))[0].id, lobby);
  listed = false;
  const [running] = await request('feed');
  assert.equal(running.count, 2);
  assert.equal(JSON.parse(running.rules).phase, 'race');
  assert.deepEqual(
    (await request('friends')).map((row) => row.id),
    [lobby],
  );
  assert.equal(await request('join', other), false);
  assert.equal(connected, false);
  assert.equal(await request('join', lobby), lobby);
  assert.equal(connected, true);
  assert.equal(await request('rules', '{}', true), false);
  api.request('send', guest, 'start', true);
  api.request('send', guest, 'snapshot', false);
  api.request('send', guest, 'a'.repeat(16385), false);
  await request('leave');
  api.request('send', guest, 'late', true);
  assert.deepEqual(sends, [
    [guest, 'start', 'reliable'],
    [guest, 'snapshot', 'fast'],
  ]);
});
