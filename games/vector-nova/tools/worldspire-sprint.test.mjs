import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import createLevel from '../src/levels/worldspire/index.js';
import { inspectJump, COAST } from './shatterline-inspect.mjs';
import { getVehiclePace, createVehicleState } from '../src/physics/index.js';
import { withMagneticBoundaries } from '../src/physics/magnetic-boundaries.js';
import { createCollisionWorld } from '../src/physics/collision-world.js';
import { vehicleHandling } from '../src/ships/catalog.js';
import { sprintRunoutControl } from '../src/race/course.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import { createCameraRig } from '../src/camera/index.js';
import {
  PerspectiveCamera,
  Object3D,
  Box3,
  Ray,
  Vector3,
  MathUtils,
} from 'three';
import { COLLISION_HULLS } from '../src/ships/collision-hulls.js';

const level = createLevel(),
  track = level.createTrack();
let solids, dynamics;
async function world() {
  solids ??= level.createCollisionWorld({ track });
  dynamics ??= await level.createDynamics({
    track,
    collisionWorld: withMagneticBoundaries(track, solids),
  });
  return { track, dynamics, collisionWorld: solids, presentation: false };
}
after(() => {
  dynamics?.dispose();
  solids?.dispose();
});

const transfers = {
  'crown-break': [760, 533, 5.4],
  'heart-chasm': [860, 993, 6.3],
  'echo-chasm': [660, 836, 5.1],
  'root-gate': [1000, 1017, 6.8],
};
test('one continuous crown-to-root sprint, measured to the finish line', () => {
  assert.equal(track.closed, false);
  assert.equal(track.width, 54);
  assert.equal(track.finishDistance, 25600);
  assert.equal(track.length - track.finishDistance, 900);
  assert.equal(track.pace.cruiseScale, 2);
  assert.equal(track.pace.boostScale, 2);
  const end = track.sample(track.finishDistance);
  assert.ok(
    Math.abs(track.sample(0).position.y - end.position.y - 11200) < 0.02,
  );
  assert.ok(
    Math.abs(track.sample(track.length).position.y - end.position.y) < 0.01,
  );
  assert.ok(end.tangent.dot(track.sample(track.length).tangent) > 0.99999);
  assert.equal(track.interiors.length, 2);
  let steepest = 0,
    reversals = 0,
    last = 0,
    side = 0,
    plunge = 0;
  for (let s = 0; s < track.finishDistance; s += 5) {
    if (track.isGap(s)) continue;
    const f = track.sample(s),
      degrees = (Math.asin(-f.tangent.y) * 180) / Math.PI;
    assert.ok(degrees >= -0.001, 'no uphill reset');
    steepest = Math.max(degrees, steepest);
    if (degrees > 81) {
      plunge += 5;
      side += Math.abs(f.curvature) * 5;
    }
    if (Math.abs(f.curvature) > 0.0008) {
      if (last * f.curvature < 0) reversals++;
      last = f.curvature;
    }
    assert.ok(Math.abs(f.curvature) < 0.006);
  }
  assert.ok(steepest > 81.9 && steepest < 82.1);
  assert.ok(plunge >= 400 && side > 0.1, 'shaft requires steering');
  assert.ok(reversals >= 16);
  assert.ok(track.sample(12700).up.y < -0.35);
  assert.ok(track.sample(19000).up.y < 0);
});

test('the four open gaps have their own downhill attitudes and settling shelves', () => {
  assert.deepEqual(
    track.jumps.map((j) => j.id),
    Object.keys(transfers),
  );
  for (const [i, j] of track.jumps.entries()) {
    const [gap, drop] = transfers[j.id];
    const a = track.sample(j.takeoff).position,
      b = track.sample(j.landingStart).position;
    assert.ok(Math.abs(gap - Math.hypot(b.x - a.x, b.z - a.z)) < 0.01);
    assert.ok(Math.abs(drop - (a.y - b.y)) < 0.01);
    assert.equal(track.surfaceCoverage((j.takeoff + j.landingStart) / 2), 0);
    assert.equal(track.surfaceCoverage(j.recovery), 1);
    assert.ok(j.landingEnd - j.landingStart > 1100);
    assert.ok(track.sample(j.landingEnd).position.y < b.y);
    assert.ok(
      (track.jumps[i + 1]?.takeoff ?? track.finishDistance) - j.landingEnd >
        1800,
    );
  }
});

