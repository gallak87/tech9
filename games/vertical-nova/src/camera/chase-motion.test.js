import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { chaseTuning } from './chase-profile.js';
import { createChaseMotion } from './chase-motion.js';
import { createCameraRig } from './index.js';

const frame = (angle = 0) => {
  const tangent = new T.Vector3(0, 0, 1);
  const quaternion = new T.Quaternion().setFromAxisAngle(tangent, angle);
  return {
    quaternion,
    tangent,
    up: new T.Vector3(0, 1, 0).applyQuaternion(quaternion),
    right: new T.Vector3(1, 0, 0).applyQuaternion(quaternion),
  };
};

test('local chase comparisons select camera and scenery independently', () => {
  assert.deepEqual(chaseTuning(''), {
    jump: 0.5,
    pull: 0.7,
    low: true,
    inertia: true,
    proximity: true,
  });
  assert.deepEqual(chaseTuning('?feel=stock'), {
    jump: 1,
    pull: 1,
    low: false,
    inertia: false,
    proximity: false,
  });
  assert.deepEqual(chaseTuning('?feel=low,inertia'), {
    jump: 1,
    pull: 1,
    low: true,
    inertia: true,
    proximity: false,
  });
  assert.deepEqual(chaseTuning('?feel=scenery'), {
    jump: 1,
    pull: 1,
    low: false,
    inertia: false,
    proximity: true,
  });
});

test('chase follows direction changes through roll, independent of sample rate and quaternion sign', () => {
  const play = (fps) => {
    const motion = createChaseMotion();
    let f;
    for (let i = 0; i <= fps / 2; i++) {
      const time = i / fps;
      f = frame(Math.PI - 0.1 + 0.4 * time);
      if (i % 2) f.quaternion.fromArray(f.quaternion.toArray().map((x) => -x));
      motion.update({ time, lateral: 10 * time, speed: 185 + 60 * time }, f);
    }
    return [motion.setback, motion.sideways, motion.up(f).dot(f.right)];
  };
  const result = play(60);
  assert.ok(result[0] > 0.5 && result[0] < 1.65);
  assert.ok(result[1] < -0.4 && result[1] > -1.55);
  assert.ok(result[2] > 0.02 && result[2] < 0.065);
  for (const rate of [30, 120, 144])
    play(rate).forEach((value, i) =>
      assert.ok(Math.abs(value - result[i]) < 1e-8),
    );
});

test('braking closes the gap, steady travel settles and discontinuities clear history', () => {
  const f = frame(),
    m = createChaseMotion();
  const state = { time: 0, speed: 200, lateral: 0, resetCount: 0 };
  const step = (t, v, x, surface) => {
    Object.assign(state, { time: t, speed: v, lateral: x });
    m.update(state, f, surface);
    return Math.hypot(m.sideways, m.setback);
  };
  step(0, 200, 0);
  const moving = step(0.1, 155, -2);
  assert.ok(m.setback < -1 && m.sideways > 0.5);
  assert.equal(step(0.1, 155, -2), moving);
  for (let i = 2; i <= 20; i++) step(i / 10, 155, -2);
  assert.ok(Math.hypot(m.setback, m.sideways) < 1e-5);
  assert.equal(step(2.1, 200, 2, 'ceiling'), 0);
  assert.ok(step(2.2, 190, 1, 'ceiling') > 0);
  state.resetCount++;
  assert.equal(step(2.3, 100, 0, 'ceiling'), 0);
  assert.equal(step(0, 300, 10, 'ceiling'), 0);
});

test('default chase adds inertia, retaining FOV and the reduced motion path', () => {
  const track = {
    sample(distance) {
      return {
        ...frame(distance * 0.002),
        position: new T.Vector3(0, 0, distance),
      };
    },
  };
  const run = (chaseInertia, reducedMotion) => {
    const camera = new T.PerspectiveCamera(61, 16 / 9);
    const rig = createCameraRig(camera, { chaseInertia });
    for (let i = 0; i < 20; i++) {
      const state = {
        time: i / 60,
        lateral: i / 5,
        speed: 130 + i,
        distance: i * 2,
      };
      rig.update(track, state, 1 / 60, { reducedMotion });
    }
    return camera;
  };
  const base = run(false, false),
    loaded = run(undefined, false);
  assert.equal(loaded.fov, base.fov);
  assert.ok(loaded.position.z < base.position.z - 0.3);
  assert.ok(loaded.position.x < base.position.x - 0.3);
  const a = run(false, true),
    b = run(true, true);
  assert.deepEqual(a.position, b.position);
  assert.ok(a.quaternion.equals(b.quaternion));
});
