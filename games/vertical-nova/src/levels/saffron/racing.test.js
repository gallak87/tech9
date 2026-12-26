import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceSession } from '../../core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../core/simulation.js';
import {
  createVehicleState,
  getVehiclePace,
  STEERING_ASSIST,
} from '../../physics/index.js';
import { createRace } from '../../race/index.js';
import { getShip } from '../../ships/catalog.js';
import createLevel from './index.js';

test('Saffron native Kestrel takes every gate pair and lands both edges at racing speeds', async (t) => {
  const world = await createSimulationWorld(createLevel({}));
  const { track, dynamics } = world;
  const actors = createSimulationActors(world, {
    settings: { steeringAssist: STEERING_ASSIST, difficulty: 'hard' },
  });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer({ equipment: true });
  const { devices } = actors.prepareRacing();
  const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
  function start(scenario, initial) {
    const state = { ...createVehicleState('kestrel'), ...initial };
    const race = createRace(track, { rulesId: runtime.rulesId, untimed: true });
    dynamics.reset();
    runtime.reset({ reason: 'scenario', state, scenario, seed: 7 });
    race.placeScenario(state.distance);
    const boost = state.speed === boostSpeed;
    return {
      state,
      tick: (steer = 0) =>
        advanceSession({
          state,
          input: { throttle: 1, steer, boost, brake: 0, airbrake: false },
          dt: 1 / 120,
          runtime,
          race,
          dynamics,
          presentation: false,
          emit: () => {},
        }),
    };
  }
  const gates = devices.filter((d) => d.type !== 'vector');
  assert.equal(gates.length, 8);
  const { turn } = getShip('kestrel').handling;
  for (let i = 0; i < gates.length; i += 2)
    for (const speed of [cruiseSpeed, boostSpeed]) {
      const [shield, weapon] = gates.slice(i, i + 2);
      assert.equal(shield.type, 'aegis');
      assert.equal(weapon.lateral, -shield.lateral);
      const { state, tick } = start('pair', {
        distance: shield.distance - 7,
        lateral: shield.lateral,
        heading: Math.sign(weapon.lateral) * 0.08,
        speed,
      });
      const collected = [];
      for (let k = 0; k < 250 && state.distance < weapon.distance + 10; k++) {
        // Aim across the arch, compensating for drift and steering into the bank.
        const lane = track.sampleSurface(state.distance, state.lateral);
        const aim = Math.atan2(
          weapon.lateral - state.lateral,
          Math.max(36, weapon.distance - state.distance),
        );
        const slip =
          state.heading - Math.atan2(state.lateralSpeed, state.speed);
        const correction = 8 * (state.heading - aim - 0.7 * slip);
        const steer = Math.max(
          -1,
          Math.min(
            1,
            (-lane.curvature * state.speed + correction) / (1.5 * turn),
          ),
        );
        for (const e of tick(steer)) {
          assert.notEqual(e.type, 'impact', weapon.id);
          if (e.type === 'pickup-activate') collected.push(e.payload.deviceId);
        }
      }
      assert.deepEqual(
        collected,
        [shield.id, weapon.id],
        weapon.id + ' at ' + speed,
      );
      assert.equal(state.resetCount, 0);
    }
  for (const [i, jump] of track.jumps.entries())
    for (const speed of [0.7 * cruiseSpeed, cruiseSpeed, boostSpeed])
      for (const lateral of [-22, 0, 22]) {
        const scenario = 'jump' + (i + 1) + '-success';
        const { state, tick } = start(scenario, {
          ...track.scenarios[scenario],
          speed,
          lateral,
        });
        let launch, landing;
        for (let k = 0; k < 540 && !landing; k++) {
          for (const e of tick()) {
            if (e.type === 'jump-launch') launch = k;
            assert.notEqual(e.type, 'jump-miss');
            assert.notEqual(e.type, 'impact');
            if (e.type === 'jump-transfer') {
              assert.equal(e.payload.outcome, 'landed');
              landing = k;
            }
          }
        }
        const seconds = (landing - launch) / 120;
        assert.ok(
          Math.abs(seconds - [2.4, 1.525][i]) < 0.12,
          jump.name + ' at ' + speed,
        );
        assert.ok(
          state.distance > jump.landingStart &&
            state.distance < jump.landingEnd,
        );
        assert.ok(Math.abs(state.lateral - lateral) < 0.05);
      }
});
