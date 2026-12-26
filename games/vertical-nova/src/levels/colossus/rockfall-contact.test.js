import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState } from '../../physics/index.js';
import { createColossusTrack } from './track/model.js';
import { createColossusRuntime } from './runtime.js';
import { ROCK_PERIOD, ROCK_RULES } from './rockfall.js';

test('a second boulder breaks during cooldown without another penalty or extending the cooldown', () => {
  const track = createColossusTrack();
  const runtime = createColossusRuntime({ track });
  const state = Object.assign(createVehicleState('kestrel'), {
    distance: track.length + 7710,
    time: 16 * ROCK_PERIOD + 0.1,
    lateral: -16,
    speed: 180,
  });
  try {
    runtime.reset({ state });
    const events = [];
    for (let i = 0; i < 70; i++)
      events.push(...runtime.advance(state, { throttle: 1 }, 1 / 120));

    const { broken, last } = runtime.readFrame().rockfall;
    assert.equal(broken.length, 2);
    const [first, second] = broken;
    assert.notEqual(first.key, second.key);
    assert.ok(second.time > first.time);
    assert.ok(second.time - first.time < ROCK_RULES.cooldown);
    assert.deepEqual(last, first);
    const hits = events.filter((e) => e.payload?.source === 'colossus-rock');
    assert.deepEqual(
      hits.map((e) => e.payload.collider),
      [first.key],
    );
  } finally {
    runtime.dispose();
  }
});
