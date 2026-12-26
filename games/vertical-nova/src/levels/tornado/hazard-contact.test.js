import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState } from '../../physics/index.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createTornadoRuntime } from './runtime.js';
import {
  HAZARD_RULES,
  gapLane,
  hazardZones,
  sampleDebris,
  sampleVortex,
} from './hazards.js';
import { hazardWind } from './hazard-contact.js';
import { createTornadoTrack } from './track/model.js';

const track = createTornadoTrack();
const zones = hazardZones(track);
const rows = zones.filter((zone) => zone.kind === 'vortex');
const first = rows[0];
const debris = zones.find((zone) => zone.kind === 'debris');
const dt = 1 / 120;
const drive = { throttle: 1, steer: 0, boost: true };

function centreFunnel(zone, time, lap) {
  return Array.from({ length: zone.count }, (_, i) =>
    sampleVortex(zone, time, lap, i),
  ).sort((a, b) => Math.abs(a.lateral) - Math.abs(b.lateral))[0];
}

function enter(t, distance, lateral, time = 0) {
  const runtime = createTornadoRuntime({ track });
  t.after(() => runtime.dispose());
  const state = {
    ...createVehicleState(),
    distance,
    lateral,
    speed: 225,
    time,
  };
  runtime.reset({ state });
  function step(count = 1, input = drive) {
    const events = [];
    for (let i = 0; i < count; i++)
      events.push(...runtime.advance(state, input, dt));
    return events.filter((event) => event.type.startsWith('tornado-'));
  }
  return { runtime, state, step };
}

test('core clips speed once, leaves live steering and settles a replayable turn', (t) => {
  const v = centreFunnel(first, 0, 1);
  const { runtime, state, step } = enter(t, v.distance - 1, v.lateral);
  const [hit] = step();
  assert.equal(hit.type, 'tornado-core');
  assert.ok(
    Math.abs(hit.payload.loss / (hit.payload.loss + state.speed) - 0.15) < 1e-6,
  );
  assert.ok(state.lateralSpeed * v.spin < -8);
  const angle = hit.payload.angle;
  const degrees = (angle * v.spin * 180) / Math.PI;
  assert.ok(degrees >= 310 && degrees <= 400);
  assert.equal(runtime.readFrame().cameraOrbit, null);
  assert.deepEqual(step(36, { ...drive, steer: 0.1 }), []);
  assert.equal(state.steer, 0.1);
  assert.ok(Math.abs(runtime.readFrame().visualYaw - angle / 2) < 1e-8);
  const orbit = runtime.readFrame().cameraOrbit;
  assert.ok(
    orbit.pitch > 0 && orbit.yaw / angle > 0 && orbit.yaw / angle < 0.5,
  );
  const snapshot = structuredClone(runtime.snapshot());
  const saved = { ...state };
  function finish() {
    assert.deepEqual(runtime.readFrame().cameraOrbit, orbit);
    assert.deepEqual(step(6), []);
    assert.ok(Math.abs(runtime.readFrame().cameraOrbit.yaw - angle / 2) < 1e-8);
    assert.deepEqual(step(30), []);
    assert.ok(Math.abs(runtime.readFrame().visualYaw - angle) < 1e-8);
    step(18);
    assert.equal(runtime.readFrame().visualYaw, 0);
    step(6);
    assert.equal(runtime.readFrame().cameraOrbit, null);
    return { ...state };
  }
  const end = finish();
  Object.assign(state, saved);
  runtime.restore(snapshot);
  assert.deepEqual(finish(), end);
  runtime.restore(snapshot);
  runtime.reset({ state, reason: 'manual-recover' });
  assert.equal(runtime.readFrame().visualYaw, 0);
  assert.equal(runtime.readFrame().cameraOrbit, null);
  snapshot.tornado.spin.angle = Infinity;
  assert.throws(() => runtime.restore(snapshot), /Tornado Alley/);
  const later = centreFunnel(first, 7, 2);
  const next = enter(t, track.length + later.distance - 1, later.lateral, 7);
  assert.notEqual(Math.abs(next.step()[0].payload.angle), Math.abs(angle));
});

test('immunity lasts 1.2 seconds from contact, including after a post-spin restore', (t) => {
  const v = centreFunnel(first, 0, 1);
  const { runtime, state, step } = enter(t, v.distance - 1, v.lateral);
  assert.equal(step()[0].type, 'tornado-core');
  // Stay between the first two gates while measuring the reset boundary.
  state.speed = 45;
  step(90);
  assert.equal(runtime.readFrame().visualYaw, 0);
  const saved = { ...state };
  const snapshot = structuredClone(runtime.snapshot());
  function retry(extraTicks) {
    runtime.restore(snapshot);
    Object.assign(state, saved);
    state.speed = 50;
    step(extraTicks);
    const next = centreFunnel(rows[1], state.time, 1);
    Object.assign(state, createVehicleState(), {
      distance: next.distance - 1,
      lateral: next.lateral,
      time: state.time,
      speed: 170,
    });
    return step();
  }
  assert.deepEqual(retry(52), []);
  assert.equal(retry(53)[0].type, 'tornado-core');
});

