import test from 'node:test';
import assert from 'node:assert/strict';
import { localPlatform } from './local.js';
import { boardName, createBoards } from './boards.js';

test('only valid fresh results enter best-only all-hull and individual standings', async () => {
  const bridge = localPlatform('Pilot');
  const api = createBoards({ bridge, status: await bridge.status() });
  const run = {
    playerValid: true,
    start: 'flying',
    shipId: 'needle',
    playerTotalTime: 42.1234,
  };
  const submit = (data) => api.submit('jackpot', { ...run, ...data });
  await submit({ playerValid: false });
  assert.equal(bridge.achievements.size, 0);
  await submit({});
  await submit({ playerTotalTime: 70 });
  for (const ship of ['all', 'needle']) {
    const name = boardName('jackpot', 'flying', ship);
    for (const scope of ['near', 'friends', 'global']) {
      const rows = await bridge.scores(name, scope, 0);
      assert.equal(rows[0].ms, 42123);
      assert.equal(rows[0].rank, 1);
    }
    assert.equal((await bridge.scores(name, 'global', 1))[0].rank, 11);
  }
  assert(bridge.achievements.has('VN_CLEAN'));
});
