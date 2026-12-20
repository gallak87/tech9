import test from 'node:test';
import assert from 'node:assert/strict';
import { createCindercoilTrack } from '../src/levels/cindercoil/track/model.js';
import * as T from 'three';
import { createFlightModel } from '../src/physics/flight.js';
import {
  CINDERCOIL_FLIGHT_RULES,
  createCindercoilRuntime,
} from '../src/levels/cindercoil/runtime.js';
import { createVehicleState, stepVehicle } from '../src/physics/index.js';
import { getRacerControl } from '../src/race/ai-driver.js';
import { createRace } from '../src/race/index.js';
import {
  compatibleRuntime,
  runtimeIdentity,
} from '../src/core/session-runtime.js';
import createCindercoilLevel from '../src/levels/cindercoil/index.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';
import { withMagneticBoundaries } from '../src/physics/magnetic-boundaries.js';
import { VEHICLE_HULL } from '../src/physics/hull.js';
import { getShip } from '../src/ships/catalog.js';

const track = createCindercoilTrack();
const idle = { throttle: 0, brake: 0, steer: 0, boost: false, airbrake: false };
const dt = 1 / 120;
const stateAt = (distance, speed = 0, time = 0, lateral = 0) => ({
  ...createVehicleState(),
  distance,
  speed,
  time,
  lateral,
});

test('lava contact presentation history restores its release tail without changing physical identity', () => {
  const zone = track.surgeZones[0];
  const state = stateAt(zone.start + 15, 0, 9, -8.5);
  const a = createCindercoilRuntime({ track });
  const b = createCindercoilRuntime({ track });
  try {
    a.reset({ state });
    for (let i = 0; i < 130; i++) a.advance(state, idle, dt);
    assert.equal(a.readFrame().contactAge, 0);
    assert.equal(a.readFrame().contactDuration, 1);
    state.distance = zone.end + 30;
    for (let i = 0; i < 60; i++) a.advance(state, idle, dt);
    assert.ok(Math.abs(a.readFrame().contactAge - 0.5) < 1e-9);
    assert.equal(a.readFrame().contactDuration, 0);
    const saved = structuredClone(a.snapshot());
    const copy = structuredClone(state);
    b.restore(saved);
    for (let i = 0; i < 600; i++) {
      assert.deepEqual(a.advance(state, idle, dt), b.advance(copy, idle, dt));
    }
    assert.deepEqual(a.snapshot(), b.snapshot());
    assert.equal(a.readFrame().contactAge, 5);
    const paused = structuredClone(a.snapshot());
    a.advance(state, idle, 0);
    assert.deepEqual(a.snapshot(), paused);
    const legacy = structuredClone(saved);
    delete legacy.contactAge;
    delete legacy.contactDuration;
    b.restore(legacy);
    assert.equal(b.readFrame().contactAge, 5);
    assert.equal(b.readFrame().contactDuration, 0);
    assert.equal(a.version, 4);
    assert.ok(a.rulesId.startsWith('cindercoil-drawdown-v3:'));
    assert.deepEqual(runtimeIdentity(a), runtimeIdentity(b));
    for (const contactAge of [-1, 6, null, NaN])
      assert.throws(() => b.restore({ ...saved, contactAge }), /snapshot/);
    for (const contactDuration of [-1, 2, null, Infinity])
      assert.throws(() => b.restore({ ...saved, contactDuration }), /snapshot/);
    a.reset({ state });
    assert.equal(a.readFrame().contactAge, 5);
    assert.equal(a.readFrame().contactDuration, 0);
  } finally {
    a.dispose();
    b.dispose();
  }
});
function cross(speed, time) {
  const runtime = createCindercoilRuntime({ track });
  const state = stateAt(track.jumps[0].takeoff - 0.01, speed, time);
  runtime.reset({ state, seed: 77 });
  const race = createRace(track, { rulesId: runtime.rulesId });
  race.placeScenario(state.distance);
  race.valid = true;
  const events = [];
  for (let tick = 0; tick < 1400; tick++) {
    const previous = state.distance;
    const next = runtime.advance(state, idle, dt);
    events.push(...next);
    race.step(previous, state.distance, dt, next);
    if (events.some((event) => event.type === 'jump-transfer')) break;
  }
  runtime.dispose();
  return {
    state,
    race,
    events,
    transfer: events.find((event) => event.type === 'jump-transfer'),
  };
}

