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
