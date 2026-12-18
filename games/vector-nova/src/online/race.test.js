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
  test(`${humans} pilots fill four grid slots and finish in host order`, (t) => {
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
      assert.equal(link.field.opponents.length, 3);
      assert.equal(new Set(Object.keys(link.field.grid)).size, 4);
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
    const bodies = Array.from({ length: 4 }, () => [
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
        [3, 2, 1, 0],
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
