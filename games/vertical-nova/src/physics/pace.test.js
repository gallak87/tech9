import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  createVehicleState,
  getVehiclePace,
  stepVehicle,
  STEERING_ASSIST,
} from './index.js';
import { SHIPS, vehicleHandling } from '../ships/catalog.js';
import { tuningDeltas } from '../ships/tuning.js';
import { VECTOR_PROPULSION } from '../pickups/simulation.js';
import { SHATTERLINE_PACE } from '../levels/shatterline/pace.js';
import { getRacerControl } from '../race/racers.js';

const dt = 1 / 120;
const idle = { throttle: 0, brake: 0, airbrake: false, boost: false, steer: 0 };
const plane = (grade = 0, curvature = 0) => ({
  width: 5000,
  length: 100000,
  sample: () => ({
    tangent: { x: 0, y: grade, z: Math.sqrt(1 - grade ** 2) },
    right: { x: 1, y: 0, z: 0 },
    curvature,
  }),
});
const advance = (
  state,
  controls,
  seconds,
  road = plane(),
  pace = SHATTERLINE_PACE,
) => {
  const events = [];
  for (let tick = 0; tick < seconds * 120; tick++)
    events.push(
      ...stepVehicle(state, { ...idle, ...controls }, road, dt, { pace }),
    );
  return events;
};
function baselineSequence(pace) {
  const results = [];
  for (const ship of SHIPS) {
    const state = { ...createVehicleState(ship.id), speed: 85 },
      events = [];
    for (let tick = 0; tick < 1200; tick++)
      events.push(
        ...stepVehicle(
          state,
          {
            throttle: tick < 800 ? 1 : 0,
            boost: tick >= 180 && tick < 500,
            brake: tick >= 1000 ? 0.7 : 0,
            airbrake: tick >= 850 && tick < 1000,
            steer: Math.sin(tick / 77) * 0.2,
          },
          plane(-0.55),
          dt,
          {
            ...(tick >= 600 && tick < 650
              ? { propulsion: { cruiseSpeed: 166, thrust: 1800 } }
              : {}),
            pace,
          },
        ),
      );
    results.push({ state, events });
  }
  return results;
}

test('omitted and neutral pace reproduce the committed fleet controls exactly', () => {
  const baseline = baselineSequence();
  // Captured from 7c115c94 before the optional pace contract, then updated for Shrike v2 handling.
  assert.equal(
    createHash('sha256').update(JSON.stringify(baseline)).digest('hex'),
    'a35d2d91da5d6fa5c98873c053ea65d9beda5fbd9a7d51aa2886619e26f2888a',
  );
  assert.deepEqual(baselineSequence({}), baseline);
  assert.deepEqual(
    baselineSequence({
      cruiseScale: 1,
      boostScale: 1,
      aerodynamicDragScale: 1,
      overspeedDeceleration: 1,
    }),
    baseline,
  );
  assert.equal(STEERING_ASSIST, 0.3);
});

test('tuning is bounded, relative to fleet upgrades and keeps each ship’s specialty', () => {
  assert.deepEqual(
    tuningDeltas({ power: 40, grip: -4, boost: 0.5, airbrake: NaN, air: '3' }),
    {
      thrust: -6,
      speed: 3,
      grip: 9,
      turn: -6,
      intensity: 0,
      duration: 0,
      airbrake: 0,
      air: 0,
    },
  );
  const enhancements = { speed: 3, acceleration: 3, boost: 3, handling: 3 };
  const setup = (shipId, notch) =>
    vehicleHandling({
      shipId,
      enhancements,
      tuning: { power: notch, boost: notch, grip: notch },
    });
  for (const { id: shipId } of SHIPS) {
    const base = vehicleHandling({ shipId, enhancements });
    assert.deepEqual(setup(shipId, 0), base);
    const plus = setup(shipId, 3);
    const minus = setup(shipId, -3);
    assert.equal(plus.cruiseSpeed, base.cruiseSpeed * 1.03);
    assert.equal(plus.boostSpeed, base.boostSpeed * 1.03);
    assert.equal(plus.thrust, base.thrust * 0.94);
    assert.equal(plus.boostDrain, base.boostDrain / 1.09);
    assert.equal(plus.turn, base.turn * 1.06);
    assert.equal(plus.grip, base.grip * 0.91);
    if (shipId !== 'needle') {
      assert.ok(plus.cruiseSpeed < setup('needle', -3).cruiseSpeed);
      assert.ok(plus.boostSpeed < setup('needle', -3).boostSpeed);
    }
    if (shipId !== 'shrike')
      assert.ok(minus.thrust < setup('shrike', 3).thrust);
    if (shipId !== 'bastion')
      assert.ok(plus.boostDrain > setup('bastion', -3).boostDrain);
  }
});

