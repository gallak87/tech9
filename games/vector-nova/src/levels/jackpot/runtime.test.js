import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVehicleState,
  getVehiclePace,
  stepVehicle,
} from '../../physics/index.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { getShip } from '../../ships/catalog.js';
import { createJackpotTrack } from './track/model.js';
import { createJackpotCollisionWorld } from './collision.js';
import { createJackpotRuntime } from './runtime.js';
import { createDevices } from './devices.js';

const track = createJackpotTrack();
const dt = 1 / 120;
const drive = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};
const hits = (events) => events.filter((e) => e.type === 'jackpot-bumper');

test('Jackpot pace drives past both unscaled Kestrel limits on the grid straight', (t) => {
  const runtime = createJackpotRuntime({ track });
  t.after(() => runtime.dispose());
  const base = getShip('kestrel').handling;
  const pace = getVehiclePace('kestrel', track.pace);
  assert.equal(pace.cruiseSpeed, base.cruiseSpeed * 1.6);
  assert.equal(pace.boostSpeed, base.boostSpeed * 1.65);
  for (const boost of [false, true]) {
    const speed = boost ? base.boostSpeed : base.cruiseSpeed;
    const state = { ...createVehicleState('kestrel'), speed };
    runtime.reset({ state });
    for (let i = 0; i < 30; i++)
      runtime.advance(state, { ...drive, boost }, dt);
    assert.ok(state.speed > speed + 4);
  }
});

function approach(drum) {
  return {
    ...createVehicleState(),
    distance: drum.distance - 1,
    lateral: drum.side * 15.8,
    speed: 105,
    energy: 47,
  };
}

test('a bumper adds reserve and carries the ship forward and inward on both sides', (t) => {
  const runtime = createJackpotRuntime({ track });
  t.after(() => runtime.dispose());
  for (const side of [-1, 1]) {
    const drum = track.bumpers.find((b) => b.side === side);
    const state = approach(drum);
    if (side === 1) state.distance += track.length;
    const unassisted = { ...state };
    stepVehicle(unassisted, drive, track, dt, { pace: track.pace });
    runtime.reset({ state });
    const contacts = hits(runtime.advance(state, drive, dt));
    assert.deepEqual(
      contacts.map((e) => e.payload),
      [
        {
          id: drum.id,
          distance: state.distance,
          time: state.time,
          side,
          suit: drum.suit,
        },
      ],
    );
    assert.equal(state.distance, unassisted.distance);
    assert.equal(state.lateral, unassisted.lateral);
    assert.ok(state.speed > unassisted.speed + 23);
    assert.ok(-side * state.lateralSpeed > 36);
    assert.equal(state.energy, unassisted.energy + 12);
  }
  for (const placement of [{ speed: 0 }, { lateral: 0 }]) {
    const state = { ...approach(track.bumpers[0]), ...placement };
    runtime.reset({ state });
    assert.equal(hits(runtime.advance(state, drive, dt)).length, 0);
  }
});

test('replay preserves the drum latch and the separate quarter-second bank cooldown', (t) => {
  const runtime = createJackpotRuntime({ track });
  t.after(() => runtime.dispose());
  const [a, b] = track.bumpers;
  const start = approach(a);
  runtime.reset({ state: start });
  assert.equal(hits(runtime.advance(start, drive, dt)).length, 1);
  const save = structuredClone(runtime.snapshot());
  assert.equal(save.bumper.id, a.id);
  assert.throws(() =>
    runtime.restore({ ...save, bumper: { ...save.bumper, id: 'missing' } }),
  );
  // Replay the same tick at a known relative time in each contact patch.
  function replay(drum, seconds) {
    const state = {
      ...approach(drum),
      time: save.bumper.time + seconds,
      energy: 99,
    };
    runtime.reset({ state });
    assert.equal(runtime.readFrame().bumper, null);
    runtime.restore(structuredClone(save));
    assert.deepEqual(runtime.readFrame().bumper, save.bumper);
    const events = runtime.advance(state, drive, dt);
    return { state, events, contact: runtime.readFrame().bumper };
  }
  assert.equal(hits(replay(a, 0.4).events).length, 0);
  assert.equal(hits(replay(b, 0.22).events).length, 0);
  const next = replay(b, 0.26);
  assert.equal(hits(next.events).length, 1);
  assert.equal(next.contact.id, b.id);
  assert.equal(next.state.energy, 100);
  assert.deepEqual(replay(b, 0.26), next);
  const state = approach(a);
  runtime.reset({ state });
  assert.equal(hits(runtime.advance(state, drive, dt)).length, 1);
});

