import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createSimulationWorld } from '../../core/simulation.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { assertTrackContract } from '../../../tools/level-checks/track-contract.mjs';
import createLevel from './index.js';

const level = createLevel(),
  track = level.createTrack(),
  m = track.landmarks;
const dt = 1 / 120;
const drive = {
  throttle: 1,
  steer: 0,
  brake: 0,
  boost: false,
  airbrake: false,
};
test('Both expressways use the same timing gates with independent lane metrics', () => {
  assertTrackContract(track);
  assert.ok(track.length > 10600 && track.length < 10800);
  const pace = getVehiclePace('kestrel', track.pace);
  assert.ok(pace.cruiseSpeed > 200 && pace.boostSpeed > 290);
  for (const { start, end } of track.panels) {
    for (let s = start; s < end + 182; s += 2) {
      const a = track.sample(s),
        b = track.upper(s);
      assert.ok(a.position.distanceTo(b.position) > 43.99);
      assert.ok(a.up.dot(b.up) < -0.99999);
      assert.ok(a.tangent.dot(b.tangent) > 0.99999);
    }
  }
  assert.ok(track.upper(m.cut + 60, 0).longitudinalMetric < 0.975);
  assert.ok(
    track
      .upper(m.dragon + 410)
      .position.distanceTo(track.sample(m.dragon + 410).position) > 200,
  );
  for (let d = 1; d < track.length; d += 3) {
    for (const x of [-19, 19]) {
      for (const f of [track.sampleSurface(d, x), track.upper(d, x)].filter(
        Boolean,
      )) {
        assert.ok(f.longitudinalMetric > 0.75);
        assert.ok(f.tangent.cross(f.right).distanceTo(f.up) < 1e-5);
      }
    }
  }
});

