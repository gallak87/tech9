import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVehicleState,
  getVehiclePace,
  stepVehicle,
} from '../../physics/index.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { slingHint } from './hints.js';
import { slingRules } from './slings.js';
import { projectMagneticBody } from '../../physics/magnetic-body.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createMomijiTrack } from './track/model.js';
import { createMomijiRuntime } from './runtime.js';
import { createMomijiCollisionWorld } from './collision.js';
import { createDevices } from './devices.js';

const track = createMomijiTrack();
const dt = 1 / 120;
const drive = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};
const hold = { ...drive, airbrake: true };
const first = track.bells[0];
const pace = (id) => getVehiclePace(id, track.pace);
const fresh = (distance) => ({
  ...createVehicleState(),
  distance,
  speed: pace('kestrel').cruiseSpeed,
});

test('only a moving airbrake pass inside the marked entry captures a bell', (t) => {
  const runtime = createMomijiRuntime({ track });
  t.after(() => runtime.dispose());
  for (const [distance, speed, input] of [
    [first.captureStart - 10, 130, hold],
    [first.start, 130, drive],
    [first.start, 0, hold],
    [first.captureEnd + 1, 130, hold],
  ]) {
    const state = { ...fresh(distance), speed };
    const normal = { ...state };
    runtime.reset({ state });
    stepVehicle(normal, input, track, dt, { pace: track.pace });
    runtime.advance(state, input, dt);
    assert.deepEqual(state, normal);
    assert.equal(runtime.readFrame().sling, null);
  }
});

test('replay across release keeps a single capture per pass and resets on recovery', (t) => {
  const runtime = createMomijiRuntime({ track });
  t.after(() => runtime.dispose());
  const start = fresh(track.length + first.captureStart + 1);
  runtime.reset({ state: start });
  assert.deepEqual(
    runtime.advance(start, hold, dt).map((e) => e.type),
    ['momiji-capture'],
  );
  const saved = structuredClone(runtime.snapshot());
  assert.ok(saved.sling.active);
  assert.equal(runtime.pose(1).airbrakeOverride, true);
  assert.throws(() =>
    runtime.restore({ ...saved, sling: { ...saved.sling, id: 'unknown' } }),
  );
  function release() {
    const state = { ...start };
    runtime.reset({ state, reason: 'manual-recover' });
    assert.equal(runtime.readFrame().sling, null);
    runtime.restore(structuredClone(saved));
    assert.deepEqual(runtime.readFrame().sling, saved.sling);
    const events = runtime.advance(state, drive, dt);
    assert.deepEqual(
      events.map((e) => e.type),
      ['momiji-release'],
    );
    assert.equal(events[0].payload.timed, false);
    assert.ok(!runtime.pose(1).airbrakeOverride);
    assert.equal(runtime.advance(state, hold, dt).length, 0);
    return { state, events, snapshot: runtime.snapshot() };
  }
  assert.deepEqual(release(), release());
});

