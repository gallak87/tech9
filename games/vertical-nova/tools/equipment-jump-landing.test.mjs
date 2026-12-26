import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import createShatterlineLevel from '../src/levels/shatterline/index.js';
import { SHIPS } from '../src/ships/catalog.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { withMagneticBoundaries } from '../src/physics/magnetic-boundaries.js';
import { projectMagneticBody } from '../src/physics/magnetic-body.js';
import { getCollisionHull } from '../src/ships/collision-hulls.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../src/core/simulation.js';
import { advanceSession } from '../src/core/session-runtime.js';
import {
  captureSimulationCheckpoint,
  restoreSimulationCheckpoint,
} from '../src/core/simulation-checkpoint.js';
import { createRace } from '../src/race/index.js';

const DT = 1 / 120;
const input = { throttle: 1, steer: 0 };

test('Shrike clears the Horizon deck seam and finishes after an early Jump Drive', async (t) => {
  const world = await createSimulationWorld(createShatterlineLevel());
  const actors = createSimulationActors(world);
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { track, dynamics } = world;
  const { runtime } = await actors.createPlayer({ equipment: true });
  const jump = track.jumps.at(-1);
  const state = {
    ...createVehicleState('shrike'),
    distance: jump.takeoff - 0.5,
    speed: getVehiclePace('shrike', track.pace).boostSpeed,
    equipment: ['jump'],
  };
  const race = createRace(track, { laps: 1 });
  race.placeScenario(state.distance);
  race.valid = true;
  runtime.reset({ state, reason: 'fresh-lap' });

  // This timing seats the nose on two adjacent triangles. A reversed
  // retry used to debit a crash, land and then stall 48 m short of the line.
  const events = [];
  let landedAt;
  for (let tick = 0; tick < 1080 && !race.complete; tick++) {
    advanceSession({
      state,
      race,
      runtime,
      dynamics,
      dt: DT,
      presentation: false,
      input: { ...input, boost: true, equipment1: tick === 241 },
      emit({ type, payload }) {
        if (type === 'jump-transfer') {
          assert.equal(payload.outcome, 'landed');
          assert.equal(payload.tractionRestored, undefined);
          assert.ok(track.finishDistance - payload.to > 40);
          assert.ok(state.energy > 0);
          landedAt = state.time;
        }
        if (
          [
            'equipment-activate',
            'jump-transfer',
            'jump-miss',
            'impact',
            'sprint-complete',
          ].includes(type)
        )
          events.push(type);
      },
    });
  }
  assert.deepEqual(events, [
    'equipment-activate',
    'jump-transfer',
    'sprint-complete',
  ]);
  assert.equal(race.complete, true);
  assert.equal(race.valid, true);
  assert.equal(state.resetCount, 0);
  assert.ok(race.elapsed > landedAt && race.elapsed - landedAt < 0.2);
});

