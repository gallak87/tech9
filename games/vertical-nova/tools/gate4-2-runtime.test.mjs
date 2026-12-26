import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { createVehicleState, stepVehicle } from '../src/physics/index.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';
import { createDevices } from '../src/levels/orbital/devices.js';
import { createLevel2Track } from '../src/levels/orbital/track/model.js';
import { createOrbitalRuntime } from '../src/levels/orbital/runtime.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import {
  AEGIS_DURATION,
  VECTOR_PROPULSION,
} from '../src/pickups/simulation.js';
import {
  advanceSession,
  createMagneticRuntime,
  compatibleRuntime,
  runtimeIdentity,
} from '../src/core/session-runtime.js';
import { createRace } from '../src/race/index.js';

const track = {
  id: 'flat-device-test',
  length: 5000,
  width: 28,
  sample: (distance) => ({
    curvature: 0,
    bank: 0,
    position: new Vector3(0, 0, distance),
    tangent: new Vector3(0, 0, 1),
    right: new Vector3(1, 0, 0),
    up: new Vector3(0, 1, 0),
    quaternion: new Quaternion(),
  }),
};
const dt = 1 / 120;
const launchStrip = {
  id: 'launch',
  type: 'vector',
  distance: 70,
  lateral: 0,
  width: 14,
  length: 54,
};
function session(distance = 30, lateral = 0, devices = [launchStrip]) {
  const state = {
    ...createVehicleState(),
    distance,
    lateral,
    speed: 100,
    energy: 60,
  };
  const runtime = createDeviceRuntime({ track, devices });
  runtime.reset({ reason: 'scenario', state });
  const race = createRace(track, { rulesId: runtime.rulesId });
  const events = [];
  return {
    state,
    runtime,
    race,
    events,
    emit: (event) => events.push(event),
    dt,
  };
}
function tick(run, input) {
  advanceSession({ ...run, input });
}

test('strip entry catapults at the leading hull edge, spends no reserve and stops modifying physics on exit', () => {
  const run = session(35);
  const baseline = { ...run.state };
  let entry = null;
  for (let index = 0; index < 20 && !entry; index++) {
    stepVehicle(baseline, { throttle: 1 }, track, dt);
    tick(run, { throttle: 1 });
    entry = run.events.find((event) => event.type === 'pickup-activate');
  }
  assert.equal(entry.payload.kind, 'vector');
  assert.equal(entry.payload.speedGain, 65);
  assert.ok(
    run.state.distance < 43,
    'front hull contact precedes the visible leading edge at 43 m',
  );
  assert.ok(
    run.state.speed > baseline.speed + 64.9,
    'entry gain appears immediately on the contact tick',
  );
  assert.equal(run.state.energy, baseline.energy);
  for (
    let index = 0;
    index < 100 && run.runtime.snapshot().vectorActive;
    index++
  )
    tick(run, { throttle: 1 });
  assert.equal(run.runtime.snapshot().vectorActive, false);
  assert.ok(run.events.some((event) => event.type === 'pickup-exit'));
  assert.ok(
    run.state.speed * 3.6 >= 599,
    'a full strip reaches approximately 600 km/h',
  );
  const ordinary = { ...run.state };
  for (let index = 0; index < 10; index++) {
    stepVehicle(ordinary, { throttle: 1 }, track, dt);
    tick(run, { throttle: 1 });
  }
  assert.deepEqual(
    run.state,
    ordinary,
    'exit retains actual speed with exactly baseline forces afterward',
  );
});

test('Vector thrust restarts a stopped ship without throttle', async (t) => {
  const dynamics = await createRapierWorld();
  const motion = createMagneticRuntime({ track, dynamics });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  const state = { ...createVehicleState(), distance: 70, speed: 0 };
  motion.reset({ state });
  motion.advance(state, {}, dt, { propulsion: VECTOR_PROPULSION });
  assert.ok(state.speed > 10);
});

test('Vector keeps accelerating after a rival knocks the ship backward on the strip', async (t) => {
  const dynamics = await createRapierWorld();
  const player = createDeviceRuntime({
    track,
    devices: [launchStrip],
    motion: createMagneticRuntime({ track, dynamics }),
  });
  const rival = createMagneticRuntime({ track, dynamics });
  t.after(() => {
    player.dispose();
    rival.dispose();
    dynamics.dispose();
  });
  const state = { ...createVehicleState(), distance: 38, speed: 100 };
  const other = { ...createVehicleState(), distance: 66, speed: -140 };
  player.reset({ state });
  rival.reset({ state: other });
  const events = [];
  let knockedBack = false;
  for (let i = 0; i < 28; i++) {
    player.beginAdvance(state, { throttle: 1 }, dt);
    rival.beginAdvance(other, {}, dt);
    dynamics.step(dt);
    events.push(...player.finishAdvance(state));
    rival.finishAdvance(other);
    if (state.speed < 0) knockedBack = true;
  }
  assert.ok(events.some((e) => e.payload.source === 'racer-contact'));
  assert.ok(knockedBack);
  assert.deepEqual(
    events.map((e) => e.type).filter((type) => type.startsWith('pickup-')),
    ['pickup-activate'],
  );
  assert.ok(state.speed > 100, 'the strip accelerates the ship again');
});

