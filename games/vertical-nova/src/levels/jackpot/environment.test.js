import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createJackpotTrack } from './track/model.js';
import { createBoulevard } from './environment/index.js';
import { foundations } from './environment/foundations.js';

const track = createJackpotTrack();

test('the roulette show and drum recoil follow the race clock and live motion settings', (t) => {
  let showTime;
  const env = createBoulevard({
    track,
    onShowTime: (time) => (showTime = time),
  });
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
    motion: { bumper: hit },
  };
  env.update(frame);
  assert.notEqual(wheel.rotation.y, 0);
  const spin = wheel.rotation.y;
  assert.equal(spin, -0.139 * showTime);
  assert.ok(drum.position.y < rest);
  assert.ok(drum.material.uniforms.strike.value > 0.5);
  env.update({ ...frame, settings: { quality: 'low', reducedMotion: true } });
  assert.equal(drum.position.y, rest);
  assert.ok(drum.material.uniforms.strike.value > 0);
  assert.ok(Math.abs(wheel.rotation.y) < 1e-6);
  env.update({ ...frame, settings: { quality: 'high' }, reset: true });
  assert.equal(wheel.rotation.y, spin);
  env.update({ time: 0, state: { distance: 0 }, reset: true });
  assert.equal(drum.position.y, rest);
  assert.equal(drum.material.uniforms.strike.value, 0);
});

test('the ball runs beside the first three bumpers every lap, clear of the road', (t) => {
  let showTime;
  const env = createBoulevard({
    track,
    onShowTime: (time) => (showTime = time),
  });
  t.after(() => env.dispose());
  const ball = env.group.getObjectByName('Jackpot / polished ivory ball');
  const radius = ball.geometry.boundingSphere.radius;
  assert.ok(radius >= 10);
  const station = track.landmarks.roulette + 135;
  const road = track.sample(station);
  assert.ok(station > track.bumpers[2].distance);
  const sample = (distance, time, reducedMotion = false) => {
    env.update({ time, state: { distance }, settings: { reducedMotion } });
    if (reducedMotion) assert.equal(showTime, 0);
    return ball.getWorldPosition(new Vector3());
  };
  const first = sample(station, 3.8);
  const second = sample(track.length + station, 76.3);
  assert.ok(first.distanceTo(second) < 1e-6);
  const offset = first.clone().sub(road.position);
  assert.ok(Math.abs(offset.dot(road.tangent)) < 0.1);
  const clearance = offset.dot(road.right) - track.width / 2 - radius;
  assert.ok(clearance > 5 && clearance < 10);
  assert.ok(sample(station, 127).distanceTo(first) < 1e-6);
  const before = sample(track.length - 0.01, 62);
  const after = sample(track.length + 0.01, 62.001);
  assert.ok(before.distanceTo(after) < 0.01);
  assert.ok(sample(130, 2, true).equals(sample(465, 7, true)));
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
