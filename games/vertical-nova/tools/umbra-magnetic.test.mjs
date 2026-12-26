import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MathUtils, Vector3 } from 'three';
import createUmbraLevel from '../src/levels/umbra/index.js';
import { tidalResponse } from '../src/levels/umbra/track/forces.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { withMagneticBoundaries } from '../src/physics/magnetic-boundaries.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';

const level = createUmbraLevel();
const track = level.createTrack();
const devices = level.racing.createDevices(track);
const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
const hz = 120;
let collisionWorld, dynamics, runtime;

before(async () => {
  collisionWorld = level.createCollisionWorld({ track });
  dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  runtime = createDeviceRuntime({
    track,
    devices,
    motion: level.createRuntime({
      track,
      collisionWorld,
      dynamics,
      settings: { steeringAssist: 0.3 },
      presentation: false,
    }),
  });
});

after(() => {
  runtime?.dispose();
  dynamics?.dispose();
  collisionWorld?.dispose();
});

function start(distance, speed, lateral, heading = 0) {
  dynamics.reset();
  const state = {
    ...createVehicleState('kestrel'),
    distance,
    speed,
    lateral,
    heading,
  };
  runtime.reset({ state });
  return state;
}

function step(state, speed, steer) {
  const events = runtime.advance(
    state,
    { throttle: 1, brake: 0, boost: speed === boostSpeed, steer },
    1 / hz,
  );
  for (const { type } of events) {
    if (
      ['impact', 'jump-miss', 'road-departure', 'road-recovery'].includes(type)
    )
      assert.fail(`${type} at ${state.distance} m, lateral ${state.lateral} m`);
  }
  assert.equal(state.resetCount, 0);
  return events;
}

// Aim through the bend and damp the lateral drift using only pilot steering.
// The ship's positive lateral axis points to pilot-left.
function drive(state, speed, lane) {
  const frame = track.sampleSurface(state.distance, state.lateral);
  const steer = MathUtils.clamp(
    (-frame.curvature * state.speed) / 1.5 +
      2.5 * (state.heading + state.lateralSpeed / state.speed) +
      0.05 * (state.lateral - lane),
    -1,
    1,
  );
  const events = step(state, speed, steer);
  assert.equal(
    runtime.pose(1).grounded,
    true,
    `lost support at ${state.distance} m`,
  );
  assert.ok(state.speed > speed * 0.85, `lost pace at ${state.distance} m`);
  return events
    .filter((e) => e.type === 'pickup-activate')
    .map((e) => e.payload.deviceId);
}

for (const speed of [cruiseSpeed, boostSpeed]) {
  test(`Umbra reverses the pull through the Bearing on both lines at ${speed} m/s`, (t) => {
    const zone = track.tidalZones.find((z) => z.id === 'bearing-tide');
    for (const base of [0, track.length]) {
      const times = [];
      for (const entry of [-10, 15]) {
        const exposed = entry < 0;
        const state = start(base + zone.start - 50, speed, entry);
        const end = base + zone.end + 60;
        const collected = [];
        let min = 0,
          max = 0,
          previous = 0,
          inverted = false,
          crossed = false;
        for (let tick = 0; tick < 10 * hz && state.distance < end; tick++) {
          // Start the wider crossing earlier so both lines meet at the null.
          const lead = exposed ? 95 : 118;
          const lane =
            entry * Math.tanh((base + 4650 - state.distance - lead) / 128);
          collected.push(...drive(state, speed, lane));
          const { lateralAcceleration: pull } = tidalResponse(
            track,
            state.distance,
            state.lateral,
          );
          // Measure hull roll independently of the steep dive.
          const { tangent } = track.sample(state.distance);
          const vertical = new Vector3(0, 1, 0)
            .addScaledVector(tangent, -tangent.y)
            .normalize();
          const up = new Vector3(0, 1, 0).applyQuaternion(
            runtime.pose(1).quaternion,
          );
          const rollCos = up.dot(vertical);
          if (previous < 0 && pull >= 0) {
            assert.ok(Math.abs(state.distance - base - 4650) < 5);
            assert.ok(Math.abs(state.lateral) < 3);
            assert.ok(
              Math.abs(rollCos) < 0.1,
              'pull changes sign on the vertical road',
            );
            crossed = true;
          }
          previous = pull;
          min = Math.min(min, pull);
          max = Math.max(max, pull);
          inverted ||= rollCos < -0.99;
        }
        assert.ok(state.distance >= end && crossed && inverted);
        assert.ok(state.lateral * entry < 0, 'exit on the opposite shoulder');
        assert.deepEqual(collected, exposed ? ['bearing-vector'] : []);
        if (exposed) assert.ok(min < -30 && max > 30);
        else assert.ok(min < -5 && max > 5 && min > -27 && max < 27);
        times.push(state.time);
        if (!base)
          t.diagnostic(
            `${exposed ? 'exposed' : 'sheltered'} ${state.time.toFixed(3)} s, ${min.toFixed(1)} to ${max.toFixed(1)} m/s²`,
          );
      }
      assert.ok(times[0] < times[1], 'the exposed Vector rewards commitment');
    }
  });

  test(`Umbra lets a Kestrel collect each shield and weapon pair at ${speed} m/s`, () => {
    const gates = devices.filter((d) => d.type !== 'vector');
    assert.equal(gates.length, 18);
    for (let i = 0; i < gates.length; i += 2) {
      const shield = gates[i],
        weapon = gates[i + 1];
      assert.equal(shield.type, 'aegis');
      assert.notEqual(weapon.type, 'aegis');
      // Approach the first gate already pointing toward its partner across the bend.
      const slope =
        (weapon.lateral - shield.lateral) / (weapon.distance - shield.distance);
      const bend = track.sampleSurface(
        shield.distance + 40,
        shield.lateral,
      ).curvature;
      const heading = MathUtils.clamp(slope + 0.17 * bend * speed, -0.26, 0.26);
      const state = start(shield.distance - 6, speed, shield.lateral, heading);
      const collected = [];
      const end = weapon.distance + weapon.length / 2;
      for (let tick = 0; tick < 2 * hz && state.distance < end; tick++) {
        const lane =
          shield.lateral + slope * (state.distance - shield.distance + 100);
        collected.push(...drive(state, speed, lane));
      }
      assert.ok(state.distance >= end);
      assert.deepEqual(collected, [shield.id, weapon.id]);
    }
  });

  test(`Umbra's inside Vector and sheltered outside carry through the lap seam at ${speed} m/s`, () => {
    const gate = devices.find((d) => d.id === 'home-vector');
    const times = [];
    for (const lane of [gate.lateral, 14]) {
      const state = start(gate.distance - 150, speed, lane);
      const collected = [];
      const end = track.length + 18;
      let peak = 0;
      for (let tick = 0; tick < 5 * hz && state.distance < end; tick++) {
        collected.push(...drive(state, speed, lane));
        assert.ok(state.lateral * lane > 0);
        if (Math.abs(state.distance - gate.distance) < gate.length / 2) {
          const { lateralAcceleration } = tidalResponse(
            track,
            state.distance,
            state.lateral,
          );
          peak = Math.max(peak, -lateralAcceleration);
        }
      }
      assert.ok(state.distance >= end);
      assert.deepEqual(collected, lane < 0 ? [gate.id] : []);
      assert.ok(lane < 0 ? peak > 25 : peak > 0 && peak < 15);
      times.push(state.time);
    }
    assert.ok(times[0] < times[1]);
  });
}

