import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { createDeviceRuntime } from '../../pickups/runtime.js';
import { createRacers, getRacerControl } from '../../race/racers.js';
import { getShip } from '../../ships/catalog.js';
import { createCostaTrack } from './track/model.js';
import { createCostaCollisionWorld } from './collision.js';
import { createCostaRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { bridgeSurface, span, split } from './bridges.js';

const dt = 1 / 120;
const track = createCostaTrack();
const devices = createDevices(track);
const drive = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};
const phases = {
  porto: { low: 0.5, high: 7 },
  regina: { low: 14.75, high: 22 },
};
const payloads = (events, type) =>
  events.filter((event) => event.type === type).map((event) => event.payload);

test('Costa leaves pivot on fixed hinges while the quay stays open on each lap', () => {
  for (const j of track.bridges) {
    const { low, high } = phases[j.id];
    const lip = (time) => bridgeSurface(track, j.takeoff, -3, time);
    const hinge = track.sample(j.takeoff - span).position;
    for (const time of [low, high]) {
      const first = bridgeSurface(track, j.takeoff - span, 0, time);
      assert.ok(first.position.distanceTo(hinge) < 2e-5);
    }
    assert.ok(lip(high).position.y > lip(low).position.y + 3);
    assert.ok(lip(high).tangent.y > lip(low).tangent.y);
    assert.equal(lip(high).bounds.max, split);
    const mid = (j.takeoff + j.landingStart) / 2;
    for (const distance of [mid, track.length + mid]) {
      assert.equal(track.surfaceCoverage(distance, 0), 0);
      assert.equal(track.surfaceCoverage(distance, 15), 1);
      const quay = (time) => bridgeSurface(track, distance, 15, time);
      assert.equal(quay(high).bounds.min, split);
      assert.deepEqual(quay(high).position, quay(low).position);
    }
  }
});

function probeSolids(world) {
  function sweep(distance, from, to) {
    const f = track.sample(distance);
    const pose = ([x, y]) => ({
      position: f.position
        .clone()
        .addScaledVector(f.right, x)
        .addScaledVector(f.up, y),
      quaternion: f.quaternion,
    });
    return world.sweepHull(pose(from), pose(to));
  }
  const m = track.landmarks;
  const roll = sweep((m.spire + m.limone) / 2, [0, 5], [0, -2]);
  const wall = sweep((m.capo + m.pines) / 2, [0, 5], [0, -2]);
  assert.equal(roll.shape.kind, 'deck');
  const inverted = track.sample((m.spire + m.limone) / 2);
  assert.ok(inverted.up.y < -0.9);
  assert.ok(roll.surfaceNormal.dot(inverted.up) > 0.99);
  assert.equal(wall.shape.kind, 'deck');
  assert.ok(Math.abs(wall.surfaceNormal.z) > 0.95);
  for (const j of track.jumps) {
    const mid = (j.takeoff + j.landingStart) / 2;
    const apron = sweep(j.landingStart + 30, [0, 7], [0, -2]);
    assert.equal(apron.shape.kind, 'deck');
    assert.ok(apron.surfaceNormal.y > 0.99);
    assert.equal(sweep(mid, [0, 15], [0, -10]), null);
    if (!j.optional) {
      assert.equal(sweep(mid, [15, 7], [15, -3]), null);
      assert.equal(bridgeSurface(track, j.takeoff, 15, 7), null);
      assert.equal(track.surfaceCoverage(mid, 15), 0);
      continue;
    }
    // Magnetic motion owns the lift. A static duplicate would catch misses.
    assert.equal(sweep(j.takeoff - span / 2, [0, 14], [0, -12]), null);
    assert.equal(sweep(mid, [0, -10], [0, -95]).shape.id, 'sea');
    assert.equal(sweep(mid, [15, 7], [15, -3]).shape.kind, 'deck');
    assert.equal(sweep(mid, [15, -10], [15, 0]).shape.kind, 'structure');
    for (const edge of [6, 25]) {
      const rail = sweep(mid, [15, 1], [edge, 1]).shape;
      assert.equal(rail.kind, 'rail');
      assert.equal(rail.roadBoundary, true);
    }
  }
}

