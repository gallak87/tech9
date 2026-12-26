import test from 'node:test';
import assert from 'node:assert/strict';
import { createRaceLink, decode } from './race.js';

test('a slow pilot delays green, clocks align, controls are validated and host decides the finish', (t) => {
  let time = 0;
  const players = ['h', 'c'].map((id) => ({ id, name: id, ship: 'shrike' }));
  const rules = {
    host: 'h',
    version: 2,
    laps: 1,
    track: 'jackpot',
    combat: false,
    ai: false,
  };
  const links = [],
    end = [];
  players.forEach(({ id }, i) => {
    const platform = {
      status: { id },
      subscribe: () => () => {},
      bridge: {
        send(to, data) {
          links[+!!(to === 'c')].receive({ type: 'packet', from: id, data });
        },
      },
    };
    links.push(
      createRaceLink({
        platform,
        room: 'room',
        rules,
        players,
        now: () => time + i * 2100,
        onEnd: (r) => end.push(r),
      }),
    );
  });
  t.after(() => links.forEach((l) => l.dispose()));
  const [host, client] = links;
  host.loaded();
  client.pulse();
  host.pulse();
  assert.equal(host.green, null);
  client.loaded();
  host.pulse();
  assert.equal(client.green, host.green + 2100);
  time = 4000;
  assert.equal(client.countdown(), 0);
  const control = {
    throttle: 1,
    brake: 0,
    steer: 0.2,
    boost: true,
    airbrake: false,
  };
  client.step({ tick: 3, control });
  assert.deepEqual(
    host.field.control({ opponent: { specification: { slot: 1 } } }),
    control,
  );
  assert.equal(decode([1, 0, 5, 0, 1]), null);
  const state = {
    distance: 100,
    lateral: 0,
    heading: 0,
    speed: 100,
    energy: 90,
  };
  const body = [0, 1, 2, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0];
  const dynamics = { networkBodies: () => [body, body] };
  const racers = {
    opponents: [{ state }],
    snapshot: () => ({
      standings: ['rook', 'player'].map((id) => ({
        id,
        finished: true,
        totalTime: 61,
        valid: true,
      })),
    }),
  };
  host.step({ tick: 5, control, racers, state, dynamics });
  assert.equal(client.tick, 5);
  assert.equal(end.length, 2);
  assert.deepEqual(end[0], end[1]);
  assert.equal(end[0].rows[0].slot, 1);
});