test('tuned controls change acceleration, course pace and braking only when engaged', () => {
  const drive = (tuning, controls = {}, speed = 0) => {
    const state = { ...createVehicleState('kestrel'), speed, tuning };
    advance(state, { throttle: 1, ...controls }, 0.25);
    return state;
  };
  assert.ok(drive({ power: -3 }).speed > drive({ power: 3 }).speed);
  const target = getVehiclePace('kestrel', SHATTERLINE_PACE).cruiseSpeed * 1.03;
  assert.equal(drive({ power: 3 }, {}, target).speed, target);
  const turn = (airbrake, held) =>
    drive({ airbrake }, { airbrake: held, steer: 0.45 }, 80);
  assert.equal(turn(-3, false).heading, turn(3, false).heading);
  const gradual = turn(-3, true),
    sharp = turn(3, true);
  assert.ok(Math.abs(sharp.heading) > Math.abs(gradual.heading));
  assert.ok(sharp.speed < gradual.speed);
});

test('course pace preserves distinct fleet equilibria, reserve costs and launch thrust', () => {
  for (const ship of SHIPS) {
    const pace = getVehiclePace(ship.id, SHATTERLINE_PACE);
    for (const boost of [false, true]) {
      const speed = boost ? pace.boostSpeed : pace.cruiseSpeed;
      const state = { ...createVehicleState(ship.id), speed };
      advance(state, { throttle: 1, boost }, 1);
      assert.ok(
        Math.abs(state.speed - speed) < 1e-9,
        `${ship.id} maintains its flat-road equilibrium`,
      );
      assert.ok(
        Math.abs(
          state.energy - (boost ? 100 - ship.handling.boostDrain : 100),
        ) < 1e-9,
      );
    }
    const normal = createVehicleState(ship.id),
      paced = createVehicleState(ship.id);
    advance(normal, { throttle: 1 }, dt, plane(), null);
    advance(paced, { throttle: 1 }, dt);
    assert.equal(
      paced.speed,
      normal.speed,
      'higher equilibrium does not grant a launch impulse',
    );
  }
});

test('Slipstream scales its extra thrust with cruise and its top speed with boost', () => {
  const road = plane();
  const tick = (speed, pace) => {
    const state = { ...createVehicleState('shrike'), speed };
    stepVehicle(state, idle, road, dt, { pace, slipstream: true });
    return state.speed;
  };
  const { boostScale, cruiseScale } = SHATTERLINE_PACE;
  const target = getVehiclePace('shrike', SHATTERLINE_PACE).boostSpeed * 1.12;
  assert.ok(tick(0, { cruiseScale }) > tick(0, null));
  assert.equal(tick(0, { boostScale }), tick(0, null));
  assert.ok(Math.abs(tick(target, SHATTERLINE_PACE) - target) < 1e-9);
});

test('Slipstream gains on a cruising rival at each ship’s actual race pace', () => {
  const road = plane();
  const throttle = { ...idle, throttle: 1 };
  for (const { id } of SHIPS) {
    for (const rank of [0, 3]) {
      const state = {
        ...createVehicleState(id),
        enhancements: { speed: rank, acceleration: rank },
      };
      const pace = SHATTERLINE_PACE;
      const { cruiseSpeed, boostSpeed } = getVehiclePace(
        id,
        pace,
        vehicleHandling(state),
      );
      state.speed = cruiseSpeed;
      const rival = { ...state, distance: 60 };
      for (let tick = 0; tick < 240; tick++) {
        stepVehicle(state, throttle, road, dt, { pace, slipstream: true });
        stepVehicle(rival, throttle, road, dt, { pace });
      }
      assert.ok(
        state.distance > rival.distance,
        `${id} rank ${rank} closes 60 m`,
      );
      assert.equal(state.energy, 100);
      // A draft should keep pulling even when the pilot is already boosting.
      state.speed = boostSpeed;
      stepVehicle(state, { ...throttle, boost: true }, road, dt, {
        pace,
        slipstream: true,
      });
      assert.ok(state.speed > boostSpeed);
      assert.ok(state.energy < 100);
    }
  }
});