function crossingCases(t, world) {
  const { dynamics } = world;
  const motion = createCostaRuntime(world);
  const runtime = createDeviceRuntime({ track, devices, motion });
  t.after(() => runtime.dispose());

  function start(initial) {
    const state = { ...createVehicleState(initial.shipId), ...initial };
    dynamics.reset();
    runtime.reset({ state, seed: 7 });
    return state;
  }

  function transfer(state, jump, input = drive, outcome = 'landed') {
    const events = [];
    for (let tick = 0; tick < 1200; tick++) {
      const batch = runtime.advance(state, input, dt);
      events.push(...batch);
      if (batch.some((e) => e.type === 'jump-transfer')) break;
    }
    const arrivals = payloads(events, 'jump-transfer');
    assert.deepEqual(
      arrivals.map((e) => [e.id, e.outcome]),
      [[jump.id, outcome]],
    );
    assert.equal(arrivals[0].to, state.distance);
    assert.equal(motion.status().mode, 'magnetic');
    if (outcome === 'landed') {
      assert.ok(
        state.distance > jump.landingStart && state.distance < jump.landingEnd,
      );
      assert.deepEqual(payloads(events, 'jump-miss'), []);
      assert.deepEqual(payloads(events, 'impact'), []);
    } else {
      assert.deepEqual(
        payloads(events, 'jump-miss').map((e) => e.id),
        [jump.id],
      );
      assert.ok(
        payloads(events, 'impact').some((e) => e.contactKind === 'terrain'),
      );
      assert.ok(Math.abs(state.distance - jump.recovery) < 0.01);
    }
    return events;
  }

  function driveExit(state, jump) {
    const options = { lane: 0, runtime, difficulty: 'hard', devices };
    const target = jump.landingEnd + 200;
    for (let ticks = 0; state.distance < target && ticks < 800; ticks++) {
      const input = getRacerControl(state, track, options);
      for (const event of runtime.advance(state, input, dt)) {
        if (['road-departure', 'road-recovery', 'impact'].includes(event.type))
          assert.fail(event.type + ' at ' + state.distance);
      }
      assert.equal(runtime.pose(1).grounded, true);
    }
    assert.ok(state.distance >= target);
  }

  return { runtime, start, transfer, driveExit };
}

function collectPairs(t, world) {
  const { runtime, start } = crossingCases(t, world);
  const gates = devices.filter((d) => d.type !== 'vector');
  const shipId = 'shrike';
  const { turn } = getShip(shipId).handling;
  const pace = getVehiclePace(shipId, track.pace);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      weapon = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.notEqual(weapon.type, 'aegis');
    assert.equal(shield.lateral, -weapon.lateral);
    for (const boost of [false, true]) {
      // Aim across the road at entry and follow the bend through both gates.
      const state = start({
        shipId,
        distance: shield.distance - 4,
        lateral: shield.lateral,
        speed: boost ? pace.boostSpeed : pace.cruiseSpeed,
        heading: 0.18 * Math.sign(weapon.lateral),
      });
      const events = [];
      const end = weapon.distance + weapon.length / 2;
      for (let step = 0; step < 150 && state.distance < end; step++) {
        const lane =
          track.sampleSurface(state.distance, state.lateral) ??
          track.sample(state.distance);
        const steer = (-lane.curvature * state.speed) / (1.5 * turn);
        events.push(...runtime.advance(state, { ...drive, steer, boost }, dt));
      }
      assert.deepEqual(payloads(events, 'impact'), []);
      assert.deepEqual(
        payloads(events, 'pickup-activate').map((e) => e.deviceId),
        [shield.id, weapon.id],
      );
    }
  }
}