test('every stock hull reaches every shelf at cruise and boost', () => {
  for (const shipId of ['kestrel', 'bastion', 'shrike', 'needle']) {
    const pace = getVehiclePace(shipId, track.pace);
    for (const jump of track.jumps)
      for (const boost of [false, true]) {
        const result = inspectJump({
          track,
          jump,
          shipId,
          speed: boost ? pace.boostSpeed : pace.cruiseSpeed,
          input: boost ? { ...COAST, throttle: 1, boost } : COAST,
          runtime: level.createRuntime({ track, presentation: false }),
        });
        assert.equal(result.outcome, 'landed', shipId + '/' + jump.id);
        assert.ok(result.landingRemainder > 450);
      }
  }
});

test('native contact times, diagonal lines, slow offsets and fully upgraded Needle', async (t) => {
  const context = await world();
  const powered = { ...COAST, throttle: 1, boost: true };
  const needle = {
    shipId: 'needle',
    enhancements: { speed: 3, acceleration: 3, boost: 3 },
  };
  for (const jump of track.jumps) {
    function fly(speed, boost = false, lateral = 0, shipId = 'kestrel') {
      dynamics.reset();
      const runtime = level.createRuntime({
        ...context,
        playtest: { automaticRecovery: false },
      });
      const result = inspectJump({
        track,
        jump,
        speed,
        lateral,
        heading: lateral * 0.0005,
        shipId,
        input: boost ? powered : COAST,
        runtime,
      });
      assert.equal(
        result.outcome,
        'landed',
        jump.id + '/' + speed + '/' + lateral,
      );
      assert.ok(
        result.landingRemainder > 300,
        jump.id + ' room ' + result.landingRemainder,
      );
      return result;
    }
    const coast = fly(224),
      fast = fly(314, true);
    assert.ok(
      Math.abs(coast.airtime - transfers[jump.id][2]) < 0.06,
      jump.id + ' ' + coast.airtime,
    );
    if (['heart-chasm', 'root-gate'].includes(jump.id)) {
      assert.ok(coast.state.lateral * fast.state.lateral < 0);
      assert.ok(Math.abs(coast.state.lateral - fast.state.lateral) > 8);
    }
    for (const sign of [-1, 1]) {
      fly(150, false, sign * 9);
      fly(314, true, sign * 9);
    }
    const speed = getVehiclePace(
      'needle',
      track.pace,
      vehicleHandling(needle),
    ).boostSpeed;
    // The stock inspector has no upgrade slots. Use the real upgraded state
    // so air thrust, boost endurance and post-contact drag all participate.
    dynamics.reset();
    const state = {
      ...createVehicleState('needle'),
      ...needle,
      speed,
      distance: jump.takeoff - 0.1,
    };
    const runtime = level.createRuntime({
      ...context,
      playtest: { automaticRecovery: false },
    });
    try {
      runtime.reset({ state });
      let distance = null;
      for (let i = 0; i < 1080; i++) {
        const events = runtime.advance(state, powered, 1 / 120);
        if (
          events.some(
            (e) => e.type === 'jump-transfer' && e.payload.outcome === 'landed',
          )
        ) {
          distance = state.distance;
          break;
        }
      }
      assert.ok(
        distance !== null && jump.landingEnd - distance > 300,
        jump.id + ' upgraded ' + (jump.landingEnd - distance),
      );
      for (let tick = 0; tick < 60; tick++) {
        runtime.advance(state, { ...COAST, throttle: 1 }, 1 / 120);
        assert.ok(runtime.pose(1).grounded);
      }
      t.diagnostic(
        JSON.stringify({
          id: jump.id,
          air: coast.airtime,
          contact: coast.landedDistance,
          lanes: [coast.state.lateral, fast.state.lateral],
          boostRoom: fast.landingRemainder,
          upgradedRoom: jump.landingEnd - distance,
        }),
      );
    } finally {
      runtime.dispose();
    }
  }
});

