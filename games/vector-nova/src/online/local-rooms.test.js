import test from 'node:test';
import assert from 'node:assert/strict';
import { localRooms } from './local-rooms.js';

test('private sessions, capacity, host authority and clean disconnects', async (t) => {
  const channel = crypto.randomUUID();
  const peers = Array.from({ length: 5 }, (_, i) =>
    localRooms(String(i), 'Pilot ' + i, { channel }),
  );
  t.after(() => peers.forEach((p) => p.dispose()));
  const host = peers[0].lobby;
  const id = await host('create', 'private');
  await host('rules', '{}', true);
  assert.deepEqual(await peers[1].lobby('list'), []);
  for (const p of peers.slice(1, 4)) {
    assert.equal((await p.lobby('friends'))[0].id, id);
    assert.equal(await p.lobby('join', id), id);
    assert.equal(await p.lobby('rules', 'bad', true), false);
  }
  assert.equal((await host('room')).members.length, 4);
  assert.deepEqual(await peers[4].lobby('friends'), []);
  await host('leave');
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(await peers[1].lobby('room'), false);
});
