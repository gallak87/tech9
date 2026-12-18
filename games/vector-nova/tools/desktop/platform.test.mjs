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