test('full-speed Needle brakes on supported runout even with Speed III', async (t) => {
  const motion = level.createRuntime(await world());
  t.after(() => motion.dispose());
  for (const speed of [0, 3]) {
    const state = {
      ...createVehicleState('needle'),
      distance: track.finishDistance,
      enhancements: { speed },
    };
    state.speed = getVehiclePace(
      'needle',
      track.pace,
      vehicleHandling(state),
    ).boostSpeed;
    dynamics.reset();
    motion.reset({ state });
    for (let i = 0; i < 1200 && state.speed > 0.05; i++) {
      motion.advance(state, sprintRunoutControl(track, state), 1 / 120);
      assert.ok(motion.pose(1).grounded);
      assert.ok(track.length - state.distance > 18);
    }
    assert.ok(state.speed <= 0.05);
    t.diagnostic(
      'Speed ' +
        speed +
        ' stopped with ' +
        (track.length - state.distance).toFixed(1) +
        ' m remaining',
    );
  }
});

test('both shoulders and both production cameras clear spire, portals and supports', async (t) => {
  await world();
  const scenery = createCollisionWorld({
    id: 'spire-clearance',
    version: 1,
    geometryId: track.geometryVersion,
    triangles: solids.triangles.filter((tr) => tr.kind === 'structure'),
  });
  t.after(() => scenery.dispose());
  assert.ok(scenery.triangles.length > 1000);
  const hull = COLLISION_HULLS.kestrel.bounds;
  const subject = new Object3D();
  const state = { ...createVehicleState('kestrel'), speed: 314 };
  const views = ['chase', 'cockpit'].map((mode) => {
    const camera = new PerspectiveCamera(68, 16 / 9, 0.2, 22000);
    const rig = createCameraRig(
      camera,
      level.camera,
      new Box3(new Vector3(...hull.min), new Vector3(...hull.max)),
    );
    return { rig, camera, mode };
  });
  for (let s = 0; s < track.length; s += 5) {
    if (track.isGap(s)) {
      for (const view of views) view.rig.reset();
      continue;
    }
    const f = track.sample(s);
    const check = (position, quaternion, label) => {
      const pose = { position, quaternion };
      const hit = scenery.sweepHull(pose, {
        ...pose,
        position: position.clone().addScaledVector(f.tangent, 0.1),
      });
      assert.equal(hit, null, s + '/' + label + ' hits ' + hit?.shape?.id);
    };
    for (const offset of [-24, 0, 24])
      check(
        f.position
          .clone()
          .addScaledVector(f.up, 0.8)
          .addScaledVector(f.right, offset),
        f.quaternion,
        offset,
      );
    state.distance = s;
    subject.position.copy(f.position).addScaledVector(f.up, 0.8);
    subject.quaternion.copy(f.quaternion);
    subject.updateMatrixWorld(true);
    for (const { mode, rig, camera } of views) {
      rig.update(track, state, 5 / state.speed, {
        subject,
        mode,
        roadFrame: f,
      });
      check(camera.position, camera.quaternion, mode);
    }
  }
});

