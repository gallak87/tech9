import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createEquipmentSystem } from './runtime.js';
import { createMagneticRuntime } from '../core/session-runtime.js';
import { createRapierWorld } from '../physics/rapier-world.js';
import { withMagneticBoundaries } from '../physics/magnetic-boundaries.js';
import { createVehicleState } from '../physics/index.js';
import { SHIPS } from '../ships/catalog.js';
import { createCombatSimulation } from '../pickups/combat.js';
import {
  sampleHazardSurface,
  mitigateHazardSurface,
} from '../physics/hazard-surface.js';
import {
  mitigateHazardImpact,
  racerImpact,
} from '../physics/contact-feedback.js';
import {
  combatDisruption,
  sampleCombatDisruption,
} from '../pickups/combat-consequences.js';
const track = {
  id: 'equipment-road',
  length: 2000,
  width: 28,
  closed: false,
  finishDistance: 1900,
  jumps: [],
  sample: (distance) => ({
    position: new T.Vector3(0, 0, distance),
    quaternion: new T.Quaternion(),
    tangent: new T.Vector3(0, 0, 1),
    right: new T.Vector3(1, 0, 0),
    up: new T.Vector3(0, 1, 0),
    curvature: 0,
  }),
};
test('issued pursuit cadence repeats held fire without changing ordinary Lance cooldown or held-edge behavior', () => {
  const state = { equipment: ['lance'] };
  let issuedShots = 0,
    normalShots = 0;
  const issued = createEquipmentSystem({
    motion: {},
    combat: { canFireLance: () => true, fireLance: () => ++issuedShots },
    tuning: { lance: { cooldown: 1.2, autoRepeat: true } },
  });
  const normal = createEquipmentSystem({
    motion: {},
    combat: { canFireLance: () => true, fireLance: () => ++normalShots },
  });
  issued.reset({ state });
  normal.reset({ state });
  assert.equal(issued.hud(state).slots[0].autoRepeat, true);
  assert.equal(normal.hud(state).slots[0].autoRepeat, false);
  for (let i = 0; i < 480; i++) {
    issued.beforeStep(state, { equipment1: true }, 1 / 120);
    normal.beforeStep(state, { equipment1: true }, 1 / 120);
  }
  assert.equal(issuedShots, 4);
  assert.equal(normalShots, 1);
  const saved = issued.snapshot();
  issued.restore(saved);
  assert.deepEqual(issued.snapshot(), saved);
  assert.throws(
    () =>
      createEquipmentSystem({
        motion: {},
        tuning: { lance: { cooldown: -1 } },
      }),
    /tuning/,
  );
});
test('independent equipment slots, cooldown edge, snapshot and one-hit shield', () => {
  const state = {
    ...createVehicleState(),
    equipment: [null, 'injector'],
    energy: 10,
  };
  const gear = createEquipmentSystem({ motion: {} });
  gear.reset({ state });
  gear.beforeStep(state, { equipment1: true }, 0.01);
  assert.equal(state.energy, 10);
  gear.beforeStep(state, { equipment2: true }, 0.01);
  assert.equal(state.energy, 55);
  for (let i = 0; i < 1600; i++)
    gear.beforeStep(state, { equipment2: true }, 0.01);
  assert.equal(state.energy, 55, 'holding cannot repeat');
  const saved = gear.snapshot();
  gear.restore(saved);
  assert.deepEqual(gear.snapshot(), saved);
  gear.beforeStep(state, {}, 0.01);
  gear.beforeStep(state, { equipment2: true }, 0.01);
  assert.equal(state.energy, 100);
  state.equipment = ['deflector', 'lance'];
  let shots = 0;
  const twin = createEquipmentSystem({
    motion: {},
    combat: { fireLance: () => ++shots },
  });
  twin.reset({ state });
  twin.beforeStep(state, { equipment1: true, equipment2: true }, 0.01);
  assert.equal(shots, 1);
  assert.ok(twin.absorbHit());
  assert.equal(twin.absorbHit(), false);
  assert.deepEqual(
    twin.snapshot().slots.map((slot) => slot.remaining),
    [16, 26],
  );
});
test('Deflector expiry emits one release cue and a consumed field cannot expire twice', () => {
  const state = { equipment: ['deflector'] };
  const gear = createEquipmentSystem({ motion: {} });
  gear.reset({ state });
  gear.beforeStep(state, { equipment1: true }, 0.01);
  const expired = gear.beforeStep(state, {}, 2.5);
  assert.deepEqual(expired.events, [
    { type: 'equipment-expire', payload: { kind: 'deflector' } },
  ]);
  assert.equal(gear.snapshot().shield, false);
  assert.deepEqual(gear.beforeStep(state, {}, 0.01).events, []);
  gear.reset({ state });
  gear.beforeStep(state, { equipment1: true }, 0.01);
  assert.equal(gear.absorbHit(), true);
  assert.deepEqual(gear.beforeStep(state, {}, 3).events, []);
});