test('Shatterline finishes above the line after a late Horizon Jump Drive and lands on the runout', async (t) => {
  const world = await createSimulationWorld(createShatterlineLevel());
  const actors = createSimulationActors(world);
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { track, dynamics } = world;
  const { runtime } = await actors.createPlayer({ equipment: true });
  const jump = track.jumps.at(-1);
  assert.equal(jump.id, 'horizon-transfer');
  // The long powered returns can outlast the old eight-second timer. At
  // 5.6 seconds, Shrike also lands on the boundary of two collision cells.
  // Both ships should carry speed into the automatic braking zone.
  for (const { id } of SHIPS)
    for (const pressAt of ['kestrel', 'shrike'].includes(id)
      ? [5.2, 5.6]
      : [5.2]) {
      dynamics.reset();
      const state = {
        ...createVehicleState(id),
        distance: jump.takeoff - 0.5,
        speed: getVehiclePace(id, track.pace).boostSpeed,
        equipment: ['jump'],
      };
      const race = createRace(track, { laps: 1 });
      race.placeScenario(state.distance);
      race.valid = true;
      runtime.reset({ state, reason: 'fresh-lap' });
      const context = { state, runtime, race, dynamics };
      const step = (input, emit = () => {}) =>
        advanceSession({
          ...context,
          input,
          dt: DT,
          emit,
          presentation: false,
        });
      const powered = { ...input, boost: true };
      while (state.time < 3) step(powered);
      assert.equal(runtime.pose(1).grounded, false);
      assert.equal(race.checkpoint, track.checkpoints.length - 3);
      const saved = captureSimulationCheckpoint(context);

      function finish() {
        let pressed = false;
        const events = [];
        const finishFrame = track.sample(track.finishDistance);
        for (let tick = 0; tick < 1080; tick++) {
          const equipment1 = !pressed && state.time >= pressAt;
          pressed ||= equipment1;
          step({ ...powered, equipment1 }, (event) => {
            if (event.type === 'sprint-complete') {
              const pose = runtime.pose(1);
              assert.equal(pose.grounded, false);
              assert.equal(state.distance, jump.takeoff);
              assert.ok(pose.position.y > finishFrame.position.y + 50);
            }
            if (
              [
                'equipment-activate',
                'impact',
                'airborne-finish',
                'sprint-complete',
                'jump-miss',
                'jump-transfer',
              ].includes(event.type)
            )
              events.push(event);
          });
          if (race.complete && runtime.pose(1).grounded) break;
        }
        assert.equal(race.complete, true);
        assert.equal(race.valid, true);
        assert.equal(race.checkpoint, track.checkpoints.length - 1);
        assert.deepEqual(race.completedTransfers, ['0:horizon-transfer']);
        assert.deepEqual(
          events.map(({ type }) => type),
          [
            'equipment-activate',
            'airborne-finish',
            'sprint-complete',
            'jump-transfer',
          ],
        );
        assert.equal(events.at(-1).payload.outcome, 'landed');
        assert.ok(
          state.distance > track.finishDistance &&
            state.distance < track.length,
        );
        assert.ok(Math.abs(race.elapsed - events[1].payload.time) < 1e-10);
        const landedSpeed = state.speed;
        for (let tick = 0; tick < 60; tick++) step(input);
        assert.ok(
          state.speed < landedSpeed,
          'finish braking overrides held throttle',
        );
        return { events, state: { ...state }, elapsed: race.elapsed };
      }

      const first = finish();
      restoreSimulationCheckpoint(saved, context, { presentation: false });
      assert.deepEqual(finish(), first, `${id} Jump Drive at ${pressAt}s`);
    }
});

