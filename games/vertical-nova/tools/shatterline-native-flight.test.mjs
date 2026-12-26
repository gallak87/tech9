import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import createLevel from '../src/levels/shatterline/index.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../src/core/simulation.js';
import {
  captureSimulationCheckpoint,
  restoreSimulationCheckpoint,
} from '../src/core/simulation-checkpoint.js';
import { advanceSession } from '../src/core/session-runtime.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { VEHICLE_HULL } from '../src/physics/hull.js';
import { createRace } from '../src/race/index.js';
import { getRacerControl } from '../src/race/racers.js';
import { SHIPS } from '../src/ships/catalog.js';
import { FLIGHT_STEP, inspectContacts } from './shatterline-inspect.mjs';

let world, actors, track, runtime, motion, devices;
before(async () => {
  world = await createSimulationWorld(createLevel());
  track = world.track;
  devices = world.definition.racing.createDevices(track);
  actors = createSimulationActors(world, { settings: { steeringAssist: 0.3 } });
  ({ runtime, motion } = await actors.createPlayer());
});
after(() => {
  actors?.dispose();
  world?.dispose();
});

function place(id, distance, speed, lateral = 0) {
  const { dynamics } = world;
  dynamics.reset();
  const state = { ...createVehicleState(id), distance, speed, lateral };
  const race = createRace(track, { laps: 1 });
  race.placeScenario(distance);
  race.valid = true;
  runtime.reset({ state, seed: 7, reason: 'fresh-lap' });
  return { state, race, dynamics, runtime };
}

function drive(session, input, emit = () => {}) {
  return advanceSession({
    ...session,
    input,
    emit,
    dt: FLIGHT_STEP,
    presentation: false,
  });
}

function transfer(
  jump,
  id,
  { speed, boost, approach = 0.08, lateral, steer = 0 },
) {
  const session = place(id, jump.takeoff - approach, speed, lateral);
  const events = [];
  let launch, landing, miss;
  for (let tick = 0; tick < 1680 && !landing; tick++) {
    drive(session, { throttle: 1, steer, boost }, (event) => {
      events.push(event);
      if (event.type === 'jump-launch') launch = tick;
      if (event.type === 'jump-miss') miss = { tick, ...event.payload };
      if (event.type === 'jump-transfer') landing = { tick, ...event.payload };
    });
  }
  const label = JSON.stringify({
    id,
    jump: jump.id,
    speed,
    boost,
    approach,
    lateral,
    steer,
  });
  assert.equal(events.filter((e) => e.type === 'jump-launch').length, 1, label);
  assert.equal(landing?.id, jump.id, label);
  assert.equal(runtime.pose(1).grounded, true, label);
  return {
    session,
    events,
    label,
    miss,
    landing,
    airtime: (landing.tick - launch) * FLIGHT_STEP,
  };
}

test('every hull clears all twelve real Vector approaches and drives each exit at cruise and boost', () => {
  for (const { id } of SHIPS)
    for (const jump of track.jumps)
      for (const boost of [false, true]) {
        const pace = getVehiclePace(id, track.pace);
        const speed = boost ? pace.boostSpeed : pace.cruiseSpeed;
        const { session, events, label, landing, airtime } = transfer(
          jump,
          id,
          { speed, boost, approach: 150 },
        );
        assert.ok(
          events.some(
            (e) => e.type === 'pickup-activate' && e.payload.kind === 'vector',
          ),
          label,
        );
        assert.equal(landing.outcome, 'landed', label);
        assert.ok(
          landing.to > jump.landingStart && landing.to < jump.landingEnd,
          label,
        );
        if (jump.hero) assert.ok(airtime > 5.5 && airtime < 7, label);
        for (let tick = 0; tick < 120; tick++) {
          const control = getRacerControl(session.state, track, {
            runtime: motion,
            difficulty: 'hard',
            devices,
          });
          drive(session, { ...control, boost }, (e) => events.push(e));
          assert.equal(runtime.pose(1).grounded, true, label);
        }
        assert.ok(session.state.distance > landing.to + 100, label);
        assert.deepEqual(
          events.filter((e) =>
            ['jump-miss', 'impact', 'road-departure', 'road-recovery'].includes(
              e.type,
            ),
          ),
          [],
          label,
        );
      }
});