test('Slipstream checks a prior bound rival before its next update, without firing road pickups', () => {
  const combat = createCombatSimulation({ track });
  const make = (distance) => ({
    state: { distance, lateral: 0, speed: 80 },
    pose: () => ({
      grounded: true,
      position: track.sample(distance).position,
      quaternion: new T.Quaternion(),
    }),
    hit: () => false,
    notify() {},
  });
  const player = make(100),
    rival = make(140);
  combat.bind('player', player);
  combat.bind('rival', rival);
  combat.step(0.01);

  const gear = createEquipmentSystem({ motion: {}, combat });
  const state = {
    ...createVehicleState(),
    equipment: ['slipstream', 'injector', 'lance'],
    energy: 100,
  };
  gear.reset({ state });
  const snapshot = gear.snapshot();
  const reasons = () => gear.hud(state).slots.map((slot) => slot.blocked);
  assert.deepEqual(reasons(), ['', 'Full', '']);
  rival.state.distance = 90;
  state.energy = 40;
  assert.deepEqual(reasons(), ['No target', '', '']);
  const grounded = player.pose;
  player.pose = () => ({ ...grounded(), grounded: false });
  assert.deepEqual(reasons(), ['No target', '', 'Land']);
  assert.deepEqual(gear.snapshot(), snapshot);
  player.pose = grounded;
  rival.state.distance = 140;
  assert.equal(combat.draftTarget('player'), null);
  combat.bind('player', player);
  assert.equal(combat.draftTarget('player'), 'rival');
  assert.ok(
    gear.beforeStep(state, { equipment1: true }, 0.01).modifiers.slipstream,
  );
  assert.equal(combat.snapshot().shots.length, 0);
});
test('toughness mitigates authored hazards and weapon loss but leaves contact modifiers unchanged', () => {
  const state = { enhancements: { toughness: 3 } },
    hazard = sampleHazardSurface(100, 1);
  const reduced = mitigateHazardSurface(hazard, state);
  assert.equal(reduced.drag, hazard.drag * 0.8);
  assert.equal(reduced.thrustScale, 1 - (1 - hazard.thrustScale) * 0.8);
  const collision = { drag: 100, thrustScale: 0.2 };
  assert.equal(mitigateHazardSurface(collision, state), collision);
  const impact = racerImpact(45);
  assert.equal(mitigateHazardImpact(impact, state, { kind: 'racer' }), impact);
  assert.equal(
    mitigateHazardImpact(impact, state, { kind: 'structure' }),
    impact,
  );
  assert.equal(
    mitigateHazardImpact(impact, state, { hazard: true }).energyCost,
    impact.energyCost * 0.8,
  );
  const hit = sampleCombatDisruption(
    combatDisruption(null, 'repulsor', 0, 100, 0.2),
    0,
  );
  assert.ok(Math.abs(hit.duration - 2.4) < 1e-9);
  assert.equal(hit.speedLimit, 64);
});
test('two thruster charges recharge independently and restore the held edge and burst direction', () => {
  const state = { ...createVehicleState(), equipment: ['thrusters'] };
  const gear = createEquipmentSystem({
    motion: createMagneticRuntime({ track }),
  });
  gear.reset({ state });
  const slot = () => gear.hud(state).slots[0];
  const tick = (input, dt = 0.125) => gear.beforeStep(state, input, dt).events;
  const tap = { equipment1: true, steer: 1, equipmentSteer: -1 };
  assert.deepEqual(tick({ equipment1: true }), [], 'no drift or steering');
  assert.equal(slot().secondRemaining, 0);
  tick({});
  assert.equal(tick(tap)[0].payload.direction, 1);
  assert.equal(gear.readiness().readyMask, 1);
  assert.equal(gear.readiness().thrustersDirection, 1);
  const saved = gear.snapshot();
  const first = state.lateralSpeed;
  assert.ok(first > 0);
  gear.reset({ state });
  gear.restore(saved);
  assert.deepEqual(gear.snapshot(), saved);
  assert.deepEqual(tick(tap), [], 'holding never drains the second charge');
  tick({});
  assert.equal(tick({ equipment1: true })[0].payload.direction, -1);
  assert.equal(state.lateralSpeed, 0);
  assert.equal(slot().remaining, 7.625);
  assert.equal(slot().secondRemaining, 8);
  assert.equal(gear.readiness().readyMask, 0);
  gear.reset({ reason: 'manual-recover', state });
  assert.equal(slot().active, 0);
  assert.equal(slot().direction, 0);
  assert.deepEqual(tick(tap), []);
  tick({}, 7.5);
  assert.equal(gear.onCooldown('thrusters'), false);
  assert.equal(slot().secondRemaining, 0.375);
  tick({}, 0.375);
  assert.equal(slot().secondRemaining, 0);
  for (const invalid of [
    { secondRemaining: -1 },
    { secondRemaining: 9 },
    { remaining: 5, secondRemaining: 3 },
    { direction: 0 },
    { direction: '1' },
  ]) {
    const data = structuredClone(saved);
    Object.assign(data.slots[0], invalid);
    assert.throws(() => gear.restore(data), /Invalid equipment/);
  }
});