test('chase and cockpit clear all four transfers at cruise and sustained boost', async (t) => {
  const context = await world();
  const scenery = createCollisionWorld({
    id: 'flight-clearance',
    version: 1,
    geometryId: track.geometryVersion,
    triangles: solids.triangles.filter((tr) => tr.kind === 'structure'),
  });
  t.after(() => scenery.dispose());
  const hull = COLLISION_HULLS.kestrel.bounds;
  const bounds = new Box3(new Vector3(...hull.min), new Vector3(...hull.max));
  const subject = new Object3D();
  for (const jump of track.jumps)
    for (const boost of [false, true]) {
      const views = ['chase', 'cockpit'].map((mode) => {
        const camera = new PerspectiveCamera(68, 16 / 9, 0.2, 22000);
        return {
          mode,
          camera,
          rig: createCameraRig(camera, level.camera, bounds),
        };
      });
      dynamics.reset();
      const state = {
        ...createVehicleState(),
        speed: boost ? 314 : 224,
        distance: jump.takeoff - 90,
      };
      const motion = level.createRuntime(context);
      motion.reset({ state });
      try {
        let transfer;
        for (let tick = 0; tick < 1100; tick++) {
          const events = motion.advance(
            state,
            boost ? { ...COAST, throttle: 1, boost } : COAST,
            1 / 120,
          );
          if (
            events.some(
              (e) =>
                e.type === 'jump-transfer' && e.payload.outcome === 'landed',
            )
          )
            transfer = tick;
          if (transfer && tick > transfer + 120) break;
          if (tick % 2) continue;
          const pose = motion.pose(1);
          subject.position.copy(pose.position);
          subject.quaternion.copy(pose.quaternion);
          subject.updateMatrixWorld(true);
          for (const view of views) {
            const { camera, mode, rig } = view;
            rig.update(track, state, 1 / 60, {
              subject,
              mode,
              worldPose: pose,
            });
            camera.updateMatrixWorld();
            const current = {
              position: camera.position.clone(),
              quaternion: camera.quaternion.clone(),
            };
            if (view.previous) {
              const hit = scenery.sweepHull(view.previous, current);
              assert.equal(
                hit,
                null,
                jump.id + ' ' + mode + ' ' + hit?.shape?.id,
              );
              if (mode === 'chase')
                assert.ok(
                  current.quaternion.angleTo(view.previous.quaternion) < 0.25,
                  jump.id + ' chase snap ' + tick,
                );
            }
            if (mode === 'chase') {
              const p = pose.position.clone().project(camera);
              assert.ok(
                Math.abs(p.y) < 0.91 &&
                  Math.abs(p.x) < 0.91 &&
                  Math.abs(p.z) < 1,
                jump.id + ' clipped ' + tick,
              );
            }
            view.previous = current;
          }
        }
        assert.ok(transfer && motion.pose(1).grounded, jump.id);
      } finally {
        motion.dispose();
      }
    }
});

test('a stock Kestrel can cross to each paired weapon at cruise and boost', async (t) => {
  const devices = level.racing.createDevices(track);
  const gates = devices.filter((d) => d.type !== 'vector');
  const runtime = createDeviceRuntime({
    track,
    devices,
    motion: level.createRuntime(await world()),
  });
  t.after(() => runtime.dispose());
  for (let i = 0; i < gates.length; i += 2) {
    const a = gates[i],
      b = gates[i + 1];
    assert.equal(a.type, 'aegis');
    assert.equal(a.lateral, -b.lateral);
    for (const boost of [false, true]) {
      const state = {
        ...createVehicleState(),
        distance: a.distance - 5,
        lateral: a.lateral,
        speed: boost ? 314 : 224,
      };
      dynamics.reset();
      runtime.reset({ state });
      const hits = [];
      for (
        let tick = 0;
        tick < 360 && state.distance < b.distance + 10;
        tick++
      ) {
        const f = track.sample(state.distance);
        const aim =
          (b.lateral - state.lateral) /
          Math.max(70, b.distance - state.distance);
        const target = aim + f.curvature * state.speed * 0.105;
        const steer = MathUtils.clamp(
          -(f.curvature * state.speed + (target - state.heading) * 7) / 1.5,
          -1,
          1,
        );
        runtime.beginAdvance(state, { throttle: 1, boost, steer }, 1 / 120);
        dynamics.step(1 / 120);
        for (const e of runtime.finishAdvance(state)) {
          assert.notEqual(e.type, 'impact', b.id);
          if (e.type === 'pickup-activate') hits.push(e.payload.deviceId);
        }
      }
      assert.deepEqual(hits, [a.id, b.id], b.id + '/' + boost);
    }
  }
});