test('clean and erupting vent flights land with real world motion and one ordered checkpoint', () => {
  for (const time of [0, 3, 7]) {
    for (const speed of [110, 140, 159, 168, 226.5, 259.5]) {
      const result = cross(speed, time);
      assert.equal(
        result.transfer?.payload.outcome,
        'landed',
        `${time}/${speed}`,
      );
      assert.ok(result.race.valid);
      assert.equal(
        result.race.checkpoint,
        track.checkpoints.findIndex(
          (cp) => cp.distance === track.jumps[0].landingStart,
        ),
      );
    }
  }
  const calm = cross(159, 7),
    eruption = cross(159, 3);
  assert.ok(
    eruption.state.distance - calm.state.distance > 40,
    'eruption has physical consequence',
  );
});

test('Rupture gives three seconds at peak lift and leaves room to steer after boost', async (t) => {
  const level = createCindercoilLevel({});
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  const runtime = level.createRuntime({
    track,
    collisionWorld,
    dynamics,
    presentation: false,
  });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
    collisionWorld.dispose();
  });

  const jump = track.jumps[0];
  const turn = track.sections.find(({ id }) => id === 'crown').start;
  // Measure loss of support to first contact, excluding approach and settle.
  for (const [ship, speed, time, boost, lateral, expected] of [
    ['bastion', 159, 7, false, 0, 2.5],
    ['bastion', 159, 3, false, 0, 3],
    ['bastion', 226.5, 7, true, 0, 2.23],
    ['bastion', 226.5, 3, true, 0, 2.58],
    ['bastion', 110, 7, false, 14, 2.52],
    ['bastion', 200, 3, true, 0, 3],
    ['needle', 259.5, 3, true, -14, 2.25],
  ]) {
    const label = `${ship} at ${speed} m/s, t=${time}`;
    dynamics.reset();
    const state = {
      ...createVehicleState(ship),
      distance: jump.takeoff - 0.01,
      speed,
      time,
      lateral,
    };
    runtime.reset({ state });
    let launch, landing;
    for (let tick = 0; tick < 400 && !landing; tick++) {
      const events = runtime.advance(
        state,
        { ...idle, throttle: 1, boost },
        dt,
      );
      for (const { type, payload } of events) {
        assert.ok(type !== 'jump-miss' && type !== 'impact', label);
        if (type === 'jump-launch') launch = tick;
        if (type === 'jump-transfer') {
          assert.equal(payload.outcome, 'landed', label);
          landing = tick;
        }
      }
    }
    const seconds = (landing - launch) * dt;
    assert.ok(
      Math.abs(seconds - expected) < 0.05,
      `${label} flew ${seconds} s`,
    );
    assert.ok(state.distance >= jump.landingStart + 10, label);
    assert.ok(state.distance < turn - 75, label);
  }
});

test('a short vent approach still recovers with time cost and correct order', () => {
  for (const [speed, time, reason] of [[45, 7, 'short']]) {
    const result = cross(speed, time);
    assert.equal(result.transfer?.payload.outcome, 'recovered');
    assert.equal(
      result.events.find((event) => event.type === 'jump-miss')?.payload.reason,
      reason,
    );
    assert.equal(result.state.distance, track.jumps[0].recovery);
    assert.ok(result.state.time - time >= 1.5);
    assert.ok(result.race.valid);
  }
});

test('faster vent approaches can land beyond the authored apron', () => {
  for (const [speed, time] of [
    [355, 7],
    [300, 3],
  ]) {
    const result = cross(speed, time);
    assert.equal(result.transfer?.payload.outcome, 'landed');
    assert.ok(result.state.distance > track.jumps[0].landingEnd);
    assert.ok(result.race.valid);
    assert.ok(!result.events.some(({ type }) => type === 'jump-miss'));
  }
});

test('undeclared road preserves baseline handling and stationary slope hold', () => {
  for (const name of ['staging', 'bank-rest', 'slope-rest']) {
    const a = { ...createVehicleState(), ...track.scenarios[name] },
      b = { ...a };
    const runtime = createCindercoilRuntime({ track });
    for (let tick = 0; tick < 120; tick++) {
      runtime.advance(a, idle, dt);
      stepVehicle(b, idle, track, dt);
    }
    assert.deepEqual(a, b);
    assert.equal(a.speed, 0);
    runtime.dispose();
  }
});

