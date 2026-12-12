import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { SHIPS } from '../ships/catalog.js';
import { nextDrivingCamera } from './cockpit.js';
import { createCameraRig } from './index.js';

test('one camera command visits the cockpit before the existing vista and chase', () => {
  let mode = 'chase';
  for (const next of ['cockpit', 'vista', 'chase']) {
    mode = nextDrivingCamera(mode);
    assert.equal(mode, next);
  }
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