for (const [index, jump] of track.jumps.entries()) {
  test(`Umbra bends the flight at ${jump.label} and restores steering on both laps`, (t) => {
    const lip = track.sample(jump.takeoff - 1);
    for (const base of [0, track.length]) {
      for (const speed of [170, cruiseSpeed, boostSpeed]) {
        for (const offset of [-8, 0, 8]) {
          const label = `${jump.id} lap ${base ? 2 : 1}, ${speed} m/s, offset ${offset} m`;
          // Cross a real lip. Preserve the requested centre speed or give
          // off-centre runs 24 m of road to pick up lateral momentum.
          const approach = offset === 0 ? 2 : 24;
          const state = start(base + jump.takeoff - approach, speed, offset);
          let launch, land, firstSecond;
          for (let tick = 0; tick < 4 * hz && land === undefined; tick++) {
            // Centre launches coast. Offset launches trim back toward centre.
            const steer = launch === undefined ? 0 : offset * 0.04;
            for (const { type, payload } of step(state, speed, steer)) {
              if (type === 'jump-launch') {
                assert.equal(payload.id, jump.id, label);
                assert.ok(Math.abs(payload.speed - speed) < 2, label);
                assert.ok(Math.abs(state.lateral - offset) < 0.5, label);
                launch = tick;
              }
              if (type === 'jump-transfer') {
                assert.equal(payload.id, jump.id, label);
                assert.equal(payload.outcome, 'landed', label);
                land = tick;
              }
            }
            const pose = runtime.pose(1);
            assert.equal(
              pose.grounded,
              launch === undefined || land !== undefined,
              label,
            );
            if (!offset && tick - launch === hz)
              firstSecond = pose.position
                .clone()
                .sub(lip.position)
                .dot(lip.right);
          }
          const air = (land - launch) / hz;
          const remaining = base + jump.landingEnd - state.distance;
          assert.ok(air > (index ? 2.5 : 1.5), label);
          assert.ok(state.distance > base + jump.landingStart, label);
          assert.ok(
            remaining > (index ? 275 : 200),
            `${label} has ${remaining} m left`,
          );
          assert.ok(state.speed > speed * 0.85, label);
          if (!offset) {
            const dx = runtime
              .pose(1)
              .position.clone()
              .sub(lip.position)
              .dot(lip.right);
            assert.ok(
              index ? dx > 60 : dx < -20,
              `${label} deflection ${dx} m`,
            );
            assert.ok(
              firstSecond / dx < 0.8 / air,
              'unsteered flight bends away from the straight chord',
            );
            if (!base)
              t.diagnostic(
                `${label} flew ${air.toFixed(3)} s, deflected ${dx.toFixed(1)} m, ${remaining.toFixed(1)} m of deck left`,
              );
          }
          for (let tick = 0; tick < hz; tick++) drive(state, speed, 0);
          assert.ok(
            Math.abs(state.lateral) < 8,
            `${label} recovers toward centre`,
          );
        }
      }
    }
  });
}