async function exerciseCrossings(t, world) {
  const { runtime, start, transfer, driveExit } = crossingCases(t, world);
  for (const j of track.bridges) {
    const { high, low } = phases[j.id];
    await t.test(
      j.id + ' quay supports a full crossing without taking flight',
      () => {
        const state = start({
          distance: track.length + j.takeoff - span - 10,
          speed: 125,
          lateral: 15,
          time: high,
        });
        const end = track.length + j.landingStart + 50;
        for (let i = 0; state.distance < end && i < 500; i++) {
          for (const event of runtime.advance(state, drive, dt)) {
            if (event.type.startsWith('jump-') || event.type === 'impact')
              assert.fail(event.type + ' at ' + state.distance);
          }
          assert.equal(runtime.pose(1).grounded, true);
          assert.ok(state.lateral > split);
        }
        assert.ok(state.distance >= end);
        assert.equal(state.resetCount, 0);
      },
    );

    await t.test(
      j.id + ' catches base cruise and offset approaches at both lift extremes',
      () => {
        for (const time of [low, high]) {
          for (const [shipId, speed, lateral] of [
            ['bastion', getShip('bastion').handling.cruiseSpeed, 0],
            ['kestrel', getVehiclePace('kestrel', track.pace).cruiseSpeed, -12],
            ['needle', getVehiclePace('needle', track.pace).cruiseSpeed, 4],
          ]) {
            const state = start({
              shipId,
              time,
              lateral,
              speed,
              distance: j.takeoff - 0.5,
            });
            const events = transfer(state, j);
            assert.deepEqual(
              payloads(events, 'jump-launch').map((e) => e.id),
              [j.id],
            );
            driveExit(state, j);
          }
        }
      },
    );
  }

  const cliff = track.jumps.find((j) => j.id === 'corniche');
  await t.test('Corniche launches from both shoulders at cruise', () => {
    for (const lateral of [-15, 15]) {
      const state = start({
        shipId: 'kestrel',
        speed: getVehiclePace('kestrel', track.pace).cruiseSpeed,
        lateral,
        distance: cliff.takeoff - 0.5,
      });
      transfer(state, cliff);
      assert.ok(state.time > 3.2 && state.time < 3.6);
      assert.ok(cliff.landingEnd - state.distance > 300);
      driveExit(state, cliff);
    }
  });

  for (const j of track.jumps) {
    const times = j.optional ? Object.values(phases[j.id]) : [1];
    await t.test(j.id + ' has no extra thrust after Vector exit', () => {
      const state = start({
        shipId: 'kestrel',
        distance: j.takeoff - 190,
        speed: 96,
      });
      let entries = 0,
        exits = 0,
        horizontal;
      for (let tick = 0; tick < 900; tick++) {
        const before = state.speed;
        const batch = runtime.advance(state, drive, dt);
        entries += payloads(batch, 'pickup-activate').filter(
          (e) => e.kind === 'vector',
        ).length;
        exits += payloads(batch, 'pickup-exit').length;
        assert.equal(state.boosting, false);
        const { flight, vectorActive } = runtime.readFrame();
        if (exits) {
          assert.equal(vectorActive, false);
          assert.ok(state.speed - before < 1, 'speed spike after strip');
        }
        if (flight) {
          assert.equal(entries, 1);
          assert.equal(exits, 1);
          const [x, , z] = flight.velocity;
          // Gravity changes vertical speed only. No thrust without manual boost.
          horizontal ??= Math.hypot(x, z);
          assert.ok(Math.abs(Math.hypot(x, z) - horizontal) < 0.01);
        }
        const [arrived] = payloads(batch, 'jump-transfer');
        if (arrived) {
          assert.equal(arrived.outcome, 'landed');
          assert.ok(Math.abs(state.speed - horizontal) < 0.1);
          return;
        }
      }
      assert.fail('transfer timed out');
    });

    await t.test(
      j.id +
        ' accepts sustained manual boost through the jump and into the bend',
      () => {
        for (const time of times) {
          for (const upgraded of [false, true]) {
            const state = start({
              shipId: 'needle',
              speed: getVehiclePace('needle', track.pace).cruiseSpeed,
              distance: j.takeoff - 190,
              lateral: -4,
              time: (time < 1 ? time + 13 : time) - 0.8,
              ...(upgraded && {
                enhancements: {
                  speed: 3,
                  acceleration: 3,
                  boost: 3,
                  handling: 3,
                  braking: 3,
                },
              }),
            });
            const events = transfer(state, j, { ...drive, boost: true });
            assert.ok(
              payloads(events, 'pickup-activate').some(
                (e) => e.kind === 'vector',
              ),
            );
            const launches = payloads(events, 'jump-launch');
            assert.equal(launches.length, 1);
            assert.ok(launches[0].speed > (upgraded ? 320 : 280));
            driveExit(state, j);
          }
        }
      },
    );

    await t.test(
      j.id + ' returns short and wide misses to its own apron',
      () => {
        const short = start(track.scenarios[j.id + '-short']);
        transfer(short, j, drive, 'recovered');
        const wide = start({
          distance: j.takeoff - 16,
          lateral: -17,
          speed: 165,
          time: times.at(-1),
        });
        transfer(wide, j, { ...drive, steer: 1 }, 'recovered');
      },
    );
  }

  await t.test(
    'rollback on the lifting leaf reproduces launch, flight and touchdown',
    () => {
      const j = track.jumps[0];
      const state = start({
        distance: j.takeoff - 65,
        speed: 155,
        time: 3,
        lateral: -4,
      });
      for (let i = 0; i < 12; i++) runtime.advance(state, drive, dt);
      const saved = structuredClone({
        state,
        bridge: runtime.snapshot(),
        bodies: world.dynamics.snapshot(),
      });
      const cross = (s) => ({
        events: transfer(s, j),
        state: s,
        bridge: runtime.snapshot(),
        bodies: world.dynamics.snapshot(),
      });
      const first = cross(state);
      start({ distance: 0, time: 0 });
      runtime.restore(saved.bridge, { state: saved.state });
      world.dynamics.restore(saved.bodies);
      assert.deepEqual(runtime.snapshot(), saved.bridge);
      assert.deepEqual(cross(saved.state), first);
    },
  );
}

