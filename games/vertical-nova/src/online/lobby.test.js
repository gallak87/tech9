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
          .map((p, slot) => ({
            slot,
            time: 60 - slot,
            valid: true,
            takeover: rules.version === 1 && slot === 1,
          }))
          .reverse(),
      };
    },
  });
  t.after(() => lobby.dispose());
  lobby.mount(page, page);
  await lobby.click('find');
  await lobby.click('create');
  assert.match(view.actions, /2 \/ 10 pilots/);
  assert.match(view.content, /AI fill · 8/);
  await lobby.click('start');
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].laps, 1);
  assert.deepEqual(rounds[0].pilots, ['host', 'guest']);
  assert.match(view.header, /Race results/);
  assert.match(view.content, /AI.*AI.*Guest · AI takeover.*Host/);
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

test('the ten-seat grid never appends an eleventh racer', () => {
  const pilots = Array.from({ length: 10 }, (_, i) => ({ id: String(i) }));
  assert.equal(raceGrid(pilots, true), pilots);
  assert.throws(
    () => raceGrid([...pilots, { id: 'overflow' }], true),
    /roster/,
  );
});

test('timed search prefers the fullest compatible public room and falls back to hosting if it fills', async (t) => {
  let update,
    now = 0;
  t.mock.method(globalThis, 'setInterval', (fn) => {
    update = fn;
    return null;
  });
  t.mock.method(performance, 'now', () => now);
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
  const rows = [];
  const listing = (id, count, overrides = {}) =>
    rows.push({
      id,
      count,
      rules: JSON.stringify({
        host: id,
        track: 'alpine',
        laps: 1,
        version: 1,
        combat: true,
        private: false,
        phase: 'open',
        ai: true,
        ...overrides,
      }),
    });
  listing('full', 10);
  listing('private', 9, { private: true });
  listing('other', 9, { track: 'jackpot' });
  listing('pure', 9, { combat: false });
  listing('racing', 9, { phase: 'race' });
  listing('empty', 1);
  listing('best', 8);
  const calls = [];
  const platform = {
    status: { id: 'me', name: 'Me', sample: true },
    subscribe: () => () => {},
    bridge: {
      async lobby(action, arg) {
        if (action === 'feed') return rows;
        if (action === 'room')
          return {
            id: 'new',
            owner: 'me',
            members: [{ id: 'me', name: 'Me' }],
          };
        calls.push([action, arg]);
        return action !== 'join';
      },
    },
  };
  const lobby = createLobby({
    platform,
    tracks: () => [{ id: 'alpine' }, { id: 'jackpot' }],
    selected: () => 'alpine',
    shipId: () => 'shrike',
    sprint: () => true,
    updatePicker: () => {},
    focus: () => {},
  });
  t.after(() => lobby.dispose());
  lobby.mount(page, page);
  await lobby.click('find');
  await lobby.click('stop');
  now = 16000;
  update();
  assert.deepEqual(calls, []);
  await lobby.click('find');
  now += 16000;
  update();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls.slice(0, 3), [
    ['join', 'best'],
    ['leave', undefined],
    ['create', 'public'],
  ]);
});
