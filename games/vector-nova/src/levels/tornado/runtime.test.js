import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceSession, recoverSession } from '../../core/session-runtime.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createRace } from '../../race/index.js';
import { recordTestLaps } from '../../race/lap-fixture.js';
import { createRacers } from '../../race/racers.js';
import { getShip } from '../../ships/catalog.js';
import { createTornadoTrack } from './track/model.js';
import { createTornadoCollisionWorld } from './collision.js';
import { createTornadoRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { hazardZones, sampleDebris, sampleVortex } from './hazards.js';

const track = createTornadoTrack();
const dt = 1 / 120;
const drive = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};

test('crosswinds build progressively, reverse direction and leave true shelter', () => {
  assert.deepEqual(
    track.gusts.map((g) => g.peak),
    [-14, 21, -29],
  );
  const { windAt, length } = track;
  for (const { id, start, end, peak, warning } of track.gusts) {
    assert.ok(start - warning >= 100);
    for (const s of [warning, start, end, end + 100])
      assert.equal(windAt(s), 0);
    // Keep the half-second comparison between funnels to isolate the gust.
    const sample = start + (id === 'ridge' ? 102 : 175);
    assert.ok(Math.abs(windAt(start + 20)) < Math.abs(peak) * 0.2);
    assert.ok(Math.abs(windAt(end - 20)) < Math.abs(peak) * 0.2);
    for (const time of [0, 1, 5, 17.5]) {
      const gust = windAt(sample, time);
      assert.ok(gust / peak >= 0.75 && gust / peak <= 1);
      assert.ok(Math.abs(windAt(sample + length, time) - gust) < 1e-10);
    }
    // Compare identical inputs on the actual bend, isolating the signed
    // gust from the effects of banking, gravity and steering assistance.
    const run = (windAt) => {
      const runtime = createTornadoRuntime({ track: { ...track, windAt } });
      const state = { ...createVehicleState(), distance: sample, speed: 105 };
      try {
        runtime.reset({ state });
        for (let i = 0; i < 60; i++) runtime.advance(state, drive, dt);
        return state.lateral;
      } finally {
        runtime.dispose();
      }
    };
    const pushed = run(windAt);
    assert.equal(run(windAt), pushed);
    assert.ok((pushed - run(() => 0)) * Math.sign(peak) > 0.4);
  }
});

function cross(
  context,
  jump,
  {
    shipId = 'kestrel',
    boost = false,
    side = 0,
    short = false,
    miss = false,
    approach = false,
  },
) {
  const { cruiseSpeed, boostSpeed } = getShip(shipId).handling;
  const runtime = createTornadoRuntime(context);
  const state = {
    ...createVehicleState(shipId),
    distance: approach
      ? track.scenarios[jump.id + '-approach'].distance
      : jump.takeoff - (miss ? 16 : 0.5),
    speed: short ? 45 : boost ? boostSpeed : cruiseSpeed,
    lateral: side * (miss ? 16 : 12),
  };
  const events = [];
  try {
    runtime.reset({ state });
    const controls = { ...drive, boost, steer: miss ? -side : 0 };
    for (let tick = 0; tick < 1080; tick++) {
      const batch = runtime.advance(state, controls, dt);
      events.push(...batch);
      if (batch.some((e) => e.type === 'jump-transfer')) break;
    }
    assert.equal(events.filter((e) => e.type === 'jump-launch').length, 1);
    const transfer = events.find((e) => e.type === 'jump-transfer');
    const label = jump.id + ' / ' + shipId + ' / ' + side;
    if (miss || short) {
      assert.equal(transfer?.payload.outcome, 'recovered', label);
      assert.ok(
        events.some((e) => e.type === 'jump-miss'),
        label,
      );
      assert.ok(
        events.some(
          (e) =>
            e.type === 'impact' &&
            (['terrain', 'structure'].includes(e.payload.contactKind) ||
              // A short Skyfall can hit the lower freight road before the ground.
              (jump.id === 'skyfall' &&
                e.payload.contactKind === 'deck' &&
                e.payload.collider === 'deck-freight' &&
                e.payload.response === 'crash')),
        ),
        label,
      );
      assert.ok(Math.abs(state.distance - jump.recovery) < 0.01);
    } else {
      assert.equal(transfer?.payload.outcome, 'landed', label);
      assert.ok(
        !events.some((e) => e.type === 'jump-miss' || e.type === 'impact'),
        label,
      );
      assert.ok(
        state.distance > jump.landingStart && state.distance < jump.landingEnd,
      );
      for (let tick = 0; tick < 120; tick++) {
        runtime.advance(state, { ...drive, steer: 0.015 }, dt);
        assert.equal(runtime.pose(1).grounded, true, label);
      }
    }
  } finally {
    runtime.dispose();
  }
}

