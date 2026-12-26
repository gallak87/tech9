import assert from 'node:assert/strict';
import test from 'node:test';
import { MathUtils } from 'three';
import { VEHICLE_HULL } from '../../physics/hull.js';
import {
  createVehicleState,
  getVehiclePace,
  STEERING_ASSIST,
} from '../../physics/index.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { createDeviceRuntime } from '../../pickups/runtime.js';
import { getShip } from '../../ships/catalog.js';
import createNightweir from './index.js';

const dt = 1 / 120;
const { turn, grip } = getShip('needle').handling;

// Use one line for all pairs. Look a fraction of a second into the bank
// reversal and compensate for sideways drift, as in the shared driver.
// Only the ordinary steering input reaches the ship.
function crossTo(track, state, lateral) {
  const { speed, distance, heading } = state;
  const frame = track.sample(distance + speed * 0.07);
  const load = -0.75 * frame.curvature * speed ** 2 - 9.81 * frame.right.y;
  const drift = load / (7.2 * grip);
  const sideways = (lateral - state.lateral) * 3.5;
  const aim = Math.asin(
    MathUtils.clamp((sideways - drift) / speed, -0.45, 0.45),
  );
  const correction = (10 * (aim - heading)) / (1 - STEERING_ASSIST);
  return MathUtils.clamp(
    (-frame.curvature * speed - correction) / (1.5 * turn),
    -1,
    1,
  );
}

test('a stock Needle collects every shield and weapon pair at cruise and boost', async (t) => {
  const level = createNightweir();
  const track = level.createTrack();
  const devices = level.racing.createDevices(track);
  const gates = devices.filter(({ type }) => type !== 'vector');
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const motion = level.racing.createMotion({
    track,
    collisionWorld,
    dynamics,
    presentation: false,
  });
  const runtime = createDeviceRuntime({ track, devices, motion });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
    collisionWorld.dispose();
  });

  const { cruiseSpeed, boostSpeed } = getVehiclePace('needle', track.pace);
  assert.equal(gates.length, 14);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i];
    const weapon = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.ok(['arc', 'repulsor', 'ion'].includes(weapon.type));
    assert.equal(weapon.lateral, -shield.lateral);
    for (const gate of [shield, weapon]) {
      assert.ok(
        Math.abs(gate.lateral) > gate.width / 2 + VEHICLE_HULL.halfWidth,
        gate.id + ' leaves the centre clear',
      );
    }

    for (const boost of [false, true]) {
      const speed = boost ? boostSpeed : cruiseSpeed;
      const label = weapon.id + ' at ' + speed + ' m/s';
      const state = {
        ...createVehicleState('needle'),
        distance: shield.distance - 18,
        lateral: shield.lateral,
        speed,
      };
      dynamics.reset();
      runtime.reset({ state });
      const collected = [];
      const end = weapon.distance + weapon.length / 2 + VEHICLE_HULL.halfLength;
      for (let tick = 0; tick < 300 && state.distance < end; tick++) {
        const steer = crossTo(track, state, weapon.lateral);
        runtime.beginAdvance(state, { throttle: 1, boost, steer }, dt);
        dynamics.step(dt);
        for (const event of runtime.finishAdvance(state)) {
          assert.notEqual(event.type, 'impact', label);
          if (event.type === 'pickup-activate')
            collected.push(event.payload.deviceId);
        }
        assert.equal(runtime.pose(1).grounded, true, label);
      }
      assert.deepEqual(collected, [shield.id, weapon.id], label);
      assert.ok(state.distance >= end, label);
      assert.equal(state.resetCount, 0, label);
    }
  }
});