test('full strip traversal reaches 600 km/h on every chassis; leaving early retains only earned speed', () => {
  for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
    const full = session(30),
      clipped = session(30);
    full.state.shipId = clipped.state.shipId = shipId;
    full.state.speed = clipped.state.speed = 30;
    while (!clipped.runtime.snapshot().vectorActive)
      tick(clipped, { throttle: 1 });
    clipped.state.lateral = 12;
    tick(clipped, { throttle: 1 });
    assert.equal(clipped.runtime.snapshot().vectorActive, false);
    for (
      let tickIndex = 0;
      tickIndex < 180 &&
      !full.events.some((event) => event.type === 'pickup-exit');
      tickIndex++
    )
      tick(full, { throttle: 1 });
    assert.ok(full.events.some((event) => event.type === 'pickup-exit'));
    assert.ok(
      full.state.speed * 3.6 >= 599,
      `${shipId} must reach 600 km/h on a full pass`,
    );
    assert.ok(
      clipped.state.speed < full.state.speed - 40,
      'a brief contact cannot earn the full strip speed',
    );
  }
});

test('actual feature live/replay uses one core advance and preserves all state and event order', () => {
  const live = session();
  const initial = {
    vehicle: structuredClone(live.state),
    runtime: live.runtime.snapshot(),
  };
  const inputs = Array.from({ length: 220 }, (_, i) => ({
    throttle: 1,
    boost: i > 60 && i < 90,
    brake: i > 160 ? 1 : 0,
  }));
  for (const input of inputs) tick(live, input);
  const replay = session();
  Object.assign(replay.state, initial.vehicle);
  replay.runtime.restore(JSON.parse(JSON.stringify(initial.runtime)));
  for (const input of inputs) tick(replay, input);
  assert.deepEqual(replay.state, live.state);
  assert.deepEqual(replay.runtime.snapshot(), live.runtime.snapshot());
  assert.deepEqual(replay.events, live.events);
  assert.equal(replay.race.elapsed, live.race.elapsed);
  assert.ok(live.events.some((event) => event.type === 'pickup-activate'));
  assert.ok(
    !compatibleRuntime(
      createMagneticRuntime({ track }),
      runtimeIdentity(live.runtime),
    ),
  );
});

test('drive-over shield protects one real impact and a follow-up collision loses reserve', () => {
  const run = session(340, 3, [
    {
      id: 'shield',
      type: 'aegis',
      distance: 360,
      lateral: 3,
      width: 8,
      length: 8,
    },
  ]);
  for (let i = 0; i < 26; i++) tick(run, { throttle: 1 });
  assert.ok(run.runtime.snapshot().aegisRemaining > 5);
  for (let i = 0; i < 220; i++) tick(run, { throttle: 1, steer: -1 });
  const hits = run.events.filter((event) => event.type === 'impact');
  assert.ok(hits.length >= 2);
  assert.equal(hits[0].payload.shielded, true);
  assert.equal(hits[1].payload.shielded, undefined);
  assert.equal(
    run.events.filter((event) => event.type === 'shield-hit').length,
    1,
  );
  assert.equal(run.runtime.snapshot().aegisRemaining, 0);
  assert.ok(run.state.energy < 60);
});

test('successive Aegis gates refresh through real physics ticks and replay from before the second gate', (t) => {
  const state = { ...createVehicleState(), distance: 60, speed: 100 };
  const runtime = createDeviceRuntime({
    track,
    devices: [70, 90].map((distance, index) => ({
      id: `shield-${index}`,
      type: 'aegis',
      distance,
      lateral: 0,
      width: 8,
      length: 8,
    })),
  });
  t.after(() => runtime.dispose());
  runtime.reset({ state });
  while (state.distance < 80) runtime.advance(state, {}, dt);
  assert.ok(runtime.snapshot().aegisRemaining < AEGIS_DURATION);
  const saved = { state: structuredClone(state), runtime: runtime.snapshot() };
  const collectSecond = () => {
    const events = [];
    for (let tick = 0; tick < 120 && state.distance < 91; tick++)
      events.push(...runtime.advance(state, {}, dt));
    assert.equal(runtime.snapshot().aegisDevice, 'shield-1');
    assert.ok(runtime.snapshot().aegisRemaining > AEGIS_DURATION - 0.05);
    assert.deepEqual(
      events
        .filter(({ type }) => type === 'pickup-activate')
        .map(({ payload }) => payload.deviceId),
      ['shield-1'],
    );
    assert.equal(
      events.some(({ type }) => type === 'pickup-unavailable'),
      false,
    );
    return {
      state: structuredClone(state),
      runtime: runtime.snapshot(),
      events,
    };
  };
  const expected = collectSecond();
  Object.assign(state, saved.state);
  runtime.restore(JSON.parse(JSON.stringify(saved.runtime)));
  assert.deepEqual(collectSecond(), expected);
});