test('Native traffic, polarity and Harbour Leap', async (t) => {
  const world = await createSimulationWorld(level, { track });
  const { dynamics } = world;
  const runtime = level.createRuntime(world);
  t.after(() => {
    runtime.dispose();
    world.dispose();
  });
  function reset(distance, speed = 200, lateral = 0, ship = 'kestrel') {
    const state = { ...createVehicleState(ship), distance, speed, lateral };
    dynamics.reset();
    runtime.reset({ state, seed: 42 });
    return state;
  }
  const [first, , junction, exit] = track.panels;
  function tick(s, input = drive) {
    return runtime.advance(s, input, dt);
  }
  await t.test('a held brake or a missed panel cannot initiate a shift', () => {
    const s = reset(first.start - 1);
    for (let i = 0; i < 120; i++)
      assert.equal(tick(s, { ...drive, airbrake: true }).length, 0);
    assert.equal(runtime.readFrame().polarity.upper, false);
  });
  await t.test(
    'late tap, half roll, replay and reset preserve the same supported lane',
    () => {
      const s = reset(track.length + junction.end - 1, 329, 11, 'needle');
      const launch = tick(s, { ...drive, airbrake: true });
      assert.equal(launch[0].type, 'polarity-launch');
      for (let i = 0; i < 29; i++) tick(s);
      const pose = runtime.pose(1);
      assert.equal(pose.grounded, false);
      assert.ok(
        Math.abs(new Vector3(0, 1, 0).applyQuaternion(pose.quaternion).y) <
          0.18,
      );
      const save = structuredClone({
        state: s,
        motion: runtime.snapshot(),
        dynamics: dynamics.snapshot(),
      });
      function arrive() {
        const events = [];
        for (let i = 0; i < 40; i++) events.push(...tick(s));
        assert.deepEqual(
          events.map((e) => e.type),
          ['polarity-land'],
        );
        const body = runtime.pose(1);
        assert.equal(body.surfaceId, 'ceiling');
        assert.ok(
          body.position.distanceTo(
            track.upper(s.distance, s.lateral).position,
          ) < 1,
        );
        assert.ok(Math.abs(s.lateral + 11) < 1.1);
        return [
          s.speed,
          s.distance,
          s.lateral,
          ...body.position.toArray(),
          ...body.quaternion.toArray(),
        ];
      }
      const a = arrive();
      assert.throws(() => runtime.restore({ ...save.motion, polarity: {} }));
      Object.assign(s, save.state);
      runtime.restore(save.motion);
      dynamics.restore(save.dynamics);
      arrive().forEach((x, i) => assert.ok(Math.abs(a[i] - x) < 1e-6));
      reset(0, 0);
      assert.equal(runtime.readFrame().polarity.upper, false);
    },
  );
  await t.test(
    'edge taps stay supported and interpolate the roll before changing lanes',
    () => {
      for (const heading of [-0.22, 0.22]) {
        const s = reset(first.start + 3, 200, 15);
        s.heading = heading;
        runtime.reset({ state: s });
        const events = tick(s, { ...drive, airbrake: true });
        for (
          let i = 0;
          i < 100 && !events.some((e) => e.type === 'polarity-land');
          i++
        )
          events.push(...tick(s));
        assert.ok(events.some((e) => e.type === 'polarity-land'));
        assert.equal(runtime.pose(0.5).grounded, false);
        assert.equal(runtime.pose(1).grounded, true);
        assert.equal(runtime.pose(1).surfaceId, 'ceiling');
        for (let i = 0; i < 30; i++) events.push(...tick(s));
        assert.ok(Math.abs(s.lateral) < 18, String(s.lateral));
        assert.equal(
          events.some((e) => e.type === 'road-departure'),
          false,
        );
        assert.equal(runtime.pose(0.5).grounded, true);
      }
    },
  );
  await t.test(
    'the inverted dragon line alone receives overdrive and merges even without a second tap',
    () => {
      for (const use of [true, false]) {
        const s = reset(junction.start + 1, 190);
        const events = tick(s, { ...drive, airbrake: use });
        for (let i = 0; i < 1400 && s.distance < m.spiral; i++) {
          const control = getRacerControl(s, track, {
            runtime,
            difficulty: 'hard',
          });
          events.push(...tick(s, { ...control, airbrake: false }));
        }
        assert.ok(s.distance >= m.spiral);
        const shifts = events.filter((e) => e.type === 'polarity-land');
        assert.deepEqual(
          shifts.map((e) => e.payload.id),
          use ? [junction.id, exit.id] : [],
        );
        assert.equal(
          events.filter((e) => e.payload?.deviceId === track.overdrive.id)
            .length,
          Number(use),
        );
        assert.equal(
          events.some((e) => e.type === 'road-departure'),
          false,
        );
        assert.equal(runtime.pose(1).surfaceId, undefined);
      }
    },
  );
  await t.test(
    'both decks and rails are tangible, with an open harbour beneath the launch',
    () => {
      function probe(f, from, to) {
        const pose = ([x, y]) => ({
          position: f.position
            .clone()
            .addScaledVector(f.right, x)
            .addScaledVector(f.up, y),
          quaternion: f.quaternion,
        });
        return world.collisionWorld.sweepHull(pose(from), pose(to));
      }
      for (const f of [
        track.sample(m.dragon + 450),
        track.upper(m.dragon + 450),
      ]) {
        const deck = probe(f, [0, 6], [0, -2]);
        assert.equal(deck.shape.kind, 'deck');
        assert.ok(deck.surfaceNormal.dot(f.up) > 0.98);
        assert.equal(probe(f, [0, -10], [0, 1]).shape.kind, 'structure');
        for (const side of [-1, 1])
          assert.equal(
            probe(f, [side * 12, 1], [side * 26, 1]).shape.kind,
            'rail',
          );
      }
      assert.equal(
        probe(track.sample((m.leap + m.quay) / 2), [0, 8], [0, -12]),
        null,
      );
    },
  );
  await t.test(
    'short, offset, cruise and boost approaches get valid ordered outcomes',
    () => {
      for (const [speed, lateral] of [
        [45, 0],
        [106, 0],
        [201, 11],
        [329, -10],
      ]) {
        const s = reset(m.leap - 0.5, speed, lateral, 'needle');
        const events = [];
        for (let i = 0; i < 930; i++) {
          const batch = tick(s, { ...drive, boost: speed > 300 });
          events.push(...batch);
          if (batch.some((e) => e.type === 'jump-transfer')) break;
        }
        assert.deepEqual(
          events
            .filter((e) => e.type === 'jump-transfer')
            .map((e) => e.payload.outcome),
          [speed === 45 ? 'recovered' : 'landed'],
        );
        if (speed > 45)
          assert.ok(s.distance > m.quay && s.distance < m.hook - 50);
        else assert.equal(s.distance, track.jumps[0].recovery);
        assert.equal(runtime.pose(1).grounded, true);
      }
    },
  );
});