test('powered tube touchdown keeps actual surface coordinates without moving the native or interpolated chassis sideways', async (t) => {
  const level = createShatterlineLevel();
  const track = level.createTrack();
  const collisionWorld = level.createCollisionWorld({ track });
  const native = await level.createDynamics({
    track,
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  let actor;
  const runtime = level.createRuntime({
    track,
    collisionWorld,
    dynamics: {
      ...native,
      createActor(...args) {
        actor = native.createActor(...args);
        return actor;
      },
    },
    presentation: false,
    settings: { steeringAssist: 0.3 },
  });
  t.after(() => {
    runtime.dispose();
    native.dispose();
    collisionWorld.dispose();
  });
  const hull = getCollisionHull('kestrel');
  const results = [];
  for (const tube of track.tubes)
    for (const [lateral, pitch] of [
      [-28, 0],
      [28, 0],
      [-30, Math.PI / 2],
      [30, Math.PI / 2],
    ]) {
      native.reset();
      const state = {
        ...createVehicleState('kestrel'),
        distance: (tube.entryEnd + tube.exitStart) / 2,
        lateral,
        speed: 80,
      };
      runtime.reset({ reason: 'initialize', state, seed: 7 });
      runtime.advance(state, input, DT);
      assert.ok(runtime.jump(state));
      const station = state.distance + 8;
      const frame = track.sampleSurface(station, lateral);
      const orientation = frame.quaternion
        .clone()
        .multiply(
          new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch),
        );
      let extent = 0;
      for (let i = 0; i < hull.vertices.length; i += 3)
        extent = Math.max(
          extent,
          -new T.Vector3()
            .fromArray(hull.vertices, i)
            .applyQuaternion(orientation)
            .dot(frame.up),
        );
      // Resume a real powered hop immediately before a descending contact.
      // The pitched fixture represents a post-impact attitude. Its native hull
      // starts clear of the actual tube, without changing its road or bounds.
      const airborne = runtime.snapshot();
      airborne.currentPose = {
        position: frame.position
          .clone()
          .addScaledVector(frame.up, extent + 0.15)
          .toArray(),
        quaternion: orientation.toArray(),
      };
      airborne.previousPose = structuredClone(airborne.currentPose);
      Object.assign(airborne.flight, {
        velocity: frame.tangent
          .clone()
          .multiplyScalar(80)
          .addScaledVector(frame.up, -20)
          .toArray(),
        angularVelocity: [0, 0, 0],
        elapsed: 1.15,
        hitAt: 1.15,
        contacts: 1,
        equipmentGuide: { distance: station, lateral, height: 0.72 },
      });
      runtime.restore(airborne);
      const checkpoint = {
        state: { ...state },
        motion: runtime.snapshot(),
        physics: native.snapshot(),
      };
      const project = (position) =>
        projectMagneticBody(
          track,
          position,
          station,
          lateral,
          native.sampleRoadSurface,
        );
      const run = () => {
        const rows = [];
        let touchdown = null;
        for (let tick = 0; tick < 16; tick++) {
          const before = actor.read();
          runtime.beginAdvance(state, input, DT);
          native.step(DT);
          const solved = actor.read();
          const events = runtime.finishAdvance(state);
          const adopted = actor.read();
          const surface = project(adopted.position);
          const transfer = events.find(({ type }) => type === 'jump-transfer');
          if (transfer?.payload.outcome === 'landed') touchdown = tick;
          const movement = adopted.position.clone().sub(before.position);
          const excess = movement.clone().addScaledVector(before.velocity, -DT);
          const beforeSurface = project(before.position);
          const interpolation = [0, 0.5, 1].map((alpha) => {
            const pose = runtime.pose(alpha);
            const expected = before.position
              .clone()
              .lerp(adopted.position, alpha);
            // Adoption starts both magnetic endpoints at the accepted pose.
            if (transfer?.payload.outcome === 'landed')
              expected.copy(adopted.position);
            const offset = pose.position.clone().sub(expected);
            const reference = project(expected).frame;
            return {
              alpha,
              across: offset.dot(reference.right),
              along: offset.dot(reference.tangent),
              position: pose.position.toArray(),
            };
          });
          rows.push({
            tick,
            mode: runtime.snapshot().mode,
            position: adopted.position.toArray(),
            state: { ...state },
            adoptionMove: adopted.position.distanceTo(solved.position),
            lateralError: state.lateral - surface.lateral,
            distanceError: state.distance - surface.distance,
            acrossExcess: excess.dot(beforeSurface.frame.right),
            alongExcess: excess.dot(beforeSurface.frame.tangent),
            move: movement.length(),
            contacts: solved.contacts.map(({ shape }) => shape.kind),
            events,
            interpolation,
          });
          if (touchdown !== null && tick >= touchdown + 4) break;
        }
        return {
          touchdown,
          rows,
          motion: runtime.snapshot(),
          physics: native.snapshot(),
        };
      };
      const first = run();
      Object.assign(state, checkpoint.state);
      runtime.restore(checkpoint.motion);
      native.restore(checkpoint.physics);
      assert.deepEqual(
        run(),
        first,
        'native landing and settling replay exactly',
      );
      results.push({
        tube: tube.id,
        lateral,
        pitch,
        touchdown: first.touchdown,
        rows: first.rows,
      });
    }
  for (const result of results) {
    const label = `${result.tube}, lane ${result.lateral}, pitch ${result.pitch}`;
    assert.notEqual(result.touchdown, null, `${label}: native touchdown`);
    const at = result.rows[result.touchdown];
    assert.ok(at.adoptionMove < 1e-8, `${label}: preserve solved contact pose`);
    assert.ok(
      Math.abs(at.lateralError) < 0.02,
      `${label}: lateral coordinate error ${at.lateralError}m`,
    );
    assert.ok(
      Math.abs(at.distanceError) < 0.02,
      `${label}: station coordinate error ${at.distanceError}m`,
    );
    const transfer = at.events.find(({ type }) => type === 'jump-transfer');
    assert.ok(
      Math.abs(transfer.payload.to - at.state.distance) < 1e-7,
      `${label}: transfer credit uses canonical station`,
    );
    for (const row of result.rows.slice(result.touchdown + 1)) {
      assert.equal(row.mode, 'magnetic', `${label}: retained traction`);
      assert.equal(row.state.resetCount, 0, `${label}: no recovery reset`);
      assert.ok(
        !row.contacts.includes('racer'),
        `${label}: no racer can cause this correction`,
      );
      assert.ok(
        Math.abs(row.acrossExcess) < 0.2,
        `${label}: unexpected sideways displacement ${row.acrossExcess}m`,
      );
      assert.ok(
        Math.abs(row.alongExcess) < 0.2,
        `${label}: unexpected longitudinal displacement ${row.alongExcess}m`,
      );
    }
    for (const row of result.rows.slice(result.touchdown)) {
      for (const pose of row.interpolation) {
        assert.ok(
          Math.abs(pose.across) < 0.05,
          `${label}: alpha ${pose.alpha} sideways presentation shift`,
        );
        assert.ok(
          Math.abs(pose.along) < 0.05,
          `${label}: alpha ${pose.alpha} longitudinal presentation shift`,
        );
      }
    }
  }
});