test('manual recovery during a missed Boxcar Hop still allows a timed win', (t) => {
  const runtime = createTornadoRuntime({ track });
  t.after(() => runtime.dispose());
  const race = createRace(track);
  const state = {
    ...createVehicleState(),
    distance: track.jumps[0].takeoff - 0.5,
    speed: 45,
  };
  runtime.reset({ state });
  race.step(0, state.distance, 5);
  const session = { state, runtime, race, input: drive, dt, emit() {} };
  let missed = false;
  for (let tick = 0; tick < 1080 && !missed; tick++) {
    missed = advanceSession(session).some((e) => e.type === 'jump-miss');
  }
  assert.ok(missed);
  const elapsed = race.elapsed;
  recoverSession(session);
  runtime.reset({ reason: 'manual-recover', state });
  assert.equal(state.distance, 0);
  assert.equal(race.elapsed, elapsed);
  assert.deepEqual(race.completedTransfers, []);

  // Complete the retry and second lap through the actual checkpoint order.
  recordTestLaps(race, track, [70, 60]);
  state.distance = 2 * track.length;
  const racers = createRacers({
    track,
    createRuntime: () => createTornadoRuntime({ track }),
  });
  t.after(() => racers.dispose());
  racers.reset({ enabled: true });
  const context = { playerState: state, playerRace: race };
  racers.advance(dt, context);
  const { results } = racers.snapshot(context);
  assert.equal(results.playerValid, true);
  assert.equal(results.playerTotalTime, 130);
  assert.equal(
    results.standings.find((row) => row.id === 'player').position,
    1,
  );
});