test('Vector launches a drafting ship without multiplying the surge, and brakes still override it', () => {
  const road = plane();
  const tick = (speed, options, brake = 0) => {
    const state = { ...createVehicleState(), speed };
    stepVehicle(state, { ...idle, brake }, road, dt, {
      pace: SHATTERLINE_PACE,
      ...options,
    });
    return state.speed;
  };
  const strip = { propulsion: VECTOR_PROPULSION };
  const draft = { slipstream: true };
  const both = { ...strip, ...draft };
  assert.equal(tick(90, both), tick(90, strip));
  assert.equal(tick(220, both), tick(220, draft));
  assert.equal(tick(220, both, 1), tick(220, {}, 1));
});

test('earned downhill speed carries smoothly, coasts passively and obeys both brakes', () => {
  for (const ship of SHIPS) {
    const pace = getVehiclePace(ship.id, SHATTERLINE_PACE);
    const start = { ...createVehicleState(ship.id), speed: pace.boostSpeed };
    const powered = { ...start },
      coast = { ...start },
      brake = { ...start },
      airbrake = { ...start };
    advance(powered, { throttle: 1 }, 2, plane(-0.75));
    advance(coast, {}, 2, plane(-0.75));
    advance(brake, { throttle: 1, boost: true, brake: 1 }, 2, plane(-0.75));
    advance(airbrake, { airbrake: true }, 2, plane(-0.75));
    assert.ok(
      powered.speed > coast.speed &&
        coast.speed > airbrake.speed &&
        airbrake.speed > brake.speed,
      `${ship.id} distinguishes engine, passive carry, airbrake and wheel brake`,
    );
    assert.ok(
      powered.speed < start.speed && powered.speed > pace.cruiseSpeed,
      `${ship.id} retains some boost speed on the descent after release`,
    );
    assert.equal(brake.boosting, false, 'brake overrides requested boost');
    advance(brake, { brake: 1 }, 10, plane(-0.75));
    assert.equal(brake.speed, 0);
    const distance = brake.distance;
    advance(brake, {}, 2, plane(-0.75));
    assert.equal(
      brake.distance,
      distance,
      'a parked craft remains held on a steep grade',
    );
    const next = { ...start };
    advance(next, { throttle: 1 }, dt, plane(-0.75));
    assert.ok(
      next.speed < start.speed && start.speed - next.speed < 0.5,
      'boost release does not clamp retained speed',
    );
  }
});

test('pace has stable long-grade speed and deterministic control replay', () => {
  const grade = -0.8;
  const road = plane(grade);
  for (const ship of SHIPS) {
    const { cruiseSpeed, overspeedDeceleration } = getVehiclePace(
      ship.id,
      SHATTERLINE_PACE,
    );
    // At full throttle above cruise, gravity along the road balances
    // the excess-speed resistance. Each chassis has its own terminal speed.
    const resistance = (ship.handling.thrust - 4.4) * overspeedDeceleration;
    const terminal = cruiseSpeed * Math.sqrt(1 - (9.81 * grade) / resistance);
    const state = { ...createVehicleState(ship.id), speed: 220 };
    advance(state, { throttle: 1 }, 120, road);
    const before = state.speed;
    advance(state, { throttle: 1 }, 30, road);
    assert.ok(
      Math.abs(state.speed - before) < 0.001,
      'powered descent converges rather than accelerating without limit',
    );
    assert.ok(
      state.speed > cruiseSpeed && Math.abs(state.speed - terminal) < 0.001,
      `${ship.id} settles at ${terminal} m/s on the long grade, got ${state.speed}`,
    );
    const saved = structuredClone(state);
    const events = advance(
      state,
      { throttle: 1, boost: true, steer: 0.01 },
      2,
      road,
    );
    const repeat = structuredClone(saved);
    assert.deepEqual(
      advance(repeat, { throttle: 1, boost: true, steer: 0.01 }, 2, road),
      events,
    );
    assert.deepEqual(repeat, state);
  }
});

test('rivals use the same pace on straights and still brake for real corners', () => {
  for (const ship of SHIPS) {
    const pace = getVehiclePace(ship.id, SHATTERLINE_PACE);
    const state = {
      ...createVehicleState(ship.id),
      speed: (pace.cruiseSpeed + ship.handling.cruiseSpeed) / 2,
      energy: 0,
    };
    const straight = { ...plane(), width: 50, pace: SHATTERLINE_PACE };
    const controls = getRacerControl(state, straight);
    assert.equal(
      controls.throttle,
      1,
      'rival continues toward the course cruise speed',
    );
    assert.equal(controls.brake, 0);
    const corner = getRacerControl(
      { ...state, speed: 180 },
      { ...straight, ...plane(0, 0.006) },
      { difficulty: 'hard' },
    );
    assert.ok(
      corner.brake > 0.3,
      'the profile does not erase meaningful corner braking',
    );
    assert.equal(corner.boost, false);
  }
});
