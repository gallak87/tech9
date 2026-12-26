import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createSimulationWorld } from '../../core/simulation.js';
import { createCombatSimulation } from '../../pickups/combat.js';
import { createDeviceRuntime } from '../../pickups/runtime.js';
import { ARC_SHOT_HEIGHT } from '../../pickups/rules.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { assertTrackContract } from '../../../tools/level-checks/track-contract.mjs';
import createLevel from './index.js';
import { expressRules, sampleDraft } from './trains.js';
import { hazardAtPanel } from './hazards.js';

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
  assert.ok(Math.abs(track.length - 10880) < 1);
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

test('both roads exchange height, stay opposed through the dive and unwind before the next panel', () => {
  for (const [start, end] of [
    [m.tower, m.balconies],
    [m.balconies, m.junction],
  ]) {
    let widest = 0;
    for (let d = start; d < end; d += 2) {
      const a = track.sample(d);
      const b = track.upper(d);
      const apart = b.position.clone().sub(a.position);
      assert.ok(apart.dot(a.up) > 40);
      assert.ok(a.up.dot(b.up) < -0.88);
      widest = Math.max(widest, Math.hypot(apart.x, apart.z));
    }
    assert.ok(widest > 60);
  }
  const crest = track.sample(m.balconies);
  assert.ok(crest.up.y < -0.999 && track.upper(m.balconies).up.y > 0.999);
  assert.ok(crest.position.y - track.sample(m.junction).position.y > 200);
  assert.ok(track.sample(m.junction).up.y > 0.999);
  assert.ok(track.sample(m.roofs + 435).roll < -2.2);
  assert.ok(
    track.sample(m.roofs).position.y - track.sample(m.harbour).position.y > 160,
  );
});

