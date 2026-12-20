import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulationWorld } from '../../core/simulation.js';
import { advanceSession } from '../../core/session-runtime.js';
import {
  captureSimulationCheckpoint,
  restoreSimulationCheckpoint,
} from '../../core/simulation-checkpoint.js';
import { createRace } from '../../race/index.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { vehicleHandling } from '../../ships/catalog.js';
import { getRacerControl } from '../../race/ai-driver.js';
import createLevel from './index.js';

const dt = 1 / 120;
const seekTick = 90;
test('Launch day transfers use the native flight solver and both real receivers', async (t) => {
  const definition = createLevel({ shape: false });
  const world = await createSimulationWorld(definition);
  const { track, dynamics } = world;
  const runtime = definition.createRuntime(world);
  t.after(() => {
    runtime.dispose();
    world.dispose();
  });
  const devices = definition.racing.createDevices(track);
  for (const j of track.jumps) {
    for (const [label, lateral, boost, rank, entry] of [
      ['stock', 0, false, 0],
      ['slow', -18, false, 0, 135],
      ['boost', 18, true, 0],
      ['exhibition', 0, false, 3],
      ['factory', -16, true, 3],
      ['short', 0, false, 0, 80],
    ])
      await t.test(j.label + ' / ' + label, () => {
        const state = {
          ...createVehicleState('kestrel'),
          enhancements: { speed: rank, boost: rank, acceleration: rank },
          distance: j.takeoff - 0.5,
          lateral,
        };
        const pace = getVehiclePace(
          state.shipId,
          track.pace,
          vehicleHandling(state),
        );
        state.speed = entry ?? (boost ? pace.boostSpeed : pace.cruiseSpeed);
        dynamics.reset();
        runtime.reset({ state });
        const controls = {
          throttle: 1,
          brake: 0,
          steer: 0,
          boost,
          airbrake: false,
        };
        const race = createRace(track, {
          rulesId: runtime.rulesId,
          untimed: true,
        });
        race.placeScenario(state.distance);
        const session = {
          state,
          race,
          runtime,
          dynamics,
          dt,
          presentation: false,
          emit: () => {},
        };
        const step = (input) => advanceSession({ ...session, input });
        let start,
          transfer,
          ticks = 0,
          airborne;
        const events = [];
        for (; ticks < 1100 && !transfer; ticks++) {
          // Seek inside each stock flight, well after the launch impulse and
          // before touchdown can award the receiver checkpoint.
          if (label === 'stock' && ticks === seekTick) {
            assert.equal(runtime.pose(1).grounded, false);
            assert.deepEqual(race.completedTransfers, []);
            airborne = captureSimulationCheckpoint(session);
          }
          const batch = step(controls);
          events.push(...batch);
          if (batch.some((e) => e.type === 'jump-launch')) start = ticks;
          transfer = batch.find((e) => e.type === 'jump-transfer');
        }
        assert.equal(transfer?.payload.id, j.id);
        assert.equal(runtime.status().mode, 'magnetic');
        if (label === 'short') {
          assert.equal(transfer.payload.outcome, 'recovered');
          assert.ok(events.some((e) => e.type === 'jump-miss'));
          assert.ok(Math.abs(state.distance - j.recovery) < 0.02);
          return;
        }
        assert.equal(transfer.payload.outcome, 'landed');
        const seconds = (ticks - 1 - start) * dt;
        assert.ok(seconds >= 1.5 && seconds <= 2, `${seconds}s airborne`);
        assert.ok(
          state.distance >= j.landingStart && state.distance < j.landingEnd,
        );
        assert.ok(
          !events.some((e) => ['impact', 'jump-miss'].includes(e.type)),
        );
        assert.deepEqual(race.completedTransfers, ['0:' + j.id]);
        if (label === 'stock') {
          const landed = captureSimulationCheckpoint(session);
          restoreSimulationCheckpoint(airborne, session, {
            presentation: false,
          });
          let replayTransfer;
          for (let i = seekTick; i < ticks; i++) {
            const batch = step(controls);
            replayTransfer =
              batch.find((e) => e.type === 'jump-transfer') ?? replayTransfer;
          }
          assert.deepEqual(replayTransfer, transfer);
          assert.deepEqual(captureSimulationCheckpoint(session), landed);
        }
        for (let i = 0; i < 120; i++) {
          const input = getRacerControl(state, track, {
            lane: 0,
            runtime,
            devices,
            difficulty: 'hard',
          });
          const batch = step(input);
          assert.ok(runtime.pose(1).grounded);
          assert.ok(
            !batch.some((e) => ['impact', 'road-departure'].includes(e.type)),
          );
        }
      });
  }
});
