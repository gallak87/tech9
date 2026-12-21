import { getShip } from '../../ships/catalog.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceSession } from '../../core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../core/simulation.js';
import { createVehicleState } from '../../physics/index.js';
import {
  eventBuild,
  eventGrid,
  eventPassed,
  SAGA,
} from '../../progression/saga.js';
import { createRaceGrid } from '../../race/roster.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createRace } from '../../race/index.js';
import createLevel from './index.js';

test('Precision from P8 runs both laps, four crossings and one belfry collapse in traffic', async (t) => {
  const event = SAGA.find((e) => e.id === 'zephyr');
  assert.equal(event.chapter, 'Precision');
  const gridOrder = eventGrid(event);
  assert.equal(gridOrder[7], 'player');
  const difficulty = 'medium';
  const world = await createSimulationWorld(createLevel());
  const { track, dynamics } = world;
  const actors = createSimulationActors(world, {
    settings: { difficulty, steeringAssist: 0.3 },
  });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer({ equipment: true });
  const { devices } = actors.prepareRacing();
  const racers = await actors.createField();
  const state = {
    ...createVehicleState('shrike'),
    ...eventBuild(event, { enhancements: {}, equipment: [null, null] }),
    ...createRaceGrid(gridOrder).player,
  };
  const race = createRace(track, { rulesId: runtime.rulesId });
  runtime.reset({ state, reason: 'initialize', seed: 7 });
  dynamics.reset();
  racers.reset({
    enabled: true,
    difficulty,
    gridOrder,
    playerState: state,
    playerRace: race,
  });
  runtime.reset({ state, reason: 'fresh-lap', seed: 7 });
  const controls = {
    difficulty,
    devices,
    runtime,
    nearby: racers.opponents.map((o) => o.state),
  };
  const events = [];
  const session = {
    state,
    race,
    racers,
    runtime,
    dynamics,
    dt: 1 / 120,
    presentation: false,
    emit: (e) => events.push(e),
  };
  for (let i = 0; i < 120 * 165 && race.history.length < 2; i++) {
    advanceSession({
      ...session,
      input: getRacerControl(state, track, controls),
    });
  }
  assert.equal(race.history.length, 2);
  assert.ok(race.history.every((lap) => lap.valid));
  assert.equal(events.filter((e) => e.type === 'zephyr-belfry').length, 1);
  assert.equal(events.filter((e) => e.type === 'zephyr-crossing').length, 4);
  assert.equal(
    events.filter(
      (e) => e.type === 'jump-transfer' && e.payload.outcome === 'landed',
    ).length,
    4,
  );
  assert.ok(
    !events.some((e) => ['jump-miss', 'road-recovery'].includes(e.type)),
  );
  const result = racers.snapshot({ playerState: state, playerRace: race });
  assert.ok(eventPassed(event, result));
  t.diagnostic(
    JSON.stringify({
      laps: race.history.map((lap) => lap.duration),
      position: result.standings.find((row) => row.id === 'player').position,
    }),
  );
});

test('a stock Shrike can collect each shield and opposite weapon through the banks', async (t) => {
  const world = await createSimulationWorld(createLevel());
  const { track, dynamics } = world;
  const actors = createSimulationActors(world, {
    settings: { steeringAssist: 0.3 },
  });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer();
  const gates = actors
    .prepareRacing()
    .devices.filter((d) => d.type !== 'vector');
  const { cruiseSpeed, boostSpeed, turn } = getShip('shrike').handling;
  assert.equal(gates.length, 10);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      weapon = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.equal(weapon.lateral, -shield.lateral);
    const slope =
      (weapon.lateral - shield.lateral) / (weapon.distance - shield.distance);
    for (const boost of [false, true]) {
      const speed = boost
        ? boostSpeed * track.pace.boostScale
        : cruiseSpeed * track.pace.cruiseScale;
      const state = {
        ...createVehicleState('shrike'),
        distance: shield.distance - 4,
        lateral: shield.lateral,
        heading: slope * 1.55,
        speed,
      };
      runtime.reset({ state });
      dynamics.reset();
      const collected = [];
      for (let j = 0; j < 200 && state.distance < weapon.distance + 6; j++) {
        const lane = track.sampleSurface(state.distance, state.lateral);
        const line =
          shield.lateral + (state.distance - shield.distance) * slope;
        const desired = slope + (line - state.lateral) / 28;
        const yaw =
          lane.curvature * state.speed + 13 * (desired - state.heading);
        const steer = Math.max(-1, Math.min(1, -yaw / (1.5 * turn)));
        runtime.beginAdvance(state, { throttle: 1, boost, steer }, 1 / 120);
        dynamics.step(1 / 120);
        for (const e of [
          ...runtime.finishAdvance(state),
          ...runtime.advanceInteractions(1 / 120),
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

test('both catches have room on the wet and dry lines from 70% cruise through full boost', async (t) => {
  const world = await createSimulationWorld(createLevel());
  const { track, dynamics } = world;
  const runtime = world.definition.createRuntime(world);
  t.after(() => {
    runtime.dispose();
    world.dispose();
  });
  const stock = getShip('kestrel').handling;
  const cruise = stock.cruiseSpeed * track.pace.cruiseScale;
  const boost = stock.boostSpeed * track.pace.boostScale;
  for (const [i, jump] of track.jumps.entries()) {
    for (const speed of [cruise * 0.7, cruise, boost]) {
      for (const lateral of [-20, 0, 20]) {
        const state = {
          ...createVehicleState('kestrel'),
          distance: jump.takeoff - 0.8,
          speed,
          lateral,
        };
        dynamics.reset();
        runtime.reset({ state });
        let release, landing;
        for (let tick = 0; tick < 480 && landing === undefined; tick++) {
          for (const { type, payload } of runtime.advance(
            state,
            { throttle: 1, boost: speed === boost },
            1 / 120,
          )) {
            assert.ok(!['impact', 'jump-miss', 'road-recovery'].includes(type));
            if (type === 'jump-launch') release = tick;
            if (type === 'jump-transfer') {
              assert.equal(payload.outcome, 'landed');
              landing = tick;
            }
          }
        }
        const flight = (landing - release) / 120;
        assert.ok(Math.abs(flight - (i === 0 ? 1.76 : 2.93)) < 0.1);
        assert.ok(state.distance > jump.landingStart + 30);
        assert.ok(state.distance < jump.landingEnd - 175);
        assert.ok(Math.abs(state.lateral - lateral) < 0.05);
      }
    }
  }
});