test('both outer approaches and slow entries retain support, including the fast Horizon nose contact', () => {
  const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
  for (const jump of track.jumps) {
    const cases = [
      { speed: cruiseSpeed * 0.7 },
      { speed: cruiseSpeed, lateral: -8 },
      { speed: boostSpeed, boost: true, lateral: 8 },
    ];
    if (jump.id === 'horizon-transfer')
      cases.push({ speed: boostSpeed * 1.15, boost: true });
    for (const options of cases) {
      const { landing, label, session, events } = transfer(
        jump,
        'kestrel',
        options,
      );
      assert.equal(landing.outcome, 'landed', label);
      assert.ok(
        landing.to > jump.landingStart && landing.to < jump.landingEnd,
        label,
      );
      for (let tick = 0; tick < 30; tick++)
        drive(session, { throttle: 1, steer: 0 }, (e) => events.push(e));
      assert.ok(session.state.distance > landing.to + 20, label);
      assert.deepEqual(
        events.filter((e) =>
          ['jump-miss', 'impact', 'road-departure'].includes(e.type),
        ),
        [],
        label,
      );
    }
  }
});

test('short and left/right misses spend real recovery time and restart at their supported apron', () => {
  const { boostSpeed } = getVehiclePace('kestrel', track.pace);
  for (const jump of track.jumps)
    for (const steer of jump.hero ? [0, -1, 1] : [0]) {
      const options = steer
        ? { speed: boostSpeed, boost: true, approach: 25, steer }
        : { speed: 55 };
      const { session, label, miss, landing, events } = transfer(
        jump,
        'kestrel',
        options,
      );
      if (!steer && miss?.reason === 'terrain') {
        assert.ok(
          events.some(
            (e) => e.type === 'impact' && e.payload.contactKind === 'terrain',
          ),
          label,
        );
      } else assert.equal(miss?.reason, steer ? 'lateral' : 'short', label);
      assert.equal(landing.outcome, 'recovered', label);
      assert.equal(landing.tick - miss.tick, 180, label);
      assert.equal(landing.to, jump.recovery, label);
      assert.equal(track.surfaceCoverage(landing.to), 1, label);
      assert.equal(session.state.speed, 0, label);
      for (let tick = 0; tick < 120; tick++) {
        drive(session, { throttle: 1, steer: 0 });
        assert.equal(runtime.pose(1).grounded, true, label);
      }
      assert.ok(session.state.distance > landing.to + 10, label);
    }
});

test('native deck contact from below cannot engage magnetic support', () => {
  const [underside] = inspectContacts({ ...world, caseIds: ['underside'] });
  assert.ok(
    underside.events.some(
      (e) => e.type === 'impact' && e.payload.response === 'crash',
    ),
  );
  assert.equal(underside.supportedTicks, 0);
  assert.equal(underside.transfer, null);
});

test('all hulls remain supported through each opening seam, including a native replay during deflection', () => {
  for (const { id } of SHIPS)
    for (const tube of track.tubes)
      for (const side of [-1, 1])
        for (const boost of [false, true]) {
          const pace = getVehiclePace(id, track.pace);
          const session = place(
            id,
            tube.exitStart - 10,
            boost ? pace.boostSpeed : pace.cruiseSpeed,
            side * 0.9999 * Math.PI * tube.radius,
          );
          const { state } = session;
          const command = { throttle: 1, steer: 0, boost };
          const label = JSON.stringify({ id, tube: tube.id, side, boost });
          let saved;
          const travel = () =>
            Math.hypot(
              state.speed * Math.cos(state.heading),
              state.lateralSpeed,
            ) * FLIGHT_STEP;
          const exit = () => {
            for (
              let tick = 0;
              tick < 720 && state.distance < tube.end + 5;
              tick++
            ) {
              const before = runtime.pose(1),
                length = travel();
              const events = drive(session, command);
              const after = runtime.pose(1);
              assert.equal(after.grounded, true, label);
              assert.ok(
                after.position.distanceTo(before.position) <=
                  Math.max(length, travel()) + VEHICLE_HULL.hover / 2,
                label,
              );
              assert.equal(
                world.collisionWorld.sweepHull(after, after),
                null,
                label,
              );
              if (
                !saved &&
                events.some((e) => e.payload?.response === 'exit-nudge')
              )
                saved = captureSimulationCheckpoint(session);
            }
            assert.ok(state.distance > tube.end, label);
            assert.ok(
              Math.abs(state.lateral) <
                track.width / 2 - VEHICLE_HULL.halfWidth,
              label,
            );
            assert.equal(state.railRecovery, null, label);
          };
          exit();
          assert.equal(saved?.state.railRecovery.id, tube.id, label);
          if (id === 'bastion' && side === 1 && boost) {
            const expected = captureSimulationCheckpoint(session);
            restoreSimulationCheckpoint(saved, session, {
              presentation: false,
            });
            exit();
            assert.deepEqual(
              captureSimulationCheckpoint(session),
              expected,
              label,
            );
          }
        }
});