function probeSolids(world) {
  const sweep = (distance, from, to) => {
    const f = track.sample(distance);
    const pose = ([x, y, z = 0]) => ({
      position: f.position
        .clone()
        .addScaledVector(f.right, x)
        .addScaledVector(f.up, y)
        .addScaledVector(f.tangent, z),
      quaternion: f.quaternion,
    });
    return world.sweepHull(pose(from), pose(to));
  };
  const roll = (track.landmarks.barrel + track.landmarks.casino) / 2;
  const inverted = sweep(roll, [0, 7], [0, -1]);
  assert.equal(inverted.shape.kind, 'deck');
  assert.ok(inverted.surfaceNormal.y < -0.97);
  for (const j of track.jumps) {
    assert.equal(
      sweep((j.takeoff + j.landingStart) / 2, [0, 9], [0, -10]),
      null,
    );
    const s = j.landingStart + 35;
    const top = sweep(s, [12, 6], [12, -2]);
    assert.equal(top.shape.kind, 'deck');
    assert.ok(top.surfaceNormal.y > 0.99);
    const underside = sweep(s, [12, -12], [12, -1]);
    assert.equal(underside.shape.kind, 'structure');
    assert.ok(underside.surfaceNormal.y < -0.99);
    const sill = sweep(j.landingStart, [0, -2, -12], [0, -2, 1]);
    assert.equal(sill.shape.id, 'sill-' + j.id);
    for (const side of [-1, 1]) {
      const edge = sweep(s, [side * 12, 1.3], [side * 24, 1.3]);
      assert.equal(edge.shape.kind, 'rail');
      assert.equal(edge.shape.roadBoundary, true);
      const trestle = sweep(
        j.landingStart,
        [side * 14.75, -16, -7],
        [side * 14.75, -16, 9],
      );
      assert.match(trestle.shape.id, /^buttress-/);
      const pylon = sweep(
        j.landingStart,
        [side * 24, 5, -8],
        [side * 24, 5, 10],
      );
      assert.match(pylon.shape.id, /^catch-/);
    }
  }
}