test('declared lava contact reduces speed and reserve; protected line and settings preserve rules', () => {
  const zone = track.surgeZones[0];
  const states = [];
  for (const side of [-1, 1]) {
    const state = stateAt(zone.start + 12, 45, 9, side * zone.side * 8.5);
    const runtime = createCindercoilRuntime({ track });
    const events = [];
    for (let tick = 0; tick < 30; tick++)
      events.push(...runtime.advance(state, idle, dt));
    states.push({ state, snapshot: runtime.snapshot(), events });
    runtime.dispose();
  }
  assert.equal(states[0].snapshot.contactSeconds, 0);
  assert.ok(states[1].snapshot.contactSeconds > 0.2);
  assert.ok(states[0].state.speed - states[1].state.speed > 4);
  assert.ok(states[1].state.energy < states[0].state.energy);
  assert.equal(
    states[1].events.filter((e) => e.type === 'lava-contact').length,
    1,
  );
  const hi = createCindercoilRuntime({ track, settings: { quality: 'high' } });
  const low = createCindercoilRuntime({
    track,
    settings: { quality: 'low', reducedMotion: true },
  });
  assert.deepEqual(runtimeIdentity(hi), runtimeIdentity(low));
  assert.equal(
    compatibleRuntime(hi, { ...runtimeIdentity(low), rulesId: 'stale' }),
    false,
  );
  hi.dispose();
  low.dispose();
});

test('midflight snapshot restores exact continuation and reset/dispose clears owned state', () => {
  const a = createCindercoilRuntime({ track }),
    b = createCindercoilRuntime({ track });
  const stateA = stateAt(track.jumps[0].takeoff - 0.01, 102, 3);
  for (let tick = 0; tick < 70; tick++) a.advance(stateA, idle, dt);
  assert.equal(a.snapshot().flight.mode, 'flight');
  assert.ok(
    a.pose(1).position.distanceTo(track.sample(stateA.distance).position) > 30,
  );
  const stateB = { ...stateA };
  b.restore(JSON.parse(JSON.stringify(a.snapshot())));
  for (let tick = 0; tick < 350; tick++)
    assert.deepEqual(a.advance(stateA, idle, dt), b.advance(stateB, idle, dt));
  assert.deepEqual(stateA, stateB);
  assert.deepEqual(a.snapshot(), b.snapshot());
  a.reset({ state: stateA, seed: 77 });
  assert.equal(a.pose(1), null);
  assert.equal(a.snapshot().contactSeconds, 0);
  assert.equal(a.snapshot().flight.mode, 'magnetic');
  a.dispose();
  a.dispose();
  b.dispose();
  const retained = { ...stateA };
  assert.deepEqual(a.advance(stateA, idle, dt), []);
  assert.deepEqual(stateA, retained);
});

test('ordered numerical lap traverses every district, full coil and vent without rail contact', () => {
  const state = createVehicleState();
  const runtime = createCindercoilRuntime({ track });
  const race = createRace(track, { rulesId: runtime.rulesId });
  let impacts = 0;
  let landed = 0;
  for (let tick = 0; tick < 120 * 100 && race.lastLap === null; tick++) {
    const frame = track.sample(state.distance);
    const targetHeading = (frame.curvature * state.speed * 0.75) / 7.2;
    const steer = Math.max(
      -1,
      Math.min(
        1,
        (-frame.curvature * state.speed) / 1.5 +
          (state.heading - targetHeading) * 1.7 +
          state.lateral * 0.012 +
          state.lateralSpeed * 0.007,
      ),
    );
    const jump = track.jumps[0];
    const targetSpeed =
      state.distance > jump.takeoff - 220 && state.distance < jump.recovery
        ? 159
        : 124;
    const previous = state.distance;
    const events = runtime.advance(
      state,
      {
        throttle: state.speed < targetSpeed ? 1 : 0,
        brake: state.speed > targetSpeed + 3 ? 0.25 : 0,
        steer,
        boost: false,
        airbrake: false,
      },
      dt,
    );
    race.step(previous, state.distance, dt, events);
    impacts += events.filter((event) => event.type === 'impact').length;
    landed += events.filter(
      (event) =>
        event.type === 'jump-transfer' && event.payload.outcome === 'landed',
    ).length;
  }
  assert.ok(
    race.lastLap > 40 && race.lastLap < 100,
    'ordered lap completes in bounded simulation time',
  );
  assert.equal(race.valid, true);
  assert.equal(impacts, 0);
  assert.equal(landed, 1);
  runtime.dispose();
});