test('one burst moves every chassis two hull widths in 200 ms and preserves forward speed', async (t) => {
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track),
  });
  const motion = createMagneticRuntime({ track, dynamics, equipment: true });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  const gear = createEquipmentSystem({ motion });
  for (const { id } of SHIPS) {
    const state = {
      ...createVehicleState(id),
      distance: 100,
      speed: 100,
      equipment: ['thrusters'],
    };
    motion.reset({ state });
    gear.reset({ state });
    const dt = 1 / 120;
    const tap = gear.beforeStep(
      state,
      { equipment1: true, equipmentSteer: 1 },
      dt,
    );
    assert.equal(tap.events[0].payload.direction, -1);
    assert.equal(state.lateral, 0, 'no teleport');
    assert.equal(state.speed, 100);
    let early, shift;
    for (let i = 0; i < 60; i++) {
      const { modifiers } = i ? gear.beforeStep(state, {}, dt) : tap;
      motion.advance(state, { throttle: 1 }, dt, modifiers);
      if (i === 11) early = -state.lateral;
      if (i === 23) shift = -state.lateral;
    }
    t.diagnostic(
      `${id} moved ${early.toFixed(2)} m at 100 ms, ${shift.toFixed(2)} m at 200 ms, ${(-state.lateral).toFixed(2)} m at 500 ms`,
    );
    assert.ok(early > 7 && shift >= 9 && shift < 11, id);
    assert.ok(-state.lateral < 12 && -state.lateral - shift < 1.5, id);
    assert.ok(Math.abs(state.lateralSpeed) < 1.5);
    assert.equal(state.heading, 0);
  }
});

test('a full burst into either rail makes physical contact without crossing it', async (t) => {
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track),
  });
  const motion = createMagneticRuntime({ track, dynamics, equipment: true });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  const gear = createEquipmentSystem({ motion });
  const dt = 1 / 120;
  for (const { id } of SHIPS) {
    for (const side of [-1, 1]) {
      const state = {
        ...createVehicleState(id),
        distance: 100,
        speed: 150,
        lateral: side * 8,
        equipment: ['thrusters'],
      };
      motion.reset({ state });
      gear.reset({ state });
      const events = [];
      for (let i = 0; i < 36; i++) {
        const input = {
          throttle: 1,
          equipment1: i === 0,
          equipmentSteer: -side,
        };
        const { modifiers } = gear.beforeStep(state, input, dt);
        events.push(...motion.advance(state, input, dt, modifiers));
        assert.ok(Math.abs(state.lateral) < track.width / 2, id);
      }
      assert.ok(
        events.some(
          (e) => e.type === 'impact' && e.payload.source === 'rail-contact',
        ),
        id,
      );
      assert.ok(!events.some((e) => e.type === 'road-departure'), id);
    }
  }
});

test('a Jump chord or a last-tick burst at takeoff needs only one counter in either slot order', async (t) => {
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track),
  });
  const motion = createMagneticRuntime({ track, dynamics, equipment: true });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  const gear = createEquipmentSystem({ motion });
  const dt = 1 / 120;
  for (const equipment of [
    ['jump', 'thrusters'],
    ['thrusters', 'jump'],
  ]) {
    const jump = 'equipment' + (equipment.indexOf('jump') + 1);
    const burst = 'equipment' + (equipment.indexOf('thrusters') + 1);
    for (const early of [true, false]) {
      const state = {
        ...createVehicleState(),
        distance: 100,
        speed: 100,
        equipment,
      };
      motion.reset({ state });
      gear.reset({ state });
      const step = (input) => {
        const { modifiers } = gear.beforeStep(state, input, dt);
        motion.advance(state, input, dt, modifiers);
      };
      if (early) step({ [burst]: true, equipmentSteer: 1 });
      step({ [jump]: true, [burst]: !early, equipmentSteer: 1 });
      assert.ok(Math.abs(motion.readFrame().flight.velocity[0] + 44) < 1e-4);
      step({});
      step({ [burst]: true });
      assert.ok(Math.abs(motion.readFrame().flight.velocity[0]) < 1e-4);
    }
  }
});

