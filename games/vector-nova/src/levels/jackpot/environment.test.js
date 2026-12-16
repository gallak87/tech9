import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createJackpotTrack } from './track/model.js';
import { createBoulevard } from './environment/index.js';
import { foundations } from './environment/foundations.js';

const track = createJackpotTrack();

test('the roulette show and drum recoil follow the race clock and live motion settings', (t) => {
  const env = createBoulevard({ track });
  t.after(() => env.dispose());
  const wheel = env.group.getObjectByName(
    'Jackpot / 37 enamel pockets with radial brass dividers',
  );
  const drum = env.group.getObjectByName('Jackpot / drum-1 / spade');
  const rest = drum.position.y;
  const hit = { id: 'drum-1', time: 1, distance: 234 };
  const frame = {
    time: 1.06,
    state: { distance: 240 },
    motion: { motion: { bumper: hit } },
  };
  env.update(frame);
  assert.notEqual(wheel.rotation.y, 0);
  const spin = wheel.rotation.y;
  assert.ok(drum.position.y < rest);
  assert.ok(drum.material.uniforms.strike.value > 0.5);
  env.update({ ...frame, settings: { quality: 'low', reducedMotion: true } });
  assert.equal(drum.position.y, rest);
  assert.ok(drum.material.uniforms.strike.value > 0);
  assert.ok(Math.abs(wheel.rotation.y) < 1e-6);
  env.update({ ...frame, settings: { quality: 'high' }, reset: true });
  assert.equal(wheel.rotation.y, spin);
  env.update({ time: 0, reset: true });
  assert.equal(drum.position.y, rest);
  assert.equal(drum.material.uniforms.strike.value, 0);
});

test('the pier capitals follow both shoulders under the banked deck', () => {
  const point = new Vector3();
  const rows = foundations(track).filter((p) => p.kind === 'pier');
  let i = 0;
  for (const { start, end } of track.supportedRanges) {
    const count = Math.ceil((end - start) / 57);
    for (let j = 0; j < count; j++) {
      const f = track.sample(start + ((end - start) * (j + 0.5)) / count);
      if (f.up.y < 0.52) continue;
      const pier = rows[i++];
      for (const side of [-0.5, 0.5])
        for (const end of [-0.5, 0.5]) {
          point.set(side, 0.5, end).applyMatrix4(pier.matrix);
          const depth = point.sub(f.position).dot(f.up);
          assert.ok(
            depth < -3.5 && depth > -3.8,
            pier.id + ' must meet underside',
          );
          assert.ok(
            point.set(side, -0.5, end).applyMatrix4(pier.matrix).y < 0.001,
            pier.id + ' footprint',
          );
        }
    }
  }
  assert.equal(rows.length, i);
});
