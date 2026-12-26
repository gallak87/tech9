import test from 'node:test';
import assert from 'node:assert/strict';
import { createNomadTrack } from '../src/levels/nomad/track/model.js';
import { createDevices } from '../src/levels/nomad/devices.js';
import createNomad from '../src/levels/nomad/index.js';
import createLastConvoy from '../src/levels/eliminator-nomad/index.js';
import { VEHICLE_HULL } from '../src/physics/hull.js';
import { advanceSession } from '../src/core/session-runtime.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import {
  COMBAT_RULES,
  createCombatSimulation,
  isCombatDevice,
} from '../src/pickups/combat.js';
import {
  createPickupSimulation,
  VECTOR_PROPULSION,
} from '../src/pickups/simulation.js';

const track = createNomadTrack();
const devices = createDevices(track);

for (const level of [createNomad(), createLastConvoy()]) {
  const course = level.createTrack();
  test(`${course.name}: a stock Kestrel can collect every opposing pair at cruise and boost on moving decks`, async (t) => {
    const layout = level.racing.createDevices(course);
    const gates = layout.filter((d) => d.type !== 'vector');
    assert.equal(gates.length, 2 * course.carriers.length);
    const collisionWorld = await level.createCollisionWorld({ track: course });
    const dynamics = await level.createDynamics({
      track: course,
      collisionWorld,
    });
    t.after(() => {
      dynamics.dispose();
      collisionWorld.dispose();
    });
    const race = { runoutControl: (_state, input) => input, step: () => [] };
    const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', course.pace);
    for (let i = 0; i < gates.length; i += 2) {
      const shield = gates[i],
        weapon = gates[i + 1];
      assert.equal(shield.type, 'aegis');
      assert.ok(isCombatDevice(weapon.type));
      assert.ok(shield.lateral * weapon.lateral < 0);
      for (const gate of [shield, weapon])
        assert.ok(
          Math.abs(gate.lateral) > gate.width / 2 + VEHICLE_HULL.halfWidth,
          gate.id,
        );
      const carrier = course.carrierAt(shield.distance);
      assert.equal(course.carrierAt(weapon.distance), carrier);
      const slope =
        (weapon.lateral - shield.lateral) / (weapon.distance - shield.distance);
      for (const boost of [false, true]) {
        const label = `${weapon.id}/${boost ? 'boost' : 'cruise'}`;
        dynamics.reset();
        const context = { track: course, collisionWorld, dynamics };
        const runtime = createDeviceRuntime({
          track: course,
          devices: layout,
          combat: createCombatSimulation(context),
          motion: level.createRuntime(context),
        });
        const state = {
          ...createVehicleState('kestrel'),
          distance: shield.distance - 14,
          lateral: shield.lateral - 14 * slope,
          heading: Math.atan(slope),
          speed: boost ? boostSpeed : cruiseSpeed,
          time: carrier.motion.period * (boost ? 0.75 : 0.25),
        };
        const collected = [];
        try {
          runtime.reset({ state });
          for (
            let tick = 0;
            tick < 360 && state.distance < weapon.distance + 10;
            tick++
          ) {
            // Follow a diagonal in deck coordinates with ordinary steering.
            const lane = course.surfaceAtTime(
              state.distance,
              state.lateral,
              state.time,
            );
            const line =
              shield.lateral + (state.distance - shield.distance) * slope;
            const yaw =
              lane.curvature * state.speed +
              13 * (slope + (line - state.lateral) / 28 - state.heading);
            const steer = Math.max(-1, Math.min(1, -yaw / 1.5));
            advanceSession({
              state,
              runtime,
              race,
              dynamics,
              dt: 1 / 120,
              input: { throttle: 1, steer, boost },
              presentation: false,
              emit(event) {
                assert.ok(
                  !['impact', 'road-departure', 'road-recovery'].includes(
                    event.type,
                  ),
                  label,
                );
                if (event.type === 'pickup-activate') {
                  collected.push(event.payload.deviceId);
                  const point = course.pointAtTime(
                    state.distance,
                    state.lateral,
                    state.time,
                  );
                  assert.ok(
                    runtime.pose(1).position.distanceTo(point) < 3,
                    label,
                  );
                  assert.equal(state.boosting, boost, label);
                }
              },
            });
            assert.equal(runtime.pose(1).grounded, true, label);
          }
          assert.deepEqual(collected, [shield.id, weapon.id], label);
          assert.ok(runtime.readFrame().aegisRemaining > 0, label);
        } finally {
          runtime.dispose();
        }
      }
    }
  });
}