test('each funnel has a single golden flank, and the forecast lane clears the cores', (t) => {
  for (const lap of [1, 2]) {
    for (const zone of rows) {
      const station = (lap - 1) * track.length + zone.distance;
      const gap = gapLane(zone, 2, lap);
      const safe = enter(t, station - 1, gap, 2);
      assert.ok(!safe.step(3).some((hit) => hit.type === 'tornado-core'));
      let rewards = 0;
      for (let i = 0; i < zone.count; i++) {
        const v = sampleVortex(zone, 2, lap, i);
        const direct = enter(t, station - 1, v.lateral, 2);
        const [hit] = direct.step();
        assert.equal(hit.type, 'tornado-core');
        assert.equal(hit.payload.index, i);
        assert.equal(hit.payload.spin, v.spin);
        const lateral = v.lateral - v.spin * (v.core + 1.5);
        const tow = enter(t, station - 1, lateral, 2);
        const hits = tow.step(3);
        const tug = hazardWind(track, zones, {
          distance: station,
          lateral,
          time: 2,
        });
        assert.ok(tug * v.spin > 0);
        assert.equal(hits.length, 1);
        assert.equal(hits[0].type, 'tornado-skim');
        assert.equal(hits[0].payload.index, i);
        assert.equal(hits[0].payload.gain, 6);
        assert.equal(tow.runtime.readFrame().visualYaw, 0);
        rewards++;
        const opposite = v.lateral + v.spin * (v.core + 1.5);
        if (Math.abs(opposite) < 21) {
          const slow = enter(t, station - 1, opposite, 2);
          assert.ok(!slow.step(3).some((e) => e.type === 'tornado-skim'));
        }
      }
      assert.equal(rewards, zone.count);
    }
  }
});

test('both sides of the debris field give one smaller knock and leave the marked line clear', (t) => {
  for (const lap of [1, 2]) {
    const offset = (lap - 1) * track.length;
    const kinds = new Set();
    const sides = new Set();
    let passedUnder = false;
    for (let time = 0; time < HAZARD_RULES.debris.period; time += 0.25) {
      const loads = sampleDebris(debris, time, lap);
      for (const piece of loads) {
        if (rows.some((row) => Math.abs(piece.distance - row.distance) < 25))
          continue;
        const lane = gapLane(debris, time, lap);
        if (
          !passedUnder &&
          Math.abs(piece.lateral - lane) < 1 &&
          piece.height > 5
        ) {
          const clear = enter(t, offset + piece.distance - 2, lane, time);
          assert.deepEqual(clear.step(3), []);
          passedUnder = true;
        }
        if (piece.height > 1) continue;
        const side = Math.sign(piece.lateral);
        if (kinds.has(piece.kind) && sides.has(side)) continue;
        const exposed = enter(
          t,
          offset + piece.distance - 2,
          piece.lateral,
          time,
        );
        const [hit] = exposed.step();
        assert.equal(hit.type, 'tornado-debris');
        assert.ok(hit.payload.loss > 0 && hit.payload.loss < 225 * 0.1);
        assert.equal(exposed.runtime.readFrame().visualYaw, 0);
        assert.ok(!exposed.step(90).some((e) => e.type === 'tornado-debris'));
        kinds.add(hit.payload.kind);
        sides.add(side);
      }
    }
    assert.deepEqual(kinds, new Set(['hay', 'roof', 'timber']));
    assert.deepEqual(sides, new Set([1, -1]));
    assert.ok(passedUnder);
  }
});

test('rivals forecast the open side on either lap, brake for traffic and yield to launch lines', (t) => {
  const { runtime } = enter(t, 0, 0);
  for (const lap of [1, 2]) {
    for (const zone of zones) {
      const state = {
        ...createVehicleState(),
        distance: (lap - 1) * track.length + zone.distance - 64,
        time: lap * 2.4,
        speed: 120,
      };
      const plan = runtime.aiHazardPlan(state);
      const target = gapLane(zone, state.time + 64 / state.speed, lap);
      assert.ok(Math.abs(plan.lane - target) < 2);
      state.lateral = plan.lane;
      const leader = { ...state, distance: state.distance + 11, speed: 30 };
      const input = getRacerControl(state, track, {
        nearby: [leader],
        runtime,
        difficulty: 'hard',
      });
      assert.ok(input.brake > 0);
    }
  }
  for (const jump of track.jumps) {
    assert.equal(
      runtime.aiHazardPlan({
        ...createVehicleState(),
        distance: jump.takeoff - 40,
        speed: 240,
      }),
      null,
    );
  }
});

test('rivals with the storm forecast steer through gaps the ordinary racing line misses', (t) => {
  const { runtime } = enter(t, 0, 0);
  const ordinary = { ...runtime, aiHazardPlan: undefined };
  function run(start, end, lane, time, aware) {
    const state = {
      ...createVehicleState(),
      distance: start,
      lateral: lane,
      speed: 162,
      time,
    };
    runtime.reset({ state });
    const options = {
      runtime: aware ? runtime : ordinary,
      lane,
      difficulty: 'hard',
    };
    let hits = 0;
    for (let i = 0; i < 1300 && state.distance < end; i++) {
      const input = getRacerControl(state, track, options);
      for (const e of runtime.advance(state, input, dt)) {
        if (e.type === 'tornado-core' || e.type === 'tornado-debris') hits++;
        if (aware) assert.notEqual(e.type, 'impact');
      }
    }
    assert.ok(state.distance >= end);
    return hits;
  }
  for (const offset of [0, track.length]) {
    for (const [start, end] of [
      [95, 820],
      [3890, 5330],
      [7900, 8990],
    ]) {
      let ordinaryHits = 0,
        forecastHits = 0;
      for (const time of [0, 4]) {
        for (const lane of [-9, 0, 9]) {
          const path = [offset + start, offset + end, lane, time];
          ordinaryHits += run(...path, false);
          forecastHits += run(...path, true);
        }
      }
      assert.ok(forecastHits < ordinaryHits);
    }
  }
});
