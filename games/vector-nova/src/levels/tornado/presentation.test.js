import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createCameraRig } from '../../camera/index.js';
import { getCollisionHull } from '../../ships/collision-hulls.js';
import { createVehicleState } from '../../physics/index.js';
import createLevel from './index.js';

test('the chase eye clears all three lips and keeps both receiver lights visible at speed', () => {
  const level = createLevel(),
    track = level.createTrack();
  const { min, max } = getCollisionHull('kestrel').bounds;
  const bounds = new T.Box3(new T.Vector3(...min), new T.Vector3(...max));
  for (const jump of track.jumps)
    for (const speed of [112, 195]) {
      const camera = new T.PerspectiveCamera(
        61,
        16 / 9,
        level.renderer.near,
        17000,
      );
      const subject = new T.Object3D(),
        rig = createCameraRig(camera, level.camera, bounds);
      const state = { ...createVehicleState('kestrel'), speed };
      const end = jump.takeoff - 4;
      for (let i = Math.ceil((365 * 60) / speed); i >= 0; i--) {
        state.distance = end - (i * speed) / 60;
        const f = track.sample(state.distance);
        subject.position.copy(f.position).addScaledVector(f.up, 1.15);
        subject.quaternion.copy(f.quaternion);
        rig.update(track, state, 1 / 60, { mode: 'chase', subject });
      }
      camera.updateMatrixWorld();
      const from = track.sample(jump.takeoff),
        to = track.sample(jump.landingStart);
      const setback = from.position
        .clone()
        .sub(camera.position)
        .dot(from.tangent);
      const atLip = camera.position
        .clone()
        .lerp(to.position, setback / (setback + jump.gap));
      assert.ok(atLip.y > from.position.y, jump.id + ' sightline');
      for (const direction of [-1, 1]) {
        const light = to.position
          .clone()
          .addScaledVector(to.right, direction * 27.3)
          .addScaledVector(to.up, 11)
          .project(camera);
        assert.ok(
          Math.abs(light.x) < 1 && Math.abs(light.y) < 1 && light.z < 1,
          jump.id + ' receiver',
        );
      }
    }
});