test('Low keeps seven wide chevrons on each active Vector strip', () => {
  const vectors = devices.filter((d) => d.type === 'vector');
  assert.equal(vectors.length, 4);
  for (const d of vectors) {
    assert.equal(Math.floor((d.length - 16) / d.lowChevronSpacing) + 1, 7);
    assert.ok(
      d.lowChevronWidth >= 1.5 && d.lowChevronWidth < d.lowChevronSpacing / 2,
    );
  }
});

test('every Nomad transfer has a usable attack approach and the gates stay on supported road', () => {
  const attacks = devices.filter((entry) => isCombatDevice(entry.type));
  const charge = {
    arc: COMBAT_RULES.arcDelay,
    ion: COMBAT_RULES.wakeDuration,
    repulsor: COMBAT_RULES.pulseDelay,
  };
  for (const jump of track.jumps) {
    const carrier = track.carriers.find(
      (entry) => entry.id === jump.departureCarrierId,
    );
    assert.ok(
      attacks.some(
        ({ distance }) => distance > carrier.start && distance < jump.takeoff,
      ),
      `${carrier.name} offers an attack before takeoff`,
    );
  }
  for (const device of attacks) {
    const start = device.distance - device.length / 2;
    const end = device.distance + device.length / 2;
    for (const jump of track.jumps) {
      const landingEnd = Math.max(jump.landingEnd, jump.recovery);
      assert.ok(end < jump.takeoff || start > landingEnd, device.id);
      if (end < jump.takeoff)
        assert.ok(
          jump.takeoff - end >=
            charge[device.type] * VECTOR_PROPULSION.cruiseSpeed,
          device.id,
        );
      if (start > landingEnd) assert.ok(start - landingEnd > 8, device.id);
    }
  }
  for (const { id, distance, lateral, length, width } of devices)
    for (const end of [-length / 2, length / 2])
      for (const edge of [-width / 2, width / 2])
        assert.equal(
          track.surfaceCoverage(distance + end, lateral + edge),
          1,
          id,
        );
});

test('the opening Vector and side-lane Repulsor activate independently and only once', () => {
  const pulse = devices.find((entry) => entry.type === 'repulsor');
  const vector = devices.find((entry) => entry.id === 'nomad-tailforge-vector');
  const start = Math.min(
    pulse.distance - pulse.length / 2,
    vector.distance - vector.length / 2,
  );
  const end = Math.max(
    pulse.distance + pulse.length / 2,
    vector.distance + vector.length / 2,
  );
  for (const lateral of [0, pulse.lateral]) {
    let state = {
      distance: start - 10,
      lateral,
      heading: 0,
      speed: 100,
      grounded: true,
    };
    const simulation = createPickupSimulation({
      trackLength: track.length,
      closed: false,
      devices,
      vehicle: state,
    });
    const activations = [];
    while (state.distance < end + 10) {
      const next = { ...state, distance: state.distance + 5 };
      const before = simulation.beforeStep({ throttle: 1 }, 0.05, state);
      activations.push(
        ...before.events,
        ...simulation.afterStep(state, next, { throttle: 1 }),
      );
      state = next;
    }
    const count = (id) =>
      activations.filter(
        (event) =>
          event.type === 'pickup-activate' && event.payload.deviceId === id,
      ).length;
    assert.equal(count(vector.id), lateral === 0 ? 1 : 0);
    assert.equal(count(pulse.id), lateral === 0 ? 0 : 1);
  }
});