test('Momiji native contacts and flight', async (t) => {
  const collisionWorld = createMomijiCollisionWorld({ track });
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const runtime = createMomijiRuntime({ track, collisionWorld, dynamics });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
    collisionWorld.dispose();
  });
  function reset(initial) {
    const state = { ...createVehicleState(), ...initial };
    dynamics.reset();
    runtime.reset({ state, seed: 8 });
    return state;
  }

  await t.test(
    'a centre-line start clears the crest without steering even on a boosted lap',
    () => {
      for (const speed of [0, pace('kestrel').boostSpeed]) {
        const state = reset({ speed, distance: speed ? track.length : 0 });
        const gates = state.distance + track.landmarks.torii + 132;
        const input = { ...drive, boost: speed > 0 };
        for (let i = 0; i < 1200 && state.distance < gates; i++) {
          const events = runtime.advance(state, input, dt);
          for (const event of events) assert.equal(event.type, 'boost');
          assert.ok(Math.abs(state.lateral) < 13, 'drift at ' + state.distance);
        }
        assert.ok(state.distance >= gates);
      }
    },
  );
  await t.test(
    'timed releases chain three hairpins through the shared steering and collision solver',
    () => {
      const state = reset(fresh(first.captureStart - 10));
      const bells = [];
      for (
        let i = 0;
        i < 1600 && state.distance < track.landmarks.cedars + 65;
        i++
      ) {
        const held = track.bells.some(
          (b) => state.distance >= b.captureStart && state.distance < b.end,
        );
        const speed = state.speed;
        for (const e of runtime.advance(state, held ? hold : drive, dt)) {
          if (e.type === 'momiji-capture') bells.push(e.payload.id);
          else if (e.type === 'momiji-release') {
            assert.equal(e.payload.timed, true);
            assert.ok(state.speed > speed + 20);
          } else assert.fail(e.type + ' at ' + state.distance);
        }
        assert.ok(Math.abs(state.lateral) < 9);
        assert.ok(state.speed > 135);
      }
      assert.ok(state.distance >= track.landmarks.cedars + 65);
      assert.deepEqual(bells, ['ichi', 'ni', 'san']);
      assert.equal(runtime.readFrame().sling.active, false);
    },
  );
  await t.test('an over-held ground tether lets go without the kick', () => {
    const state = reset(fresh(first.captureStart));
    const events = [];
    for (let i = 0; i < 450 && state.distance < first.end + 50; i++)
      events.push(...runtime.advance(state, hold, dt));
    assert.deepEqual(
      events.map((e) => e.type),
      ['momiji-capture', 'momiji-release'],
    );
    assert.equal(events[1].payload.timed, false);
    assert.ok(state.lateral < -1);
  });

  await t.test(
    'jumping into a bell holds clearance until the live release cue, then lands once',
    () => {
      for (const bell of track.bells) {
        const state = reset(fresh(bell.captureStart - 64));
        assert.ok(runtime.jump(state));
        const events = [];
        let released = false;
        let steady = 0;
        for (let i = 0; i < 600; i++) {
          const motion = runtime.readFrame();
          const hint = slingHint(track, { state, motion });
          const distance = motion.flight.hopDistance;
          if (motion.sling?.active) {
            assert.equal(state.distance, bell.captureStart - 64);
            assert.ok(['hold', 'release'].includes(hint.phase));
            if (state.time - motion.sling.time > 0.65) {
              const position = runtime.pose(1).position;
              const { frame } = projectMagneticBody(
                track,
                position,
                distance,
                0,
              );
              const height = position.clone().sub(frame.position).dot(frame.up);
              assert.ok(
                Math.abs(height - slingRules.hoverHeight) < 0.4,
                bell.id + ' clearance ' + height,
              );
              steady++;
            }
          }
          const speed = state.speed;
          const release = hint?.phase === 'release';
          released ||= release;
          const batch = runtime.advance(
            state,
            i < 20 || released ? drive : hold,
            dt,
          );
          if (release) assert.ok(state.speed > speed + 20);
          events.push(...batch);
          if (batch.some((e) => e.type === 'jump-transfer')) break;
        }
        assert.ok(steady > 100);
        assert.deepEqual(
          events.map((e) => e.type),
          ['momiji-capture', 'momiji-release', 'jump-transfer'],
        );
        assert.equal(events[0].payload.id, bell.id);
        assert.equal(events[1].payload.timed, true);
        assert.equal(events[2].payload.outcome, 'landed');
        assert.ok(state.distance > bell.end);
      }
    },
  );

  await t.test(
    'a brief catch on descent releases without bouncing up or catching the same bell twice',
    () => {
      const state = reset(fresh(first.captureStart - 72));
      assert.ok(runtime.jump(state));
      for (let i = 0; i < 108; i++) runtime.advance(state, drive, dt);
      const height = () => {
        const position = runtime.pose(1).position;
        const { frame } = projectMagneticBody(
          track,
          position,
          runtime.readFrame().flight.hopDistance,
          0,
        );
        return position.clone().sub(frame.position).dot(frame.up);
      };
      assert.equal(runtime.advance(state, hold, dt)[0].type, 'momiji-capture');
      const start = height();
      assert.equal(runtime.advance(state, drive, dt)[0].type, 'momiji-release');
      for (let i = 0; i < 15; i++) {
        assert.deepEqual(runtime.advance(state, hold, dt), []);
        assert.ok(height() < start);
      }
    },
  );

  await t.test(
    'a ground catch survives Jump Drive and a saved airborne swing releases once',
    () => {
      const state = reset(fresh(track.length + first.captureStart + 1));
      assert.equal(runtime.advance(state, hold, dt)[0].type, 'momiji-capture');
      assert.ok(runtime.jump(state));
      for (let i = 0; i < 170; i++)
        assert.deepEqual(runtime.advance(state, hold, dt), []);
      assert.equal(runtime.status().mode, 'flight');
      const saved = structuredClone(runtime.snapshot());
      assert.equal(saved.sling.active, true);
      const drop = () => {
        const ship = reset(state);
        runtime.restore(structuredClone(saved));
        const events = runtime.advance(ship, drive, dt);
        for (let i = 0; i < 160 && runtime.status().mode === 'flight'; i++)
          events.push(...runtime.advance(ship, drive, dt));
        assert.deepEqual(
          events.map((e) => e.type),
          ['momiji-release', 'jump-transfer'],
        );
        assert.equal(events[0].payload.timed, false);
        assert.equal(events[1].payload.outcome, 'landed');
        return { ship, events };
      };
      assert.deepEqual(drop(), drop());
    },
  );

  await t.test(
    'a missed entry stays a normal hop and overholding an air catch breaks it without a kick',
    () => {
      for (const missed of [false, true]) {
        const state = reset(
          fresh(missed ? first.captureEnd + 1 : first.captureStart),
        );
        assert.ok(runtime.jump(state));
        const events = [];
        for (let i = 0; i < 600 && runtime.status().mode === 'flight'; i++)
          events.push(...runtime.advance(state, hold, dt));
        assert.deepEqual(
          events.map((e) => e.type),
          missed
            ? ['jump-transfer']
            : ['momiji-capture', 'momiji-release', 'jump-transfer'],
        );
        if (!missed) assert.equal(events[1].payload.timed, false);
        assert.equal(events.at(-1).payload.outcome, 'landed');
      }
    },
  );

  for (const jump of track.jumps)
    for (const [shipId, lateral, boost, speed] of [
      ['bastion', 0, false, 106],
      ['kestrel', 12, false, pace('kestrel').cruiseSpeed],
      ['needle', -10, true, pace('needle').boostSpeed],
      ['needle', 0, true, 285],
      ['kestrel', 0, false, 42],
    ])
      await t.test(
        shipId + ' ' + jump.id + ' crossing at ' + Math.round(speed) + ' m/s',
        () => {
          const state = reset({
            shipId,
            lateral,
            speed,
            distance: jump.takeoff - 0.5,
          });
          const events = [];
          for (let i = 0; i < 900; i++) {
            const batch = runtime.advance(state, { ...drive, boost }, dt);
            events.push(...batch);
            if (batch.some((e) => e.type === 'jump-transfer')) break;
          }
          const transfers = events.filter((e) => e.type === 'jump-transfer');
          assert.equal(transfers.length, 1);
          assert.equal(runtime.status().mode, 'magnetic');
          if (speed === 42) {
            assert.equal(transfers[0].payload.outcome, 'recovered');
            assert.ok(
              events.some(
                (e) =>
                  e.type === 'impact' && e.payload.contactKind === 'terrain',
              ),
            );
            assert.equal(state.distance, jump.recovery);
            return;
          }
          assert.equal(transfers[0].payload.outcome, 'landed');
          assert.ok(
            state.distance > jump.landingStart &&
              state.distance < jump.landingEnd,
          );
          assert.equal(
            events.some((e) => e.type === 'impact'),
            false,
          );
          const options = {
            lane: 0,
            runtime,
            difficulty: 'hard',
            devices: createDevices(track),
          };
          for (let i = 0; i < 120; i++) {
            const input =
              state.distance > jump.landingEnd - 80
                ? getRacerControl(state, track, options)
                : { ...drive, boost, steer: 0.012 };
            const batch = runtime.advance(state, input, dt);
            assert.ok(
              !batch.some(
                (e) => e.type === 'impact' || e.type === 'road-departure',
              ),
            );
            assert.equal(runtime.pose(1).grounded, true);
          }
        },
      );
});