test('Jump plus Thrusters can shift lanes, arrest drift and land through the native solver', async (t) => {
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track),
  });
  const motion = createMagneticRuntime({ track, dynamics, equipment: true });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  const state = {
    ...createVehicleState('kestrel'),
    distance: 100,
    speed: 100,
    equipment: ['jump', 'thrusters'],
  };
  const gear = createEquipmentSystem({ motion });
  motion.reset({ state });
  gear.reset({ state });
  const step = (input = {}) => {
    const dt = 1 / 120;
    const { modifiers } = gear.beforeStep(state, input, dt);
    return motion.advance(state, input, dt, modifiers);
  };
  step({ equipment1: true });
  const before = motion.readFrame().flight.velocity;
  step({ equipment2: true, equipmentSteer: -1 });
  const after = motion.readFrame().flight.velocity;
  assert.equal(after[0] - before[0], 44);
  assert.equal(after[2], before[2]);
  for (let i = 1; i < 24; i++) step();
  step({ equipment2: true });
  assert.ok(Math.abs(motion.readFrame().flight.velocity[0]) < 1e-4);
  assert.ok(gear.onCooldown('thrusters'));
  assert.equal(gear.readiness().thrustersDirection, -1);
  let result;
  for (let i = 0; i < 240 && !result; i++)
    result = step().find((event) => event.type === 'jump-transfer');
  assert.equal(result?.payload.outcome, 'landed');
  assert.ok(Math.abs(state.lateral - 8.8) < 0.1);
  assert.ok(state.distance > 200);
});

test('Jump takes off and physically lands on a baseline road with no deck colliders', async (t) => {
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track),
  });
  const motion = createMagneticRuntime({ track, dynamics, equipment: true });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  const state = { ...createVehicleState('shrike'), distance: 100, speed: 80 };
  motion.reset({ state });
  motion.advance(state, { throttle: 1 }, 1 / 120);
  const from = state.distance;
  assert.ok(motion.jump(state));
  let airborne = false;
  for (let i = 0; i < 420; i++) {
    motion.advance(state, { throttle: 1 }, 1 / 120);
    airborne ||= motion.pose(1).grounded === false;
    if (airborne && motion.pose(1).grounded) break;
  }
  assert.ok(airborne);
  assert.equal(motion.pose(1).grounded, true);
  assert.ok(
    state.distance > from + 40,
    'landing advances on the receiving road instead of recovery teleport',
  );
  assert.ok(state.speed > 40, 'landing preserves forward momentum');
});

test('equipping no ability preserves the original magnetic ground handling', async (t) => {
  const results = [];
  for (const equipment of [false, true]) {
    const dynamics = await createRapierWorld({
      collisionWorld: withMagneticBoundaries(track),
    });
    const motion = createMagneticRuntime({ track, dynamics, equipment });
    t.after(() => {
      motion.dispose();
      dynamics.dispose();
    });
    const state = { ...createVehicleState('shrike'), distance: 100 };
    motion.reset({ state });
    for (let i = 0; i < 240; i++)
      motion.advance(
        state,
        { throttle: 1, boost: i > 100, steer: i > 120 ? 0.2 : 0 },
        1 / 120,
      );
    results.push(state);
  }
  assert.deepEqual(results[1], results[0]);
});

test('four equipment inputs trigger independently and replay preserves cooldown edges', () => {
  let jumps = 0,
    shots = 0;
  const state = {
    ...createVehicleState(),
    equipment: ['jump', 'injector', 'deflector', 'lance'],
    energy: 0,
  };
  const system = createEquipmentSystem({
    motion: { jump: () => ++jumps },
    combat: { fireLance: () => ++shots },
  });
  system.reset({ state });
  for (let i = 1; i <= 4; i++)
    system.beforeStep(state, { [`equipment${i}`]: true }, 0.01);
  assert.equal(jumps, 1);
  assert.equal(shots, 1);
  assert.equal(state.energy, 45);
  assert.equal(system.snapshot().slots.length, 4);
  assert.ok(system.snapshot().slots.every((slot) => slot.remaining > 0));
  const saved = system.snapshot();
  system.restore(saved);
  assert.deepEqual(system.snapshot(), saved);
  system.beforeStep(state, { equipment4: true }, 0.01);
  assert.equal(shots, 1);
  assert.ok(system.absorbHit());
  assert.equal(system.absorbHit(), false);
  const old = {
    ...saved,
    slots: saved.slots.slice(0, 2),
    held: [false, false],
  };
  system.restore(old);
  assert.deepEqual(system.snapshot().held, [false, false, false, false]);
});