function racePack(t, world) {
  const records = new Map();
  const field = createRacers({
    track,
    devices,
    dynamics: world.dynamics,
    createRuntime({ id }) {
      const motion = createCostaRuntime(world);
      const record = { transfers: [], checkpoints: [], misses: [] };
      records.set(id, record);
      const finish = motion.finishAdvance;
      motion.finishAdvance = (state) => {
        const events = finish(state);
        // Finished drivers keep moving until the slowest one is classified.
        if (state.distance < 2 * track.length) {
          for (const { type, payload } of events) {
            if (type === 'jump-transfer')
              record.transfers.push([payload.id, payload.outcome]);
            if (['jump-miss', 'road-recovery', 'road-departure'].includes(type))
              record.misses.push([type, state.distance]);
          }
        }
        return events;
      };
      return createDeviceRuntime({ track, devices, motion });
    },
  });
  t.after(() => field.dispose());
  field.reset({ enabled: true, difficulty: 'hard' });
  assert.equal(field.opponents.length, 9);
  for (let tick = 0; tick < 120 * 200; tick++) {
    field.advance(dt);
    for (const { specification, race } of field.opponents) {
      const { checkpoints } = records.get(specification.id);
      if (checkpoints.length === 2 * track.checkpoints.length) continue;
      if (race.checkpoint !== (checkpoints.at(-1) ?? 0))
        checkpoints.push(race.checkpoint);
    }
    if (field.opponents.every((o) => o.finish)) break;
  }
  const checkpoints = [...track.checkpoints.slice(1).map((c) => c.index), 0];
  const transfers = track.jumps.map((j) => [j.id, 'landed']);
  for (const {
    specification: { id },
    finish,
    state,
  } of field.opponents) {
    const record = records.get(id);
    assert.equal(finish?.valid, true, id);
    assert.deepEqual(finish.lapValidity, [true, true], id);
    assert.deepEqual(record.checkpoints, [...checkpoints, ...checkpoints], id);
    assert.deepEqual(record.transfers, [...transfers, ...transfers], id);
    assert.deepEqual(record.misses, [], id);
    assert.equal(state.resetCount, 0, id);
  }
}

test('Costa native collision and driving', async (t) => {
  const collisionWorld = createCostaCollisionWorld({ track });
  t.after(() => collisionWorld.dispose());
  await t.test('wall ride, inversion, channels, bypass rails and aprons', () =>
    probeSolids(collisionWorld),
  );
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  t.after(() => dynamics.dispose());
  const world = { track, collisionWorld, dynamics };
  await t.test('stock Shrike collects each pair at cruise and boost', (t) =>
    collectPairs(t, world),
  );
  await t.test('harbour crossings and Corniche', (t) =>
    exerciseCrossings(t, world),
  );
  await t.test('nine rivals run two valid laps without recovery', (t) =>
    racePack(t, world),
  );
});