test('the draft follows the train clock across lap boundaries', () => {
  const position = track.scenarios['ceiling-train'];
  const period = expressRules.spacing / expressRules.speed;
  const strength = (time, lateral = position.lateral, lap = 0) =>
    sampleDraft(track, {
      distance: position.distance + lap * track.length,
      lateral,
      time,
    });
  assert.equal(strength(0), 1);
  assert.equal(strength(period, position.lateral, 1), 1);
  assert.equal(strength(period / 2), 0);
  assert.equal(strength(0, -position.lateral), 0);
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
  await t.test(
    'Lance follows the transferred lane through the dragon split',
    () => {
      const combat = createCombatSimulation({ track, dynamics });
      const racer = createDeviceRuntime({
        track,
        devices: [],
        motion: runtime,
        combat,
      });
      const state = reset(junction.start + 20, 210, 9);
      state.equipment = ['lance'];
      racer.reset({ state });
      tick(state, { ...drive, airbrake: true });
      for (let i = 0; i < 100 && !runtime.pose(1).grounded; i++) tick(state);
      assert.equal(runtime.pose(1).surfaceId, 'ceiling');
      const origin = runtime.pose(1).position;
      racer.advance(state, { ...drive, equipment1: true }, dt);
      const [launch] = combat.view().shots;
      const up = track.upper(launch.distance, launch.lateral).up;
      const offset = new Vector3().fromArray(launch.position).sub(origin);
      assert.ok(Math.abs(offset.dot(up) - ARC_SHOT_HEIGHT) < 0.01);
      const hits = [];
      const target = {
        distance: launch.distance + 455,
        lateral: launch.lateral,
        speed: 0,
      };
      const lane = track.upper(target.distance, target.lateral);
      const rival = {
        state: target,
        pose: () => ({
          surfaceId: 'ceiling',
          position: lane.position.clone().addScaledVector(lane.up, 1),
          quaternion: lane.quaternion,
        }),
        notify: () => {},
        hit: (hit) => {
          hits.push(hit);
        },
      };
      for (let i = 0; i < 100 && !hits.length; i++) {
        const [before] = combat.view().shots;
        const { distance, lateral, speed, heading } = before;
        const laneMetric = track.upper(distance, lateral).longitudinalMetric;
        combat.bind('rival', rival);
        racer.advanceInteractions(dt);
        if (i === 10) combat.restore(combat.snapshot());
        if (hits.length) break;
        const [bolt] = combat.view().shots;
        assert.ok(bolt, 'bolt disappeared before reaching the rival');
        const travel = (bolt.distance - distance) * laneMetric;
        assert.ok(Math.abs(travel - speed * Math.cos(heading) * dt) < 1e-6);
        const road = track.upper(bolt.distance, bolt.lateral);
        const point = road.position
          .clone()
          .addScaledVector(road.up, bolt.height);
        assert.ok(
          point.distanceTo(new Vector3().fromArray(bolt.position)) < 0.01,
        );
      }
      assert.equal(hits.length, 1);
    },
  );
  await t.test(
    'a fired Lance stays on the helix when the pilot returns to the floor',
    () => {
      const combat = createCombatSimulation({ track, dynamics });
      const state = reset(m.viaduct + 50, 210, -6);
      runtime.reset({ state, scenario: 'ceiling-helix' });
      const pilot = { state, pose: () => runtime.pose(1), notify: () => {} };
      combat.bind('player', pilot);
      assert.ok(combat.fireLance('player'));
      for (let i = 0; i < 100; i++) {
        tick(state, { ...drive, airbrake: i === 0 });
        combat.bind('player', pilot);
        combat.step(dt);
      }
      assert.equal(runtime.pose(1).surfaceId, undefined);
      const [shot] = combat.view().shots;
      assert.equal(shot.surfaceId, 'ceiling');
      const lane = track.upper(shot.distance, shot.lateral);
      const point = new Vector3().fromArray(shot.position);
      assert.ok(point.distanceTo(lane.position) < 2);
      assert.ok(point.distanceTo(track.sample(shot.distance).position) > 30);
      const invalid = combat.snapshot();
      invalid.shots[0].surfaceId = 'missing';
      assert.throws(() => combat.restore(invalid), /Combat replay/);
      combat.bind('player', pilot);
      assert.ok(combat.fireLance('player'));
      assert.equal(combat.view().shots.at(-1).surfaceId, undefined);
    },
  );
  await t.test(
    'a ceiling bolt expires at the merge without sweeping to the floor',
    () => {
      const combat = createCombatSimulation({ track });
      const state = reset(exit.start, 200);
      runtime.reset({ state, scenario: 'return-shift' });
      combat.bind('player', {
        state,
        pose: () => runtime.pose(1),
        notify: () => {},
      });
      assert.ok(combat.fireLance('player'));
      const [shot] = combat.view().shots;
      const remaining = (m.spiral - state.distance) / shot.speed;
      for (let i = 0; i < Math.floor(remaining / dt); i++) combat.step(dt);
      assert.equal(combat.view().shots.length, 1);
      combat.step(dt);
      assert.equal(combat.view().shots.length, 0);
    },
  );
  await t.test('Arc locks only onto ships sharing its launch deck', () => {
    const combat = createCombatSimulation({ track, dynamics });
    const state = reset(m.train + 60);
    runtime.reset({ state, scenario: 'ceiling-train' });
    combat.request('player', {
      type: 'pickup-activate',
      payload: { kind: 'arc', deviceId: 'test-arc' },
    });
    function bind(id, distance, surfaceId) {
      const lane = track.forSurface(surfaceId).sampleSurface(distance, 0);
      combat.bind(id, {
        state: { distance, lateral: 0 },
        pose: () => ({
          surfaceId,
          position: lane.position.clone().addScaledVector(lane.up, 1),
          quaternion: lane.quaternion,
        }),
        notify: () => {},
      });
    }
    for (let i = 0; i < 20; i++) {
      combat.bind('player', {
        state,
        pose: () => runtime.pose(1),
        notify: () => {},
      });
      bind('floor', state.distance + 40);
      bind('ceiling', state.distance + 80, 'ceiling');
      combat.step(dt);
    }
    assert.equal(combat.view().shots[0].target, 'ceiling');
  });
  await t.test(
    'express wash accelerates only the aligned ceiling ship and does not bank a reward',
    () => {
      function follow(scenario, time) {
        const { distance, lateral, speed } = track.scenarios['ceiling-train'];
        const s = reset(distance, speed, lateral);
        s.time = time;
        runtime.reset({ state: s, scenario, seed: 42 });
        const events = [];
        for (let i = 0; i < 48; i++) events.push(...tick(s));
        return {
          speed: s.speed,
          events,
          draft: runtime.readFrame().polarity.draft,
        };
      }
      const caught = follow('ceiling-train', 0);
      const missed = follow(
        'ceiling-train',
        expressRules.spacing / expressRules.speed / 2,
      );
      const floor = follow('train-shift', 0);
      assert.deepEqual(
        caught.events.map((e) => e.type),
        ['express-draft'],
      );
      assert.ok(caught.speed > missed.speed + 10);
      assert.ok(caught.draft > 0);
      for (const result of [missed, floor]) {
        assert.equal(result.draft, 0);
        assert.equal(result.events.length, 0);
      }
    },
  );
  await t.test(
    'a live arc slows only the blocked half on the charged deck once per pass',
    () => {
      for (const lap of [0, 1]) {
        for (const id of ['viaduct', 'junction']) {
          const offset = track.length * lap;
          const gate = hazardAtPanel(track, id, offset);
          for (const [upper, side, hit] of [
            [gate.upper, gate.side, true],
            [gate.upper, -gate.side, false],
            [!gate.upper, gate.side, false],
          ]) {
            const s = reset(offset + gate.distance - 4, 230, side * 9);
            runtime.reset({
              state: s,
              scenario: upper ? 'ceiling-helix' : 'helix-climb',
            });
            const events = [];
            for (let i = 0; i < 12; i++) events.push(...tick(s));
            assert.deepEqual(
              events.map((e) => e.type),
              hit ? ['narrows-arc'] : [],
            );
            assert.equal(runtime.readFrame().polarity.arcAt != null, hit);
            assert.ok(hit ? s.speed < 187 : s.speed > 221);
          }
        }
      }
    },
  );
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
      assert.equal(pose.wakeVisibility, 0);
      assert.equal(runtime.readFrame().polarity.lockedAt, null);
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
        assert.equal(
          runtime.readFrame().polarity.lockedAt,
          events[0].payload.time,
        );
        const body = runtime.pose(1);
        assert.equal(body.wakeVisibility, undefined);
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
      assert.equal(runtime.readFrame().polarity.lockedAt, null);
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
