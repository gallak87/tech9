import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createCameraRig } from '../../camera/index.js';
import { getCollisionHull } from '../../ships/collision-hulls.js';
import { createVehicleState } from '../../physics/index.js';
import { createStorm } from './environment/storm/index.js';
import { hazardZones, sampleVortex } from './hazards.js';
import { prairieLand } from './environment/land.js';
import createLevel from './index.js';

function projectColumn(mesh, height, camera) {
  const lean = mesh.material.uniforms.lean.value;
  return new T.Vector3(lean.x * height, height, lean.y * height)
    .multiply(mesh.scale)
    .add(mesh.position)
    .project(camera);
}

test('the launch and both sides of the basin frame the storm in the driving view', (t) => {
  const level = createLevel(),
    track = level.createTrack();
  const storm = createStorm({ track, heightAt: prairieLand(track).heightAt });
  t.after(() => storm.dispose());
  const { min, max } = getCollisionHull('kestrel').bounds;
  const camera = new T.PerspectiveCamera(
    61,
    16 / 9,
    level.renderer.near,
    17000,
  );
  const rig = createCameraRig(
    camera,
    level.camera,
    new T.Box3(new T.Vector3(...min), new T.Vector3(...max)),
  );
  const subject = new T.Object3D();
  for (const [distance, label] of [
    [0, 'volumetric prairie twister'],
    [580, 'Freight wedge'],
    [6150, 'Spillway rope'],
    [7330, 'Freight wedge'],
    [8150, 'Freight wedge'],
    [9900, 'Spillway rope'],
  ]) {
    const column = storm.group.getObjectByName('Tornado Alley / ' + label);
    const f = track.sample(distance);
    subject.position.copy(f.position).addScaledVector(f.up, 1.15);
    subject.quaternion.copy(f.quaternion);
    rig.reset();
    rig.update(
      track,
      { distance, lateral: 0, speed: distance ? 224 : 0 },
      1 / 60,
      { subject },
    );
    camera.updateMatrixWorld();
    for (const lap of [1, 2]) {
      storm.update({ lap, distance, camera });
      assert.ok(column.visible && column.material.uniforms.opacity.value > 0.9);
      for (const h of [105, 205]) {
        const p = projectColumn(column, h, camera);
        assert.ok(
          Math.abs(p.x) < 0.86 && Math.abs(p.y) < 0.85 && p.z < 1,
          label + ' at ' + distance,
        );
      }
    }
  }
});

test('the chase eye frames the Highline twister and clears all three lips to show the landing lights at speed', (t) => {
  const level = createLevel(),
    track = level.createTrack();
  const { heightAt } = prairieLand(track);
  const storm = createStorm({ track, heightAt });
  t.after(() => storm.dispose());
  const vortex = storm.group.getObjectByName(
    'Tornado Alley / volumetric prairie twister',
  );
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
        // The column should stay beside the racing line throughout the reveal,
        // even after the storm has drifted during lap one.
        if (jump.id === 'highline' && end - state.distance <= 125) {
          camera.updateMatrixWorld();
          for (const lap of [1, 2]) {
            storm.update({ lap, distance: state.distance });
            for (const h of [40, 200]) {
              const p = projectColumn(vortex, h, camera);
              assert.ok(
                p.x > 0.12 && p.x < 0.82 && Math.abs(p.y) < 0.92 && p.z < 1,
                'Highline funnel',
              );
            }
          }
        }
      }
      camera.updateMatrixWorld();
      const from = track.sample(jump.takeoff),
        to = track.sample(jump.landingStart);
      const setback = from.position
        .clone()
        .sub(camera.position)
        .dot(from.tangent.clone().setY(0).normalize());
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

test('a wipeout orbits the displayed ship, clears the bank and returns to the original chase path', (t) => {
  const level = createLevel();
  const track = level.createTrack();
  const { min, max } = getCollisionHull('kestrel').bounds;
  const bounds = new T.Box3(new T.Vector3(...min), new T.Vector3(...max));
  const subject = new T.Group();
  const runtime = level.createRuntime({ track });
  t.after(() => runtime.dispose());
  const row = hazardZones(track).find((zone) => zone.id === 'ridge-g');
  const state = createVehicleState();
  const makeView = () => {
    const camera = new T.PerspectiveCamera(
      61,
      16 / 9,
      level.renderer.near,
      17000,
    );
    const rig = createCameraRig(camera, level.camera, bounds);
    return {
      camera,
      advance(options) {
        rig.update(track, state, 1 / 60, { subject, ...options });
        camera.updateMatrixWorld();
      },
    };
  };
  const samePose = (a, b) => {
    assert.ok(a.position.distanceTo(b.position) < 1e-7);
    assert.ok(a.quaternion.angleTo(b.quaternion) < 1e-7);
  };
  // At this change of bank a flat orbit runs into the next guardrail.
  for (const lap of [1, 2]) {
    const base = makeView(),
      turning = makeView();
    // Reduced motion uses a narrower field of view and its own hull framing.
    const steady = makeView(),
      reduced = makeView();
    const v = sampleVortex(row, 0, lap, lap === 1 ? 1 : 0);
    Object.assign(state, createVehicleState(), {
      distance: (lap - 1) * track.length + row.distance - 1,
      lateral: v.lateral,
      speed: 214,
    });
    runtime.reset({ state });
    const step = () =>
      runtime.advance(state, { throttle: 1, steer: 0 }, 1 / 120);
    assert.ok(step().some((e) => e.type === 'tornado-core'));
    for (let i = 0; i <= 48; i++) {
      const f = track.sample(state.distance);
      const { cameraOrbit, visualYaw } = runtime.readFrame();
      subject.position
        .copy(f.position)
        .addScaledVector(f.right, state.lateral)
        .addScaledVector(f.up, 0.72);
      subject.quaternion.copy(f.quaternion);
      subject.rotateY(visualYaw);
      base.advance({});
      turning.advance({ cameraOrbit });
      reduced.advance({ cameraOrbit, reducedMotion: true });
      steady.advance({ reducedMotion: true });
      samePose(steady.camera, reduced.camera);
      if (i === 21) {
        const offset = turning.camera.position.clone().sub(subject.position);
        assert.ok(offset.dot(f.tangent) > 8);
        assert.ok(offset.dot(f.up) > 9);
        const projected = subject.position.clone().project(turning.camera);
        assert.ok(Math.abs(projected.x) < 0.86 && Math.abs(projected.y) < 0.6);
        const frozen = turning.camera.clone();
        turning.advance({ paused: true });
        samePose(turning.camera, frozen);
      }
      if (i === 48) {
        assert.equal(cameraOrbit, null);
        samePose(base.camera, turning.camera);
      }
      step();
      step();
    }
  }
});