test('production transfers and offset racing lines use shared Rapier contacts', async (t) => {
  const collisionWorld = createTornadoCollisionWorld({ track });
  t.after(() => collisionWorld.dispose());
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  t.after(() => dynamics.dispose());
  const context = { track, collisionWorld, dynamics };
  await t.test(
    'staged gust and debris hits change real velocity and leave the driving pose intact',
    () => {
      const zones = hazardZones(track);
      const v = sampleVortex(zones[0], 0, 1, 1);
      const spillway = zones.find((zone) => zone.kind === 'debris');
      const low = sampleDebris(spillway, 0, 1).find(
        (piece) => piece.height < 1.44,
      );
      const runtime = createTornadoRuntime(context);
      function step(state) {
        runtime.beginAdvance(state, drive, dt);
        dynamics.step(dt);
        return runtime.finishAdvance(state);
      }
      try {
        for (const [piece, type] of [
          [v, 'tornado-core'],
          [low, 'tornado-debris'],
        ]) {
          const state = {
            ...createVehicleState(),
            distance: piece.distance - 1,
            lateral: piece.lateral,
            speed: 182,
          };
          dynamics.reset();
          runtime.reset({ state });
          const hit = step(state).find((event) => event.type === type);
          assert.ok(hit, type);
          const remaining = state.speed;
          assert.ok(remaining < 180 && remaining > 145);
          if (piece === v) assert.ok(state.lateralSpeed * v.spin < -8);
          assert.ok(!step(state).some((event) => event.type === type));
          assert.ok(Math.abs(state.speed - remaining) < 2);
          for (let i = 0; i < 35; i++) step(state);
          const yaw = runtime.readFrame().visualYaw;
          if (piece === v) assert.ok(Math.abs(yaw) > 2.6);
          else assert.equal(yaw, 0);
          const pose = runtime.pose(1);
          assert.ok(pose.grounded);
          assert.ok(
            pose.quaternion.angleTo(track.sample(state.distance).quaternion) <
              0.7,
          );
        }
        const airborne = {
          ...createVehicleState(),
          distance: v.distance - 1,
          lateral: v.lateral,
          speed: 180,
        };
        dynamics.reset();
        runtime.reset({ state: airborne });
        assert.ok(runtime.jump(airborne));
        for (let i = 0; i < 24; i++) {
          assert.ok(
            !step(airborne).some((event) => event.type.startsWith('tornado-')),
          );
          assert.equal(runtime.readFrame().visualYaw, 0);
        }
      } finally {
        runtime.dispose();
      }
    },
  );

  for (const jump of track.jumps) {
    await t.test(
      jump.id + ' accepts cruise and held boost across the fleet',
      () => {
        cross(context, jump, { shipId: 'bastion', side: 1 });
        cross(context, jump, { shipId: 'kestrel' });
        cross(context, jump, { shipId: 'kestrel', approach: true });
        cross(context, jump, { shipId: 'shrike', boost: true, side: 1 });
        cross(context, jump, { shipId: 'needle', boost: true, side: -1 });
      },
    );
    await t.test(
      jump.id + ' recovers short and wide misses after real contact',
      () => {
        cross(context, jump, { short: true });
        for (const side of [-1, 1]) cross(context, jump, { side, miss: true });
      },
    );
  }

  await t.test(
    'boosted hulls scrape the steel without leaving the road',
    () => {
      // Reproduced escapes on both shoulders. Keep steering into the rail
      // after impact to catch a wing climbing the curb during the roll.
      for (const [shipId, distance, side] of [
        ['shrike', 1407.5, 1],
        ['shrike', 5024.3, -1],
        ['needle', 5630, 1],
        ['needle', 5945, -1],
        ['bastion', 6035, 1],
        ['kestrel', 6500.5, -1],
        ['needle', 9226.1, -1],
      ]) {
        const runtime = createTornadoRuntime(context);
        const state = {
          ...createVehicleState(shipId),
          distance,
          lateral: 19 * side,
          heading: 0.1 * side,
          speed: getVehiclePace(shipId, track.pace).boostSpeed,
        };
        const label = `${shipId} at ${distance} m`;
        const input = { ...drive, steer: -side, boost: true };
        let hit = false;
        try {
          dynamics.reset();
          runtime.reset({ state, seed: 2 });
          for (let tick = 0; tick < 120; tick++) {
            const events = runtime.advance(state, input, dt);
            hit ||= events.some(
              (e) => e.type === 'impact' && e.payload.contactKind === 'rail',
            );
            assert.ok(runtime.pose(1).grounded, label);
            assert.ok(Math.abs(state.lateral) < track.width / 2, label);
            assert.equal(state.resetCount, 0, label);
          }
          assert.ok(hit, label + ' must actually hit the rail');
        } finally {
          runtime.dispose();
        }
      }
    },
  );

  await t.test(
    'rivals can hold both passing lines through the storm inversion',
    () => {
      const { inversion, wall } = track.landmarks;
      for (const lane of [-12, 12]) {
        const runtime = createTornadoRuntime(context);
        const state = {
          ...createVehicleState('needle'),
          distance: inversion - 220,
          speed: 145,
        };
        const options = {
          lane,
          runtime,
          difficulty: 'hard',
          devices: createDevices(track),
        };
        try {
          runtime.reset({ state });
          for (
            let tick = 0;
            tick < 1800 && state.distance < wall + 100;
            tick++
          ) {
            const input = getRacerControl(state, track, options);
            const events = runtime.advance(state, input, dt);
            assert.ok(!events.some((e) => e.type === 'impact'));
            assert.ok(Math.abs(state.lateral) < 19);
          }
          assert.ok(state.distance >= wall + 100);
        } finally {
          runtime.dispose();
        }
      }
    },
  );
});