test('a second overlapping Vector strip grants its capped entry impulse through the runtime', (t) => {
  const state = { ...createVehicleState(), distance: 43, speed: 10 };
  const runtime = createDeviceRuntime({
    track,
    devices: [50, 54].map((distance, index) => ({
      id: `strip-${index}`,
      type: 'vector',
      distance,
      lateral: 0,
      width: 8,
      length: 4,
    })),
  });
  t.after(() => runtime.dispose());
  runtime.reset({ state });
  const collected = [];
  for (let tick = 0; tick < 120 && collected.length < 2; tick++) {
    const speed = state.speed;
    const events = runtime.advance(state, {}, dt);
    for (const event of events.filter(
      ({ type }) => type === 'pickup-activate',
    )) {
      collected.push(event.payload.deviceId);
      assert.ok(
        state.speed >= Math.min(speed + 60, VECTOR_PROPULSION.cruiseSpeed),
      );
      assert.ok(state.speed <= VECTOR_PROPULSION.cruiseSpeed);
    }
  }
  assert.deepEqual(collected, ['strip-0', 'strip-1']);
  assert.equal(runtime.snapshot().vectorDevice, 'strip-1');
  assert.equal(runtime.snapshot().vectorActive, true);
});

test('shared pickup rules participate in custom and default runtime replay identities', (t) => {
  const defaultRuntime = createDeviceRuntime({ track, devices: [] });
  const orbital = createLevel2Track();
  const customRuntime = createDeviceRuntime({
    track: orbital,
    devices: createDevices(orbital),
    motion: createOrbitalRuntime({ track: orbital }),
  });
  t.after(() => {
    defaultRuntime.dispose();
    customRuntime.dispose();
  });
  for (const runtime of [defaultRuntime, customRuntime]) {
    const identity = runtimeIdentity(runtime);
    assert.match(identity.rulesId, /:pickups-v4/);
    assert.equal(
      compatibleRuntime(runtime, {
        ...identity,
        rulesId: identity.rulesId.replace(':pickups-v4', ':pickups-v3'),
      }),
      false,
    );
  }
});

test('pause and presentation updates do not advance deterministic effect time', () => {
  const run = session();
  for (let i = 0; i < 40; i++) tick(run, { throttle: 1 });
  const before = run.runtime.snapshot();
  assert.ok(before.vectorActive);
  for (let i = 0; i < 60; i++)
    run.runtime.update({
      state: run.state,
      mode: 'paused',
      dt: 0,
      time: run.state.time,
    });
  assert.deepEqual(run.runtime.snapshot(), before);
  assert.deepEqual(run.runtime.advance(run.state, {}, 0), []);
  assert.deepEqual(run.runtime.snapshot(), before);
});

test('manual recovery clears effects without rearming; fresh lap deliberately rearms', () => {
  const run = session();
  for (let i = 0; i < 40; i++) tick(run, { throttle: 1 });
  run.state.distance = 30;
  run.runtime.reset({ reason: 'manual-recover', state: run.state });
  assert.equal(run.runtime.snapshot().vectorActive, false);
  assert.equal(run.runtime.snapshot().used[launchStrip.id], 0);
  run.events.length = 0;
  for (let i = 0; i < 40; i++) tick(run, { throttle: 1 });
  assert.ok(!run.events.some((event) => event.type === 'pickup-activate'));
  run.state.distance = 30;
  run.runtime.reset({ reason: 'fresh-lap', state: run.state });
  for (let i = 0; i < 40; i++) tick(run, { throttle: 1 });
  assert.ok(run.events.some((event) => event.type === 'pickup-activate'));
});

test('feature records are tagged and never share baseline best/history storage', () => {
  const feature = session();
  const baseline = createRace(track, {
    rulesId: createMagneticRuntime({ track }).rulesId,
  });
  for (let distance = 0; distance < 5000; distance += 625)
    feature.race.step(distance, distance + 625, 5);
  assert.equal(feature.race.history[0].rulesId, feature.runtime.rulesId);
  assert.equal(feature.race.best, 40);
  assert.deepEqual(baseline.history, []);
  assert.equal(baseline.best, null);
});