test('production Jackpot collision and shared Rapier driving', async (t) => {
  const collisionWorld = createJackpotCollisionWorld({ track });
  t.after(() => collisionWorld.dispose());
  await t.test(
    'open gaps, inverted road, sill, girder, parapets and pylons',
    () => probeSolids(collisionWorld),
  );
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const runtime = createJackpotRuntime({ track, collisionWorld, dynamics });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
  });
  function restart(initial) {
    const state = { ...createVehicleState(), ...initial };
    dynamics.reset();
    runtime.reset({ state, seed: 7 });
    return state;
  }

  const devices = createDevices(track);
  function transfer(
    jump,
    shipId,
    { speed, lateral = 0, boost = false, steer = 0, miss = false },
  ) {
    const state = restart({
      shipId,
      speed,
      lateral,
      distance: jump.takeoff - (miss ? 16 : 0.5),
    });
    const controls = { ...drive, boost, steer };
    const events = [];
    for (let tick = 0; tick < 1100; tick++) {
      const batch = runtime.advance(state, controls, dt);
      events.push(...batch);
      if (batch.some((e) => e.type === 'jump-transfer')) break;
    }
    const label = jump.id + ' / ' + shipId + ' / ' + lateral;
    const ofType = (type) =>
      events.filter((e) => e.type === type).map((e) => e.payload);
    assert.deepEqual(
      ofType('jump-launch').map((e) => e.id),
      [jump.id],
      label,
    );
    assert.deepEqual(
      ofType('jump-transfer').map((e) => e.outcome),
      [miss ? 'recovered' : 'landed'],
      label,
    );
    assert.equal(runtime.status().mode, 'magnetic');
    if (miss) {
      assert.deepEqual(
        ofType('jump-miss').map((e) => e.id),
        [jump.id],
        label,
      );
      assert.ok(
        ofType('impact').some((e) =>
          ['terrain', 'structure'].includes(e.contactKind),
        ),
        label,
      );
      assert.ok(Math.abs(state.distance - jump.recovery) < 0.01, label);
      return;
    }
    assert.equal(
      ofType('jump-miss').length + ofType('impact').length,
      0,
      label,
    );
    assert.ok(
      state.distance > jump.landingStart && state.distance < jump.landingEnd,
      label,
    );
    // The fastest arrivals reach the next corner in under half a second.
    // Check gentle steering on the straight, then follow the bend normally.
    const options = { lane: 0, runtime, difficulty: 'hard', devices };
    for (let tick = 0; tick < 120; tick++) {
      const input =
        state.distance > jump.landingEnd - 100
          ? getRacerControl(state, track, options)
          : { ...drive, steer: 0.015 };
      const batch = runtime.advance(state, input, dt);
      assert.ok(
        !batch.some((e) => e.type === 'impact' || e.type === 'road-departure'),
        label,
      );
      assert.equal(runtime.pose(1).grounded, true, label);
    }
  }

  for (const j of track.jumps) {
    const pace = (ship) => getVehiclePace(ship, track.pace);
    await t.test(
      j.id + ' catches base cruise, scaled cruise, boost and overspeed',
      () => {
        transfer(j, 'bastion', {
          speed: getShip('bastion').handling.cruiseSpeed,
        });
        transfer(j, 'kestrel', {
          speed: pace('kestrel').cruiseSpeed,
          lateral: -12,
        });
        transfer(j, 'shrike', {
          speed: pace('shrike').boostSpeed,
          lateral: 12,
          boost: true,
        });
        transfer(j, 'needle', {
          speed: pace('needle').boostSpeed * 1.2,
          lateral: -9,
          boost: true,
        });
      },
    );
    await t.test(
      j.id + ' recovers short and wide departures on the authored apron',
      () => {
        transfer(j, 'kestrel', { speed: 40, miss: true });
        for (const side of [-1, 1])
          transfer(j, 'kestrel', {
            speed: pace('kestrel').boostSpeed,
            lateral: side * 16,
            boost: true,
            steer: -side,
            miss: true,
          });
      },
    );
  }

  await t.test(
    'a ground pass pays out once and a powered jump bypasses the same drum',
    () => {
      const first = track.bumpers[0];
      const start = track.scenarios['bumper-hit'];
      const state = restart({ ...start, energy: 42 });
      const events = [];
      for (let i = 0; i < 65 && state.distance < first.distance + 20; i++) {
        const batch = runtime.advance(state, drive, dt);
        if (hits(batch).length) assert.ok(state.lateralSpeed > 35);
        events.push(...batch);
      }
      assert.ok(state.distance > first.distance + 15);
      assert.deepEqual(
        hits(events).map((e) => e.payload.id),
        [first.id],
      );
      assert.ok(state.energy >= 54 && state.lateral > start.lateral + 1);
      const airborne = restart(approach(first));
      assert.equal(runtime.jump(airborne), true);
      for (let i = 0; i < 4; i++) {
        assert.equal(hits(runtime.advance(airborne, drive, dt)).length, 0);
        assert.equal(runtime.status().mode, 'flight');
      }
      assert.equal(runtime.readFrame().bumper, null);
    },
  );

  await t.test(
    'a medium rival completes the full roll, both transfers and a lap unaided',
    () => {
      const state = restart({});
      const options = { lane: 0, runtime, difficulty: 'medium', devices };
      const arrivals = [];
      for (let i = 0; i < 12500 && state.distance < track.length; i++) {
        const input = getRacerControl(state, track, options);
        for (const e of runtime.advance(state, input, dt)) {
          if (e.type === 'jump-transfer')
            arrivals.push([e.payload.id, e.payload.outcome]);
          if (['jump-miss', 'road-recovery', 'impact'].includes(e.type))
            assert.fail(e.type + ' at ' + state.distance);
        }
      }
      assert.ok(state.distance >= track.length);
      assert.equal(state.resetCount, 0);
      assert.deepEqual(
        arrivals,
        track.jumps.map((j) => [j.id, 'landed']),
      );
    },
  );
});