for (const humans of [2, 3, 4])
  test(`${humans} pilots fill ten grid slots and finish in host order`, (t) => {
    const players = Array.from({ length: humans }, (_, i) => ({
      id: 'p' + i,
      ship: 'shrike',
      name: 'Pilot ' + i,
    }));
    let time = 0;
    const links = [],
      results = [];
    for (const { id } of players)
      links.push(
        createRaceLink({
          players,
          room: 'round',
          rules: {
            version: 1,
            host: 'p0',
            ai: true,
            laps: 2,
            combat: false,
            track: 'jackpot',
          },
          platform: {
            status: { id },
            subscribe: () => () => {},
            bridge: {
              send(to, data) {
                const guest = players.findIndex((p) => p.id === to);
                assert.ok(guest >= 0, 'only humans are network peers');
                links[guest].receive({ type: 'packet', data, from: id });
              },
            },
          },
          now: () => time,
          onEnd: (result) => results.push(result),
        }),
      );
    t.after(() => links.forEach((link) => link.dispose()));
    for (const link of links) {
      assert.equal(link.field.opponents.length, 9);
      assert.equal(new Set(Object.keys(link.field.grid)).size, 10);
      link.loaded();
    }
    const host = links[0];
    host.pulse();
    assert.ok(links.every((link) => link.green === 3650));
    const control = {
      throttle: 1,
      brake: 0,
      steer: 0.15,
      boost: false,
      airbrake: false,
    };
    time = 6000;
    for (const link of links.slice(1)) link.pulse();
    host.pulse();
    time = 12000;
    for (const link of links.slice(1)) {
      link.pulse();
      link.step({ tick: 3, control });
    }
    host.pulse();
    assert.equal(results.length, 0, 'bots do not trigger peer timeouts');
    const { field } = host;
    const bot = { ...control, steer: -0.4 };
    const state = {
      distance: 20,
      lateral: 1,
      heading: 0,
      speed: 30,
      energy: 98,
    };
    const opponents = field.opponents.map((specification) => ({
      specification,
      state,
    }));
    for (const opponent of opponents) {
      const command = field.control({ opponent, defaultControl: bot });
      assert.deepEqual(
        command,
        opponent.specification.slot >= humans ? bot : control,
      );
    }
    const bodies = Array.from({ length: 10 }, () => [
      0, 1, 2, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0,
    ]);
    const standings = Object.keys(field.grid)
      .map((id, i) => ({ id, finished: true, valid: true, totalTime: 90 - i }))
      .reverse();
    host.step({
      tick: 5,
      state,
      control,
      dynamics: { networkBodies: () => bodies },
      racers: { opponents, snapshot: () => ({ standings }) },
    });
    assert.equal(results.length, humans);
    for (const result of results)
      assert.deepEqual(
        result.rows.map((row) => row.slot),
        [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
      );
    for (const link of links.slice(1)) {
      assert.equal(link.tick, 5);
      for (const specification of link.field.opponents)
        if (specification.slot >= humans)
          assert.deepEqual(
            link.field.control({
              opponent: { specification },
              defaultControl: control,
            }),
            bot,
          );
    }
  });

for (const loss of ['quit', 'membership', 'timeout'])
  test(`guest ${loss} transfers control once, preserves slots and lets the other pilots finish`, (t) => {
    const players = ['host', 'guest', 'other'].map((id) => ({
      id,
      ship: 'shrike',
      name: id,
    }));
    const rules = {
      host: 'host',
      version: 1,
      laps: 1,
      track: 'jackpot',
      combat: true,
      ai: false,
    };
    const links = new Map(),
      results = new Map();
    let time = 0;
    for (const { id } of players) {
      links.set(
        id,
        createRaceLink({
          players,
          rules,
          room: 'r',
          now: () => time,
          platform: {
            status: { id },
            subscribe: () => () => {},
            bridge: {
              send(to, data) {
                links.get(to).receive({ type: 'packet', from: id, data });
              },
            },
          },
          onEnd: (r) => results.set(id, r),
        }),
      );
    }
    t.after(() => links.forEach((link) => link.dispose()));
    const [host, guest, other] = links.values();
    host.loaded();
    other.loaded();
    const room = {
      id: 'r',
      owner: 'host',
      members: players.filter((p) => p.id !== 'guest'),
    };
    if (loss === 'membership') host.checkRoom(room);
    else guest.loaded();
    host.pulse();
    assert.equal(other.green, 3650);
    time = 4000;
    if (loss === 'quit') guest.leave();
    if (loss === 'timeout') {
      other.pulse();
      time = 11000;
      host.pulse();
    }
    other.checkRoom(room);
    assert.equal(host.humans, 2);
    assert.equal(host.bots, 1);
    assert.equal(results.has('host') || results.has('other'), false);
    const control = {
      throttle: 1,
      steer: 0.1,
      brake: 0,
      boost: false,
      airbrake: false,
    };
    const ai = { ...control, steer: 0.5 };
    const state = {
      distance: 50,
      lateral: 0,
      heading: 0,
      speed: 100,
      energy: 80,
    };
    const runtime = { networkPickups: () => [1, 0, 0, 0] };
    const opponents = host.field.opponents.map((specification) => ({
      specification,
      state,
      runtime,
    }));
    // A delayed input and a second loss notification must not change ownership.
    host.receive({
      type: 'packet',
      from: 'guest',
      data: JSON.stringify(['r/1', 'input', [100, [1, 0, 0, 0, 0]]]),
    });
    host.checkRoom(room);
    other.step({ tick: 3, control });
    assert.equal(
      host.field.control({ opponent: opponents[0], defaultControl: ai }),
      ai,
    );
    assert.deepEqual(
      host.field.control({ opponent: opponents[1], defaultControl: ai }),
      control,
    );
    const standings = Object.keys(host.field.grid).map((id) => ({
      id,
      finished: false,
      valid: true,
      totalTime: 60,
    }));
    const frame = {
      runtime,
      state,
      control,
      dynamics: {
        networkBodies: () =>
          players.map(() => [0, 1, 2, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]),
      },
      racers: { opponents, snapshot: () => ({ standings }) },
    };
    host.step({ ...frame, tick: 5 });
    assert.equal(other.bots, 1);
    assert.equal(other.humans, 2);
    assert.equal(other.tick, 5);
    for (const row of standings) row.finished = true;
    host.step({ ...frame, tick: 10 });
    assert.deepEqual(results.get('host'), results.get('other'));
    assert.deepEqual(
      results.get('host').rows.map((r) => r.takeover),
      [false, true, false],
    );
  });

test('a change of lobby owner ends the race for guests', (t) => {
  let result;
  const players = [{ id: 'host' }, { id: 'guest' }];
  const link = createRaceLink({
    players,
    room: 'r',
    rules: { host: 'host', version: 1 },
    platform: { status: players[1], subscribe: () => () => {} },
    onEnd: (r) => {
      result = r;
    },
  });
  t.after(() => link.dispose());
  link.checkRoom({ id: 'r', owner: 'guest', members: [players[1]] });
  assert.match(result.message, /Lost connection/);
});
