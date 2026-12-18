import test from 'node:test';
import assert from 'node:assert/strict';
import { createLobby } from './lobby.js';
import { raceGrid } from './grid.js';

test('a rematch retires the previous ready votes and preserves the host course and results order', async (t) => {
  const page = {
    isConnected: true,
    ownerDocument: {},
    querySelector: () => null,
  };
  const previous = globalThis.CSS;
  globalThis.CSS = { escape: String };
  t.after(() => {
    if (previous) globalThis.CSS = previous;
    else delete globalThis.CSS;
  });
  const room = {
    id: 'room',
    owner: 'host',
    members: [
      { id: 'host', name: 'Host' },
      {
        id: 'guest',
        name: 'Guest',
        pilot: JSON.stringify({ ship: 'needle', ready: 1 }),
      },
    ],
  };
  const rounds = [];
  let view;
  const platform = {
    status: { id: 'host', name: 'Host', sample: true },
    subscribe: () => () => {},
    bridge: {
      async lobby(action, arg) {
        if (action === 'create') return room.id;
        if (action === 'rules') room.rules = arg;
        if (action === 'room') return structuredClone(room);
        if (action === 'feed') return [];
        return true;
      },
    },
  };
  const lobby = createLobby({
    platform,
    tracks: () => [{ id: 'alpine' }],
    selected: () => 'alpine',
    shipId: () => 'shrike',
    sprint: () => true,
    updatePicker: (update) => {
      view = update.view;
    },
    focus: () => {},
    onRace: async ({ rules, players }) => {
      rounds.push(rules);
      return {
        rows: raceGrid(players, rules.ai)
          .map((p, slot) => ({ slot, time: 60 - slot, valid: true }))
          .reverse(),
      };
    },
  });
  t.after(() => lobby.dispose());
  lobby.mount(page, page);
  await lobby.click('find');
  await lobby.click('create');
  await lobby.click('start');
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].laps, 1);
  assert.deepEqual(rounds[0].pilots, ['host', 'guest']);
  assert.match(view.header, /Race results/);
  assert.match(view.content, /AI.*AI.*Guest.*Host/);
  await lobby.click('again');
  const next = JSON.parse(room.rules);
  assert.equal(next.version, 2);
  assert.equal(next.phase, 'open');
  assert.equal(next.track, 'alpine');
  await lobby.click('start');
  assert.equal(rounds.length, 1);
  room.members[1].pilot = JSON.stringify({ ship: 'needle', ready: 2 });
  await lobby.click('ai');
  await lobby.click('start');
  assert.equal(rounds.length, 2);
  assert.equal(rounds[1].ai, false);
  assert.match(view.content, /Guest.*Host/);
  assert.doesNotMatch(view.content, / · AI/);
});