test('outboard receiving barriers catch supported top and side hits without extending the deck', () => {
  const model = createFlightModel(CINDERCOIL_FLIGHT_RULES);
  const jump = track.jumps[0];
  const poseAt = (frame, x, y) => ({
    position: frame.position
      .clone()
      .addScaledVector(frame.right, x)
      .addScaledVector(frame.up, y),
    quaternion: frame.quaternion.clone(),
  });
  for (const offset of [40, 42, 44, 100, 200])
    for (const side of [-1, 1]) {
      const frame = track.sample(jump.landingStart + offset);
      const top = model.sweptRail(
        track,
        jump,
        poseAt(frame, side * 25.3, 6),
        poseAt(frame, side * 25.3, 1),
      );
      assert.ok(top, `top ${offset}/${side}`);
      assert.ok(
        Math.abs(
          top.position.clone().sub(frame.position).dot(frame.up) - 4.08,
        ) < 0.005,
      );
      assert.ok(
        model.sweptRail(
          track,
          jump,
          poseAt(frame, side * 22, 2.8),
          poseAt(frame, side * 26, 2.8),
        ),
      );
      assert.equal(
        model.sweptLanding(
          track,
          jump,
          poseAt(frame, side * 25.3, 12),
          poseAt(frame, side * 25.3, -12),
          frame.up.clone().multiplyScalar(-100),
        ),
        null,
      );
      for (const [x, fromY, toY] of [
        [25.31, 6, 1],
        [22, -2, 2],
        [22, 20, 18],
      ])
        assert.equal(
          model.sweptRail(
            track,
            jump,
            poseAt(frame, side * x, fromY),
            poseAt(frame, side * x, toY),
          ),
          null,
        );
      const wrong = frame.quaternion
        .clone()
        .multiply(
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI),
        );
      const before = poseAt(frame, side * 25.3, 6),
        after = poseAt(frame, side * 25.3, 1);
      before.quaternion = wrong;
      after.quaternion = wrong;
      assert.equal(model.sweptRail(track, jump, before, after), null);
    }
});

test('imperfect vent approaches reuse one inward edge bounce and land with ordered checkpoint credit', () => {
  for (const side of ['left', 'right'])
    for (const coarse of [1 / 120, 1 / 30]) {
      const runtime = createCindercoilRuntime({ track });
      const state = {
        ...createVehicleState(),
        ...runtime.scenarios[`vent-edge-${side}`].state,
      };
      const race = createRace(track, { rulesId: runtime.rulesId });
      race.placeScenario(state.distance);
      race.valid = true;
      const events = [];
      let replay;
      for (let i = 0; i < 1200; i++) {
        const previous = state.distance;
        const next = runtime.advance(state, idle, coarse);
        events.push(...next);
        race.step(previous, state.distance, coarse, next);
        if (!replay && next.some((e) => e.type === 'impact'))
          replay = {
            state: { ...state },
            snapshot: JSON.parse(JSON.stringify(runtime.snapshot())),
          };
        if (next.some((e) => e.type === 'jump-transfer')) break;
      }
      const impacts = events.filter((e) => e.type === 'impact');
      assert.equal(impacts.length, 1);
      assert.equal(impacts[0].payload.source, 'cindercoil-volcanic-edge-catch');
      assert.equal(impacts[0].payload.speedRetention, 0.95);
      assert.equal(impacts[0].payload.energyCost, 2);
      assert.equal(
        events.find((e) => e.type === 'jump-transfer').payload.outcome,
        'landed',
      );
      assert.equal(
        race.checkpoint,
        track.checkpoints.findIndex(
          (cp) => cp.distance === track.jumps[0].landingStart,
        ),
      );
      assert.equal(race.valid, true);
      assert.ok(Math.abs(state.lateral) < 21);
      const copy = createCindercoilRuntime({ track });
      copy.restore(replay.snapshot);
      const replayState = replay.state;
      // On the wide shelf contact and touchdown can occur on the same tick.
      const continuation = [];
      for (let i = 0; i < 1200 && replayState.time < state.time; i++) {
        const next = copy.advance(replayState, idle, coarse);
        continuation.push(...next);
        if (next.some((e) => e.type === 'jump-transfer')) break;
      }
      for (let i = 0; i < 12; i++) {
        const expected = runtime.advance(state, idle, coarse);
        const restored = copy.advance(replayState, idle, coarse);
        assert.deepEqual(restored, expected);
        continuation.push(...restored);
      }
      assert.deepEqual(replayState, state);
      assert.equal(continuation.filter((e) => e.type === 'impact').length, 0);
      runtime.dispose();
      copy.dispose();
    }
});

