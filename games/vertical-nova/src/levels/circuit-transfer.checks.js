import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {
  createSimulationWorld,
  createSimulationActors,
} from '../core/simulation.js';
import {
  captureSimulationCheckpoint,
  restoreSimulationCheckpoint,
} from '../core/simulation-checkpoint.js';
import { advanceSession } from '../core/session-runtime.js';
import { createVehicleState, STEERING_ASSIST } from '../physics/index.js';
import { createRace } from '../race/index.js';
import { getRacerControl } from '../race/ai-driver.js';
import { getCollisionHull } from '../ships/collision-hulls.js';

const throttle = {
  throttle: 1,
  brake: 0,
  boost: false,
  steer: 0,
  airbrake: false,
};
const coast = { ...throttle, throttle: 0 };

function hullClearance(frame, pose, vertices) {
  const vertex = new Vector3();
  let min = Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    vertex
      .fromArray(vertices, i)
      .applyQuaternion(pose.quaternion)
      .add(pose.position)
      .sub(frame.position);
    min = Math.min(min, vertex.dot(frame.up));
  }
  return min;
}

export function testCircuitTransfer(name, definition, vectorId) {
  test(`${name} leap uses the production road, devices and flight solver`, async (t) => {
    const world = await createSimulationWorld(definition);
    t.after(() => world.dispose());
    const { track, dynamics } = world;
    const [jump] = track.jumps;
    const devices = definition.racing.createDevices(track);

    async function fixture(t, shipId, scenario, playtest = null) {
      const actors = createSimulationActors(world, {
        settings: { steeringAssist: STEERING_ASSIST },
      });
      t.after(() => actors.dispose());
      const { runtime } = await actors.createActor({
        combatId: 'player',
        context: { playtest, presentation: false },
      });
      const state = {
        ...createVehicleState(shipId),
        ...track.scenarios[scenario],
      };
      dynamics.reset();
      runtime.reset({ state, scenario, seed: 7, reason: 'scenario' });
      const race = createRace(track, {
        rulesId: runtime.rulesId,
        untimed: true,
      });
      race.placeScenario(state.distance);
      const session = { state, runtime, race, dynamics };
      const step = (input) =>
        advanceSession({
          ...session,
          dt: 1 / 120,
          input,
          presentation: false,
          emit: () => {},
        });
      const drive = () => getRacerControl(state, track, { runtime, devices });
      return { session, step, drive };
    }

    for (const ship of ['kestrel', 'shrike']) {
      await t.test(
        `${ship} clears the gap from rest with throttle and holds traction on exit`,
        async (t) => {
          const { session, step, drive } = await fixture(
            t,
            ship,
            'jump1-approach',
          );
          const { runtime, state } = session;
          const launchEvents = [];
          for (let tick = 0; tick < 360; tick++) {
            const events = step(throttle);
            launchEvents.push(...events);
            if (events.some((e) => e.type === 'jump-launch')) break;
          }
          assert.ok(
            launchEvents.some(
              (e) =>
                e.type === 'pickup-activate' && e.payload.deviceId === vectorId,
            ),
          );
          assert.ok(
            launchEvents.find((e) => e.type === 'jump-launch')?.payload.speed >
              135,
          );
          const { vertices } = getCollisionHull(ship);
          const cross = () => {
            const events = [];
            for (let tick = 0; tick < 240; tick++) {
              const current = step(throttle);
              events.push(...current);
              if (current.some((e) => e.type === 'jump-transfer')) break;
            }
            assert.equal(
              events.find((e) => e.type === 'jump-transfer')?.payload.outcome,
              'landed',
            );
            assert.ok(
              state.distance >= jump.landingStart &&
                state.distance <= jump.landingEnd,
            );
            for (let tick = 0; tick < 120; tick++) {
              const steer = drive().steer;
              events.push(...step({ ...throttle, steer }));
              const pose = runtime.pose(1);
              assert.equal(pose.grounded, true);
              const clearance = hullClearance(
                track.sample(state.distance),
                pose,
                vertices,
              );
              assert.ok(
                clearance >= -0.02,
                `tick ${tick}, hull clearance ${clearance} m`,
              );
              if (tick === 30)
                assert.ok(
                  clearance > 0.3,
                  'ship regains hover above the receiving deck',
                );
            }
            assert.ok(
              !events.some(
                (e) => e.type === 'jump-miss' || e.type === 'impact',
              ),
            );
            return { events, checkpoint: captureSimulationCheckpoint(session) };
          };
          assert.equal(runtime.pose(1).grounded, false);
          const airborne = captureSimulationCheckpoint(session);
          const expected = cross();
          if (ship === 'kestrel') {
            restoreSimulationCheckpoint(airborne, session, {
              presentation: false,
            });
            assert.deepEqual(cross(), expected);
          }
        },
      );
    }

    await t.test(
      'an AI driver approaches and lands independently',
      async (t) => {
        const { session, step, drive } = await fixture(
          t,
          'shrike',
          'jump1-approach',
        );
        for (let tick = 0; tick < 520; tick++) {
          const transfer = step(drive()).find(
            (e) => e.type === 'jump-transfer',
          );
          if (!transfer) continue;
          assert.equal(transfer.payload.outcome, 'landed');
          assert.equal(session.runtime.pose(1).grounded, true);
          return;
        }
        assert.fail('AI never reached the landing');
      },
    );

    for (const manual of [true, false]) {
      await t.test(
        `the girder blocks a short arrival with ${manual ? 'manual' : 'automatic'} recovery`,
        async (t) => {
          const { session, step } = await fixture(
            t,
            'kestrel',
            'jump1-short',
            manual ? definition.playtests.jump : null,
          );
          const { state, runtime } = session;
          const events = [];
          for (let tick = 0; tick < 450; tick++) {
            const current = step(coast);
            events.push(...current);
            if (current.some((e) => e.type === 'jump-transfer')) break;
          }
          assert.ok(
            events.some(
              (e) =>
                e.type === 'impact' && e.payload.contactKind === 'structure',
            ),
          );
          assert.equal(
            events.find((e) => e.type === 'jump-miss')?.payload.delay,
            manual ? 0 : 1.5,
          );
          const transfer = events.find((e) => e.type === 'jump-transfer');
          if (manual) {
            assert.equal(transfer, undefined);
            assert.equal(runtime.pose(1).grounded, false);
            Object.assign(
              state,
              createVehicleState('kestrel'),
              track.scenarios['jump1-approach'],
            );
            runtime.reset({
              state,
              reason: 'scenario',
              scenario: 'jump1-approach',
              seed: 7,
            });
            assert.equal(runtime.pose(1).grounded, true);
          } else {
            assert.equal(transfer?.payload.outcome, 'recovered');
            assert.equal(state.distance, jump.recovery);
          }
        },
      );
    }
  });
}
