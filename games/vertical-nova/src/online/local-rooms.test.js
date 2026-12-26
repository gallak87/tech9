import test from 'node:test';
import assert from 'node:assert/strict';
import { localRooms } from './local-rooms.js';

test('private sessions, capacity, host authority and clean disconnects', async (t) => {
  const channel = crypto.randomUUID();
  const peers = Array.from({ length: 11 }, (_, i) =>
    localRooms(String(i), 'Pilot ' + i, { channel }),
  );
  t.after(() => peers.forEach((p) => p.dispose()));
  const host = peers[0].lobby;
  const id = await host('create', 'private');
  await host('rules', '{}', true);
  assert.deepEqual(await peers[1].lobby('list'), []);
  assert.deepEqual(await peers[1].lobby('feed'), []);
  for (const p of peers.slice(1, 10)) {
    assert.equal((await p.lobby('friends'))[0].id, id);
    assert.equal(await p.lobby('join', id), id);
    assert.equal(await p.lobby('rules', 'bad', true), false);
  }
  assert.equal((await host('room')).members.length, 10);
  assert.deepEqual(await peers[10].lobby('friends'), []);
  assert.equal(await peers[10].lobby('join', id), false);
  await peers[9].lobby('leave');
  assert.equal((await peers[10].lobby('friends'))[0].count, 9);
  assert.equal(await peers[10].lobby('join', id), id);
  await host('leave');
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(await peers[1].lobby('room'), false);
});

test('the public feed keeps a race visible after the host locks the grid', async (t) => {
  const channel = crypto.randomUUID();
  const host = localRooms('a', 'Host', { channel }),
    guest = localRooms('b', 'Guest', { channel });
  t.after(() => {
    guest.dispose();
    host.dispose();
  });
  const id = await host.lobby('create', 'public');
  const rules = JSON.stringify({ phase: 'race' });
  await host.lobby('rules', rules, false);
  assert.deepEqual(await guest.lobby('list'), []);
  const [row] = await guest.lobby('feed');
  assert.equal(row.id, id);
  assert.equal(row.rules, rules);
  assert.equal(row.count, 1);
});