test('a stock Bastion can collect each Cindercoil shield and weapon in one pass', async (t) => {
  const level = createCindercoilLevel({});
  const track = level.createTrack();
  const devices = level.racing.createDevices(track);
  const gates = devices.filter(({ type }) => type !== 'vector');
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const runtime = createDeviceRuntime({
    track,
    devices,
    motion: createCindercoilRuntime({
      track,
      collisionWorld,
      dynamics,
      presentation: false,
    }),
  });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
    collisionWorld.dispose();
  });

  const { cruiseSpeed, boostSpeed, turn } = getShip('bastion').handling;
  assert.equal(gates.length, 10);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i];
    const weapon = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.notEqual(weapon.type, 'aegis');
    assert.equal(weapon.distance - shield.distance, 120);
    assert.equal(weapon.lateral, -shield.lateral);
    for (const gate of [shield, weapon])
      assert.ok(
        Math.abs(gate.lateral) > gate.width / 2 + VEHICLE_HULL.halfWidth,
        `${gate.id} leaves the centre clear`,
      );

    for (const [speed, boost] of [
      [cruiseSpeed * track.pace.cruiseScale, false],
      [boostSpeed * track.pace.boostScale, true],
    ]) {
      // Enter the arch already aiming across, then steer with the bend.
      const state = {
        ...createVehicleState('bastion'),
        distance: shield.distance - 4,
        lateral: shield.lateral,
        heading: 0.19 * Math.sign(weapon.lateral),
        speed,
      };
      runtime.reset({ state });
      const collected = [];
      const end = weapon.distance + weapon.length / 2;
      for (let tick = 0; tick < 120 && state.distance < end; tick++) {
        const lane = track.sampleSurface(state.distance, state.lateral);
        const steer = (-lane.curvature * state.speed) / (1.5 * turn);
        runtime.beginAdvance(state, { throttle: 1, boost, steer }, 1 / 120);
        dynamics.step(1 / 120);
        for (const event of runtime.finishAdvance(state)) {
          assert.notEqual(event.type, 'impact', weapon.id);
          if (event.type === 'pickup-activate')
            collected.push(event.payload.deviceId);
        }
      }
      assert.deepEqual(
        collected,
        [shield.id, weapon.id],
        `${weapon.id} at ${speed} m/s`,
      );
      assert.equal(state.resetCount, 0);
    }
  }
});

test('Bastion can beat the first warning and move high even on a slow mid-surge approach', (t) => {
  const runtime = createCindercoilRuntime({ track });
  t.after(() => runtime.dispose());
  for (const zone of track.surgeZones.filter((z) => z.kind !== 'spill')) {
    for (const [cue, takeInside, expectContact] of [
      ['first', true, false],
      ['second', true, true],
      ['second', false, false],
      ['active', false, false],
    ]) {
      const label = `${zone.id}-${cue}`;
      const state = {
        ...createVehicleState('bastion'),
        ...runtime.scenarios[label].state,
      };
      runtime.reset({ state });
      for (let tick = 0; tick < 600 && state.distance < zone.end; tick++) {
        // Follow only the chosen lane. No forecast assistance or boost.
        const { steer } = getRacerControl(state, track, {
          difficulty: 'hard',
          lane: zone.side * (takeInside ? 11 : -11),
        });
        const events = runtime.advance(
          state,
          { ...idle, throttle: 1, steer },
          dt,
        );
        assert.ok(!events.some((e) => e.type === 'impact'), label);
      }
      assert.ok(state.distance >= zone.end, label);
      assert.equal(
        runtime.readFrame().contactSeconds > 0,
        expectContact,
        label,
      );
    }
  }
});