test('an airborne checkpoint replays the same oblique catch and supported exit', () => {
  const jump = track.jumps[1];
  const motion = level.createRuntime({ track, presentation: false });
  try {
    const state = {
      ...createVehicleState(),
      speed: 224,
      lateral: -3,
      distance: jump.takeoff - 0.1,
    };
    motion.reset({ state, seed: 19 });
    for (let i = 0; i < 312; i++) motion.advance(state, COAST, 1 / 120);
    const checkpoint = structuredClone(motion.snapshot()),
      pilot = structuredClone(state);
    assert.equal(checkpoint.mode, 'flight');
    function finishFlight(copy) {
      const events = [];
      for (let i = 0; i < 540; i++)
        events.push(...motion.advance(copy, COAST, 1 / 120));
      assert.ok(
        events.some(
          (e) => e.type === 'jump-transfer' && e.payload.outcome === 'landed',
        ),
      );
      assert.ok(motion.pose(1).grounded);
      return { copy, events, physics: motion.snapshot() };
    }
    const first = finishFlight(state);
    motion.restore(checkpoint);
    assert.deepEqual(finishFlight(pilot), first);
  } finally {
    motion.dispose();
  }
});

test('ordinary racing recovers a missed Root Gate once on the marked shelf', async (t) => {
  const motion = level.createRuntime(await world());
  t.after(() => motion.dispose());
  const jump = track.jumps.at(-1);
  dynamics.reset();
  const state = {
    ...createVehicleState(),
    speed: 314,
    distance: jump.takeoff - 0.1,
    lateral: 16,
    heading: 0.08,
  };
  motion.reset({ state });
  const events = [];
  for (let i = 0; i < 1500; i++) {
    const tick = motion.advance(
      state,
      { ...COAST, throttle: 1, steer: -1 },
      1 / 120,
    );
    events.push(...tick);
    if (tick.some((e) => e.type === 'jump-transfer')) break;
  }
  assert.equal(events.filter((e) => e.type === 'jump-miss').length, 1);
  assert.equal(
    events.find((e) => e.type === 'jump-transfer')?.payload.outcome,
    'recovered',
  );
  assert.ok(Math.abs(state.distance - jump.recovery) < 1);
  assert.ok(motion.pose(1).grounded);
});

test('the inner shaft line is shorter while the outside reveals the exit earlier', async () => {
  await world();
  function offsetLength(lane) {
    let previous,
      total = 0;
    for (let s = 11400; s <= 13150; s++) {
      const f = track.sample(s);
      const p = f.position
        .addScaledVector(f.right, lane)
        .addScaledVector(f.up, 0.76);
      if (previous) total += p.distanceTo(previous);
      previous = p;
    }
    return total;
  }

  const inside = 16,
    outside = -16;
  assert.ok(offsetLength(outside) - offsetLength(inside) > 10);
  const exit = track.sample(12300);
  const target = exit.position.addScaledVector(exit.up, 1.4);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    hit = new Vector3();

  function obscured(frame, lane, height) {
    const eye = frame.position
      .clone()
      .addScaledVector(frame.right, lane)
      .addScaledVector(frame.up, height);
    const ray = new Ray(eye, target.clone().sub(eye).normalize());
    const limit = eye.distanceToSquared(target);
    const box = new Box3().setFromPoints([eye, target]);
    return solids.queryAuthoredTriangles(box).some(({ points }) => {
      a.fromArray(points[0]);
      b.fromArray(points[1]);
      c.fromArray(points[2]);
      return (
        ray.intersectTriangle(a, b, c, false, hit) &&
        eye.distanceToSquared(hit) < limit
      );
    });
  }

  for (const s of [11750, 11800, 11850]) {
    const f = track.sample(s);
    for (const h of [2, 8]) {
      assert.equal(obscured(f, outside, h), false);
      assert.equal(obscured(f, inside, h), true);
    }
  }
});
