import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../core/simulation.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import createLevel from './index.js';
import { sampleHelionThermal } from './thermal.js';

const dt = 1 / 120;
const settings = { difficulty: 'medium', steeringAssist: 0.3 };

async function setup(t) {
  const world = await createSimulationWorld(createLevel());
  const actors = createSimulationActors(world, { settings });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer({ equipment: true });
  const { devices } = actors.prepareRacing();
  const { track, dynamics } = world;
  return { runtime, devices, track, dynamics };
}

test('a stock Kestrel can cross from every Aegis to its weapon at cruise and boost', async (t) => {
  const { runtime, devices, track, dynamics } = await setup(t);
  const gates = devices.filter((d) => d.type !== 'vector');
  const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
  assert.equal(gates.length, 10);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      weapon = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.ok(weapon.lateral * shield.lateral < 0);
    const slope =
      (weapon.lateral - shield.lateral) / (weapon.distance - shield.distance);
    for (const boost of [false, true]) {
      const speed = boost ? boostSpeed : cruiseSpeed;
      const state = {
        ...createVehicleState('kestrel'),
        distance: shield.distance - 4,
        lateral: shield.lateral,
        heading: slope * 1.55,
        speed,
      };
      runtime.reset({ state });
      dynamics.reset();
      const collected = [];
      for (let j = 0; j < 220 && state.distance < weapon.distance + 6; j++) {
        const thermal = sampleHelionThermal(
          track,
          state.distance,
          state.lateral,
          state.time,
        );
        assert.equal(thermal.exposure, 0, weapon.id);
        const lane = track.sampleSurface(state.distance, state.lateral);
        const line =
          shield.lateral + (state.distance - shield.distance) * slope;
        const desired = slope + (line - state.lateral) / 28;
        const yaw =
          lane.curvature * state.speed + 13 * (desired - state.heading);
        const steer = Math.max(-1, Math.min(1, -yaw / 1.5));
        runtime.beginAdvance(state, { throttle: 1, boost, steer }, dt);
        dynamics.step(dt);
        for (const e of [
          ...runtime.finishAdvance(state),
          ...runtime.advanceInteractions(dt),
        ]) {
          assert.notEqual(e.type, 'impact', weapon.id);
          if (e.type === 'pickup-activate') collected.push(e.payload.deviceId);
        }
      }
      assert.deepEqual(
        collected,
        [shield.id, weapon.id],
        weapon.id + ' at ' + speed + ' m/s',
      );
      assert.equal(state.resetCount, 0);
    }
  }
});
