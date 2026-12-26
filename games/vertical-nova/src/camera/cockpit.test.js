import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { SHIPS } from '../ships/catalog.js';
import { nextDrivingCamera } from './modes.js';
import { createCameraRig } from './index.js';
import { createPilotMotion } from './pilot-motion.js';

test('one camera command visits the cockpit before the existing vista and chase', () => {
  let mode = 'chase';
  for (const next of ['cockpit', 'vista', 'chase']) {
    mode = nextDrivingCamera(mode);
    assert.equal(mode, next);
  }
});

const straight = {
  tangent: new Vector3(0, 0, 1),
  right: new Vector3(1, 0, 0),
  up: new Vector3(0, 1, 0),
};

test('boost gives one bounded kick that settles even when held, then braking pulls forward', () => {
  for (const hz of [30, 60, 120]) {
    const motion = createPilotMotion();
    const state = { time: 0, speed: 75, boosting: false };
    motion.update(state, straight);
    let peak = 0;
    for (let i = 1; i <= 2 * hz; ++i) {
      state.time = i / hz;
      state.speed = 75 + 30 * Math.min(1, state.time);
      state.boosting = state.time > 0.4;
      motion.update(state, straight);
      const z = motion.offset.z;
      if (state.time === 0.4) assert.ok(z > 0.007 && z < 0.009);
      if (state.time <= 0.6) peak = Math.max(peak, z);
      assert.ok(z >= 0 && z <= 0.03);
    }
    assert.ok(peak > 0.024 && peak <= 0.03);
    assert.ok(motion.offset.z < 0.00001, 'no constant boost zoom');
    state.boosting = false;
    for (let i = 1; i <= hz / 3; ++i) {
      state.time = 2 + i / hz;
      state.speed -= 100 / hz;
      motion.update(state, straight);
    }
    assert.ok(motion.offset.z < -0.019 && motion.offset.z >= -0.02);
  }
});

test('the pilot responds to lateral load, bends and crests, independent of wheel input', () => {
  const motion = createPilotMotion();
  const state = { time: 0, speed: 0, steer: 1, lateralSpeed: 0 };
  motion.update(state, straight);
  state.time = 0.1;
  motion.update(state, straight);
  assert.equal(motion.offset.length(), 0);

  state.steer = 0;
  state.speed = 100;
  for (const side of [-1, 1]) {
    motion.reset();
    motion.update(state, straight);
    state.time += 0.1;
    state.lateralSpeed = side * 8;
    motion.update(state, straight);
    assert.ok(motion.offset.x * side > 0.01);
    state.lateralSpeed = 0;
    motion.reset();
    motion.update(state, straight);
    state.time += 0.1;
    const road = new Group();
    road.rotation.set(0.04, side * 0.08, 0);
    const rotate = (axis) => axis.clone().applyQuaternion(road.quaternion);
    motion.update(state, {
      tangent: rotate(straight.tangent),
      right: rotate(straight.right),
      up: rotate(straight.up),
    });
    assert.ok(motion.offset.x * side > 0.01);
    assert.ok(motion.offset.y > 0 && motion.offset.y <= 0.003);
  }
});

test('the world uses the same local eye travel as the cabin and freezes it on pause', () => {
  const camera = new PerspectiveCamera(66, 16 / 9);
  const rig = createCameraRig(camera);
  const subject = new Group();
  subject.rotation.set(0.1, 0.4, Math.PI);
  const options = { mode: 'cockpit', subject, roadFrame: straight };
  const state = { shipId: 'kestrel', time: 0, speed: 80, resetCount: 0 };
  const tick = (extra) =>
    rig.update(null, state, 1 / 60, { ...options, ...extra });
  tick();
  const seat = subject.worldToLocal(camera.position.clone());
  state.time = 0.1;
  state.lateralSpeed = -9;
  tick({ catapulting: true });
  const offset = rig.pilotOffset.clone();
  assert.ok(offset.x < -0.01 && offset.z > 0.02);
  const delta = subject.worldToLocal(camera.position.clone()).sub(seat);
  assert.ok(delta.multiply(new Vector3(-1, 1, -1)).distanceTo(offset) < 1e-8);
  tick({ paused: true });
  assert.ok(rig.pilotOffset.equals(offset));
  tick();
  assert.ok(rig.pilotOffset.equals(offset), 'same simulation tick');
  state.time += 0.02;
  tick({ reducedMotion: true });
  assert.equal(rig.pilotOffset.length(), 0);
  assert.ok(
    subject.worldToLocal(camera.position.clone()).distanceTo(seat) < 1e-8,
  );
  tick();
  state.time += 0.05;
  state.speed = 150;
  state.resetCount++;
  tick();
  assert.equal(rig.pilotOffset.length(), 0, 'recovery is not acceleration');
  state.time += 0.05;
  state.speed = 90;
  tick({ worldPose: { grounded: false } });
  assert.equal(rig.pilotOffset.length(), 0, 'no launch discontinuity');
  state.time += 0.05;
  state.speed = 95;
  tick({ worldPose: { grounded: false } });
  assert.ok(rig.pilotOffset.z > 0, 'thrust in flight');
  rig.reset();
  assert.equal(rig.pilotOffset.length(), 0);
});

test('each pilot sits inside its canopy and rolls with the interpolated ship', () => {
  const camera = new PerspectiveCamera(55, 16 / 9);
  const rig = createCameraRig(camera);
  const subject = new Group();
  const eyes = new Set();
  for (const { id: shipId } of SHIPS) {
    const state = { shipId, speed: 140 };
    subject.position.set(10, 30, -42);
    subject.rotation.set(0.3, -1.2, Math.PI);
    rig.reset();
    const options = { subject, mode: 'cockpit' };
    rig.update(null, state, 1 / 60, options);
    const eye = subject.worldToLocal(camera.position.clone());
    assert.ok(
      Math.abs(eye.x) < 1e-8 &&
        eye.y > 0.7 &&
        eye.y < 0.93 &&
        eye.z > 0 &&
        eye.z < 0.3,
    );
    eyes.add(eye.y.toFixed(3));
    // Check the downward sightline in ship space even when the track is inverted.
    const pitch = {
      kestrel: -0.171,
      shrike: -0.143,
      bastion: -0.039,
      needle: -0.163,
    }[shipId];
    const axis = new Vector3(
      0,
      Math.sin(pitch),
      Math.cos(pitch),
    ).applyQuaternion(subject.quaternion);
    const up = new Vector3(
      0,
      Math.cos(pitch),
      -Math.sin(pitch),
    ).applyQuaternion(subject.quaternion);
    assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(axis) < 1e-8);
    assert.ok(camera.up.distanceTo(up) < 1e-8);
    const position = camera.position.clone();
    const rotation = camera.quaternion.clone();
    subject.position.x += 5;
    rig.update(null, state, 1 / 60, { ...options, paused: true });
    assert.ok(camera.position.equals(position));
    const feedback = {
      position: [0.05, 0.05, 0.05],
      rotation: [0.15, 0.1, 0.12],
      fov: 3,
    };
    rig.update(null, state, 1 / 60, {
      ...options,
      feedback,
      reducedMotion: true,
    });
    assert.ok(camera.position.distanceTo(position.setX(position.x + 5)) < 1e-8);
    assert.ok(camera.quaternion.equals(rotation));
    assert.equal(camera.fov, 66);
    rig.update(null, state, 1 / 60, { ...options, feedback });
    assert.ok(camera.fov > 66);
    assert.ok(camera.position.distanceTo(position) > 0);
  }
  assert.equal(eyes.size, SHIPS.length);
});
