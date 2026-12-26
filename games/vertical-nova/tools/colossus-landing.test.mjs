import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import createLevel from '../src/levels/colossus/index.js';
import { createSimulationWorld } from '../src/core/simulation.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { landingZoneEnd } from '../src/physics/landing-zone.js';
import { createQuarry } from '../src/levels/colossus/environment/quarry.js';

const level = createLevel();
const world = await createSimulationWorld(level);
const { track, collisionWorld, dynamics } = world;
const quarry = createQuarry(track);
const gantry = track.jumps.find((jump) => jump.id === 'gantry-flight');
const dt = 1 / 120;
const drive = { throttle: 1, boost: true, steer: 0, brake: 0, airbrake: false };

test.after(() => {
  quarry.dispose();
  world.dispose();
});

test('quarry contacts follow the rendered benches under both shoulders and boosted runout of every jump', () => {
  for (const jump of track.jumps) {
    const frame = track.sample(jump.landingStart);
    const forward = frame.tangent.clone().setY(0).normalize();
    for (const distance of [
      jump.landingStart,
      jump.landingEnd,
      landingZoneEnd(track, jump) + 180,
    ]) {
      for (const side of [-1, 1]) {
        const position = frame.position
          .clone()
          .addScaledVector(forward, distance - jump.landingStart)
          .addScaledVector(frame.right, side * 100);
        position.y = quarry.heightAt(position.x, position.z);
        const pose = (lift) => ({
          position: position
            .clone()
            .addScaledVector(new T.Vector3(0, 1, 0), lift),
          quaternion: new T.Quaternion(),
        });
        const hit = collisionWorld.sweepHull(pose(12), pose(-12));
        const label = [jump.id, distance, side].join('/');
        assert.equal(hit?.shape.kind, 'terrain', label);
        const { x, y, z } = hit.point;
        assert.ok(Math.abs(y - quarry.heightAt(x, z)) < 0.01, label);
      }
    }
  }
});

test('a falling Gantry hull hits quarry rock without road grip or a playtest reset', (t) => {
  dynamics.reset();
  const runtime = level.createRuntime({
    ...world,
    presentation: false,
    playtest: level.playtests.jump,
  });
  t.after(() => runtime.dispose());
  const state = createVehicleState('kestrel');
  // Recreate the terminal fall after a boosted right-side bearing strike,
  // independently of intervening machinery that can now deflect it earlier.
  const frame = track.sample(gantry.landingStart);
  const position = frame.position
    .clone()
    .addScaledVector(frame.tangent, 507)
    .addScaledVector(frame.right, 64);
  position.y = quarry.heightAt(position.x, position.z) + 18;
  runtime.launch(state, {
    jump: gantry.id,
    position: position.toArray(),
    quaternion: frame.quaternion.toArray(),
    velocity: frame.tangent
      .clone()
      .multiplyScalar(214)
      .addScaledVector(frame.up, -86)
      .toArray(),
  });
  const events = [];
  for (let tick = 0; tick < 48; tick++) {
    events.push(...runtime.advance(state, drive, dt));
    const pose = runtime.pose(1),
      p = pose.position;
    assert.equal(pose.grounded, false);
    assert.ok(p.y >= quarry.heightAt(p.x, p.z) - 0.1);
  }
  assert.ok(
    events.some(
      ({ type, payload }) =>
        type === 'impact' && payload.contactKind === 'terrain',
    ),
  );
  assert.ok(!events.some(({ type }) => type === 'jump-transfer'));
});

test('a boosted miss on either side of Gantry stays above the quarry until normal recovery', () => {
  for (const side of [-1, 1]) {
    dynamics.reset();
    const runtime = level.createRuntime({ ...world, presentation: false });
    try {
      const state = {
        ...createVehicleState('kestrel'),
        distance: gantry.takeoff - 0.1,
        speed: getVehiclePace('kestrel', track.pace).boostSpeed,
        lateral: side * 16,
        heading: side * 0.16,
        lateralSpeed: side * 27,
      };
      runtime.reset({ state });
      let recoveryTick;
      const events = [];
      for (let tick = 0; tick < 720; tick++) {
        const input =
          recoveryTick == null
            ? drive
            : { ...drive, boost: false, steer: 0.07 };
        const emitted = runtime.advance(state, input, dt);
        events.push(...emitted);
        const transfer = emitted.find(({ type }) => type === 'jump-transfer');
        if (transfer) {
          assert.equal(transfer.payload.outcome, 'recovered');
          recoveryTick = tick;
        }
        const pose = runtime.pose(1),
          p = pose.position;
        assert.ok(p.y >= quarry.heightAt(p.x, p.z) - 0.1);
        if (recoveryTick == null) continue;
        assert.equal(pose.grounded, true);
        if (tick - recoveryTick >= 120) break;
      }
      assert.ok(
        events.some(
          ({ type, payload }) =>
            type === 'impact' && payload.contactKind === 'structure',
        ),
      );
      assert.ok(events.some(({ type }) => type === 'jump-miss'));
      assert.ok(recoveryTick > 0 && state.distance > gantry.recovery);
    } finally {
      runtime.dispose();
    }
  }
});
