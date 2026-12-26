import test from 'node:test';
import assert from 'node:assert/strict';
import createLevel from '../src/levels/colossus/index.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { getRacerControl } from '../src/race/racers.js';
import { VEHICLE_HULL } from '../src/physics/hull.js';
import { landingZoneEnd } from '../src/physics/landing-zone.js';
import { inspectJump, COAST } from './shatterline-inspect.mjs';
import {
  samplePress,
  pressPose,
  sampleCrossfeed,
} from '../src/levels/colossus/mechanics.js';
import { trackChallenge } from '../src/frontend/track-challenge.js';
import { createSurfaceProjector } from '../src/pickups/surface-projector.js';
import { collectRoadSurfaces } from '../src/pickups/device-mount.js';
import { createDevices } from '../src/levels/colossus/devices.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import { getShip } from '../src/ships/catalog.js';
import { createFinishMarker } from '../src/race/finish-marker.js';
import * as T from 'three';
import {
  createColossusPaint,
  housingGeometry,
} from '../src/levels/colossus/track/presentation.js';
import { createIndustrialKit } from '@worldkit/environment/industrial';
const level = createLevel(),
  track = level.createTrack();

test('9–10 km hard circuit closes its surface frame and includes reversing rolls, climbs and steep dives', () => {
  assert.equal(trackChallenge('colossus'), 'Hard');
  assert.equal(track.closed, true);
  assert.ok(
    track.length >= 9000 && track.length <= 10000,
    'keep the whole lap within the agreed 9–10 km limit',
  );
  assert.ok(
    track.sections.every((section) => section.end - section.start < 1200),
    'no multi-kilometre connecting sections',
  );
  for (const lateral of [-30, 0, 30]) {
    const a = track.sampleSurface(0, lateral),
      b = track.sampleSurface(track.length, lateral);
    assert.ok(a.position.distanceTo(b.position) < 1e-6);
    assert.ok(a.quaternion.angleTo(b.quaternion) < 1e-6);
    const before = track.sampleSurface(track.length - 0.1, lateral);
    assert.ok(before.position.distanceTo(a.position) < 0.11);
    assert.ok(before.quaternion.angleTo(a.quaternion) < 0.001);
  }
  let steep = 0,
    climbing = 0;
  for (let s = 0; s < track.length; s += 10) {
    if (track.isGap(s)) continue;
    const f = track.sample(s);
    if (f.tangent.y < -0.5) steep += 10;
    if (f.tangent.y > 0.1) climbing += 10;
  }
  assert.ok(steep > 150, 'retain the steep discharge dive');
  assert.ok(climbing > 1000, 'retain climbing variety within the compact loop');
  for (const roll of track.rolls) {
    const angles = Array.from(
      { length: 31 },
      (_, i) =>
        track.sample(roll.start + ((roll.end - roll.start) * i) / 30).roll *
        Math.sign(roll.peak),
    );
    assert.ok(
      Math.max(...angles) > 1.7 && Math.max(...angles) < 1.93,
      'partial wall roll, not a full rotation',
    );
    assert.ok(
      Math.min(...angles) < -0.5,
      'the roll unwinds into the opposite bank',
    );
  }
  assert.equal(track.jumps.length, 2);
});

test('all hulls cross every transfer at cruise and boost without scripted flight', () => {
  for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
    const pace = getVehiclePace(shipId, track.pace);
    for (const jump of track.jumps)
      for (const speed of [pace.cruiseSpeed, pace.boostSpeed]) {
        const result = inspectJump({
          track,
          jump,
          shipId,
          speed,
          runtime: level.createRuntime({ track, presentation: false }),
        });
        assert.equal(result.outcome, 'landed', JSON.stringify(result));
        // The receiver flows directly into supported road. The hull must
        // still fit the straight deck at touchdown before using that runout.
        assert.ok(result.landingRemainder > VEHICLE_HULL.halfLength);
        assert.ok(landingZoneEnd(track, jump) - result.landedDistance > 100);
        const target = jump.hero ? 2.68 : 1.6;
        assert.ok(
          Math.abs(result.airtime - target) < 0.06,
          'free flight from a level lip',
        );
      }
  }
});

test('slower, offset approaches still reach both steel receivers', () => {
  const { cruiseSpeed } = getVehiclePace('kestrel', track.pace);
  for (const jump of track.jumps)
    for (const side of [-1, 1]) {
      const result = inspectJump({
        track,
        jump,
        speed: 0.7 * cruiseSpeed,
        lateral: side * 10,
        heading: side * 0.005,
        runtime: level.createRuntime({ track, presentation: false }),
      });
      assert.equal(result.outcome, 'landed', JSON.stringify(result));
      assert.ok(
        result.landedDistance > jump.landingStart + VEHICLE_HULL.halfLength,
      );
    }
});

test('a stock ship can take both gates of every pair at cruise and boost', async (t) => {
  const devices = createDevices(track);
  const gates = devices.filter((gate) => gate.type !== 'vector');
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  const runtime = createDeviceRuntime({
    track,
    devices,
    motion: level.createRuntime({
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

  for (const shipId of ['kestrel', 'shrike']) {
    const { cruiseSpeed, boostSpeed } = getVehiclePace(shipId, track.pace);
    const { turn } = getShip(shipId).handling;
    for (let i = 0; i < gates.length; i += 2) {
      const shield = gates[i],
        weapon = gates[i + 1];
      for (const speed of [cruiseSpeed, boostSpeed]) {
        const state = {
          ...createVehicleState(shipId),
          distance: shield.distance - 4,
          lateral: shield.lateral,
          heading: Math.atan2(
            weapon.lateral - shield.lateral,
            weapon.distance - shield.distance,
          ),
          speed,
        };
        dynamics.reset();
        runtime.reset({ state });
        const collected = [];
        for (
          let tick = 0;
          tick < 400 && state.distance < weapon.distance + 7;
          tick++
        ) {
          // Lead the bend by 120 ms while crossing the centre. The last
          // ship lengths hold the turn instead of snapping to the gate.
          const yaw =
            track.sampleSurface(state.distance, state.lateral).curvature *
            state.speed;
          const target =
            Math.atan2(
              weapon.lateral - state.lateral,
              Math.max(68, weapon.distance - state.distance),
            ) +
            0.12 * yaw;
          const steer = T.MathUtils.clamp(
            (-yaw + 7 * (state.heading - target)) / (1.5 * turn),
            -1,
            1,
          );
          runtime.beginAdvance(
            state,
            { throttle: 1, boost: speed === boostSpeed, steer },
            1 / 120,
          );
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
          [shipId, speed, weapon.id].join(' '),
        );
        assert.equal(state.resetCount, 0);
      }
    }
  }
});

test('crossfeed force agrees with tread coverage and leaves a quiet strip', () => {
  for (const belt of track.belts) {
    const distance = (belt.start + belt.end) / 2;
    assert.equal(sampleCrossfeed(track, distance, -belt.side * 20, 2), null);
    const sample = sampleCrossfeed(track, distance, belt.side * 12, 2);
    assert.ok(sample.lateralAcceleration * belt.side > 15);
    assert.equal(sample.grip, 0.58);
    assert.deepEqual(
      sampleCrossfeed(track, distance + track.length, belt.side * 12, 2),
      sample,
    );
  }
});

test('flat work-bed edges support the hull through both reversing rolls', async () => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  try {
    for (const roll of track.rolls)
      for (const lateral of [-23, 23]) {
        dynamics.reset();
        const runtime = level.createRuntime({
          track,
          collisionWorld,
          dynamics,
          presentation: false,
        });
        const state = {
          ...createVehicleState('kestrel'),
          distance: roll.start - 20,
          speed: 115,
          lateral,
        };
        runtime.reset({ state });
        let airTicks = 0;
        for (
          let tick = 0;
          tick < 120 * 25 && state.distance < roll.end + 40;
          tick++
        ) {
          const input = getRacerControl(state, track, {
            runtime,
            devices: [],
            difficulty: 'medium',
            pace: 1,
          });
          runtime.advance(state, input, 1 / 120);
          if (runtime.pose(1)?.grounded === false) airTicks++;
        }
        assert.ok(
          state.distance >= roll.end + 40,
          roll.id + ' traversal: ' + JSON.stringify(state),
        );
        assert.ok(
          airTicks < 4,
          roll.id +
            ' shoulder ' +
            lateral +
            ' must stay supported; airborne ticks: ' +
            airTicks,
        );
        runtime.dispose();
      }
  } finally {
    dynamics.dispose();
    collisionWorld.dispose();
  }
});

test('press shoe physically blocks its die while the other half is traversable; clock replays', async () => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  try {
    const press = track.presses[0];
    assert.ok(samplePress(4 - press.phaseOffset, press).bottom < 1);
    const results = [];
    for (const lateral of [press.lateral, -press.lateral]) {
      dynamics.reset();
      const runtime = level.createRuntime({
        track,
        collisionWorld,
        dynamics,
        presentation: false,
      });
      const state = {
        ...createVehicleState(),
        distance: press.distance - 55,
        speed: 90,
        lateral,
        time: 3.5 - press.phaseOffset,
      };
      runtime.reset({ state });
      let contacts = 0;
      for (let i = 0; i < 120; i++) {
        const events = runtime.advance(
          state,
          { ...COAST, throttle: 1 },
          1 / 120,
        );
        contacts += events.filter((e) => e.type === 'impact').length;
      }
      results.push({ distance: state.distance, contacts });
      const saved = {
        world: dynamics.snapshot(),
        motion: runtime.snapshot(),
        state: { ...state },
      };
      for (let i = 0; i < 20; i++) runtime.advance(state, COAST, 1 / 120);
      const expected = { ...state };
      runtime.restore(saved.motion);
      dynamics.restore(saved.world);
      Object.assign(state, saved.state);
      for (let i = 0; i < 20; i++) runtime.advance(state, COAST, 1 / 120);
      assert.deepEqual(
        state,
        expected,
        'machine and ship restore to the same trajectory',
      );
      runtime.dispose();
    }
    assert.ok(results[0].contacts > 0, JSON.stringify(results));
    assert.ok(
      results[1].distance > results[0].distance + 20,
      JSON.stringify(results),
    );
    const pose = pressPose(track, press, 4 - press.phaseOffset);
    assert.ok(
      pose.position.distanceTo(track.sample(press.distance).position) < 30,
    );
  } finally {
    dynamics.dispose();
    collisionWorld.dispose();
  }
});

test('boosted roll entries keep every hull supported near both shoulders', async () => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  try {
    for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
      const speed = getVehiclePace(shipId, track.pace).boostSpeed;
      for (const roll of track.rolls)
        for (const lateral of [-29, 29]) {
          dynamics.reset();
          const runtime = level.createRuntime({
            track,
            collisionWorld,
            dynamics,
            presentation: false,
          });
          const state = {
            ...createVehicleState(shipId),
            distance: roll.start - 60,
            speed,
            lateral,
          };
          runtime.reset({ state });
          for (
            let tick = 0;
            tick < 600 && state.distance < roll.start + 160;
            tick++
          ) {
            const input = getRacerControl(state, track, {
              lane: lateral,
              runtime,
              devices: [],
              difficulty: 'hard',
            });
            runtime.advance(
              state,
              { ...input, throttle: 1, brake: 0, boost: true },
              1 / 120,
            );
            assert.notEqual(
              runtime.pose(1)?.grounded,
              false,
              shipId + ' ' + roll.id + ' shoulder ' + lateral,
            );
            assert.ok(
              state.speed < speed * 1.4,
              'edge contact must not create a speed spike',
            );
          }
          assert.ok(state.distance >= roll.start + 160);
          runtime.dispose();
        }
    }
  } finally {
    dynamics.dispose();
    collisionWorld.dispose();
  }
});

test('production contact carries the ship across the lap seam without a snap or recovery', async () => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  try {
    for (const lateral of [-23, 0, 23]) {
      dynamics.reset();
      const runtime = level.createRuntime({
        track,
        collisionWorld,
        dynamics,
        presentation: false,
      });
      const state = {
        ...createVehicleState(),
        distance: track.length - 80,
        speed: 130,
        lateral,
      };
      runtime.reset({ state });
      for (let i = 0; i < 240 && state.distance < track.length + 40; i++) {
        runtime.advance(state, { ...COAST, throttle: 1 }, 1 / 120);
        assert.notEqual(runtime.pose(1)?.grounded, false);
        assert.notEqual(runtime.pose(1)?.recovering, true);
      }
      assert.ok(state.distance >= track.length + 40);
      runtime.dispose();
    }
  } finally {
    dynamics.dispose();
    collisionWorld.dispose();
  }
});

test('counterweight ropes stay attached to their sheaves and moving clevises, including reduced motion', () => {
  const environment = level.createEnvironment({ track });
  const blocks = [],
    ropes = [];
  environment.group.traverse((object) => {
    if (object.name === 'Climb / travelling counterweight') blocks.push(object);
    if (object.name === 'Climb / tensioned lifting rope') ropes.push(object);
  });
  const sample = (time, reducedMotion) => {
    environment.update({ time, settings: { reducedMotion } });
    environment.group.updateMatrixWorld(true);
    return ropes.map((rope, i) => {
      const top = new T.Vector3(0, 0.5, 0).applyMatrix4(rope.matrixWorld),
        bottom = new T.Vector3(0, -0.5, 0).applyMatrix4(rope.matrixWorld),
        clevis = new T.Vector3(i % 2 ? 8 : -8, 28, -12).applyMatrix4(
          blocks[Math.floor(i / 2)].matrixWorld,
        );
      assert.ok(
        bottom.distanceTo(clevis) < 1e-6,
        'rope terminates at the moving clevis',
      );
      assert.ok(top.y > bottom.y, 'rope stays in tension below its sheave');
      return { top, bottom };
    });
  };
  try {
    assert.ok(blocks.length > 0);
    assert.equal(ropes.length, blocks.length * 2);
    const initial = sample(0, false),
      moved = sample(12, false);
    assert.ok(moved.some((p, i) => p.bottom.distanceTo(initial[i].bottom) > 1));
    for (let i = 0; i < ropes.length; i++)
      assert.ok(moved[i].top.distanceTo(initial[i].top) < 1e-6);
    const still = sample(12, true),
      later = sample(45, true);
    for (let i = 0; i < ropes.length; i++)
      assert.ok(still[i].bottom.distanceTo(later[i].bottom) < 1e-6);
  } finally {
    environment.dispose();
  }
});

test('industrial assemblies share owned resources and dispose once', () => {
  const kit = createIndustrialKit();
  const a = kit.createAssembly('pressFrame'),
    b = kit.createAssembly('pressFrame');
  assert.equal(a.children[0].geometry, b.children[0].geometry);
  let releases = 0;
  a.children[0].geometry.addEventListener('dispose', () => releases++);
  assert.equal(a.children[0].geometry.isBufferGeometry, true);
  kit.dispose();
  kit.dispose();
  assert.equal(releases, 1);
});

test('pickup footprints and finish paint conform to the flat banked work bed', () => {
  const road = level.createRoad({ track });
  const projector = createSurfaceProjector(
    track,
    collectRoadSurfaces(road.group),
  );
  const paint = createFinishMarker(track);
  try {
    for (const device of createDevices(track)) {
      const { distance: s, lateral: x, width: w, length: l } = device;
      const footprint = [
        [x - w / 2, s - l / 2],
        [x + w / 2, s - l / 2],
        [x + w / 2, s + l / 2],
        [x - w / 2, s + l / 2],
      ];
      const g = projector.geometry([footprint], 0.1),
        p = g.attributes.position,
        c = g.attributes.roadCoord;
      assert.ok(p.count > 0, device.id);
      for (let i = 0; i < p.count; i++) {
        const at = new T.Vector3().fromBufferAttribute(p, i);
        const base = projector.sample(c.getY(i), c.getX(i));
        assert.ok(
          at.distanceTo(base) < 0.105,
          device.id +
            ' must follow the steel rather than floating above its rim',
        );
      }
      g.dispose();
    }
    const positions = paint.group.children[0].geometry.attributes.position;
    const f = track.sample(0),
      xs = Array.from({ length: positions.count }, (_, i) =>
        new T.Vector3()
          .fromBufferAttribute(positions, i)
          .sub(f.position)
          .dot(f.right),
      );
    assert.ok(
      Math.min(...xs) < -34 && Math.max(...xs) > 34,
      'checker spans the flat working bed',
    );
    for (let d = 0; d < track.length; d += 25)
      assert.equal(
        track.profileAt(d).depth,
        0,
        'ordinary and banked beds remain flat across their width',
      );
  } finally {
    paint.dispose();
    projector.dispose();
    road.dispose();
  }
});

test('ejectors physically throw every hull through the discharge edge, then lift for a safe return', async () => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  try {
    for (const e of track.ejectors)
      for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
        dynamics.reset();
        const runtime = level.createRuntime({
          track,
          collisionWorld,
          dynamics,
          presentation: false,
        });
        const state = {
          ...createVehicleState(shipId),
          distance: e.distance,
          time: 13.4 - e.phaseOffset,
        };
        runtime.reset({ state });
        const events = [];
        for (let i = 0; i < 120 * 6; i++)
          events.push(...runtime.advance(state, { throttle: 0 }, 1 / 120));
        assert.equal(
          events.filter((e) => e.type === 'road-departure').length,
          1,
          shipId + ' ' + e.id + ' only the outgoing stroke ejects',
        );
        assert.equal(
          events.filter((e) => e.type === 'road-recovery').length,
          1,
        );
        assert.ok(events.some((e) => e.type === 'impact'));
        runtime.dispose();
        dynamics.reset();
        const pass = level.createRuntime({
          track,
          collisionWorld,
          dynamics,
          presentation: false,
        });
        const safe = {
          ...createVehicleState(shipId),
          distance: e.distance - 70,
          speed: 120,
          time: 7 - e.phaseOffset,
        };
        pass.reset({ state: safe });
        for (let i = 0; i < 120 && safe.distance < e.distance + 60; i++) {
          const events = pass.advance(safe, { throttle: 1 }, 1 / 120);
          assert.ok(
            !events.some(
              (e) => e.type === 'road-departure' || e.type === 'impact',
            ),
            shipId + ' quiet window',
          );
        }
        assert.ok(safe.distance > e.distance + 40);
        pass.dispose();
      }
  } finally {
    dynamics.dispose();
    collisionWorld.dispose();
  }
});

test('belt and hazard paint conforms to rendered triangles across banked surfaces', () => {
  const road = level.createRoad({ track });
  road.group.updateMatrixWorld(true);
  const projector = createSurfaceProjector(
    track,
    collectRoadSurfaces(road.group),
  );
  const paint = createColossusPaint(track);
  try {
    for (const belt of track.belts) {
      const g = paint.rectangle(belt.start, belt.end, {
        min: -35,
        max: 35,
        lift: 0.05,
      });
      const p = g.attributes.position,
        c = g.attributes.roadCoord;
      assert.ok(p.count > 0);
      for (let i = 0; i < p.count; i++) {
        const position = new T.Vector3().fromBufferAttribute(p, i);
        assert.ok(
          position.distanceTo(projector.sample(c.getX(i), c.getY(i))) < 0.055,
          'paint must not cross or float above steel',
        );
      }
      g.dispose();
    }
  } finally {
    paint.dispose();
    projector.dispose();
    road.dispose();
  }
});

test('fast press strikes give real impact feedback without a magnetic-constraint velocity explosion', async () => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  try {
    for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
      dynamics.reset();
      const runtime = level.createRuntime({
        track,
        collisionWorld,
        dynamics,
        presentation: false,
      });
      const state = {
        ...createVehicleState(shipId),
        ...track.scenarios['press-impact'],
      };
      runtime.reset({ state });
      const events = [];
      let maximum = 0;
      for (let i = 0; i < 360; i++) {
        const before = state.distance;
        events.push(
          ...runtime.advance(state, { ...COAST, throttle: 1 }, 1 / 120),
        );
        maximum = Math.max(
          maximum,
          Math.abs(state.speed),
          Math.abs(state.lateralSpeed),
        );
        assert.ok(
          Math.abs(state.distance - before) < 5,
          'one tick must not teleport the racer',
        );
      }
      assert.ok(
        events.some((e) => e.type === 'impact' && e.payload.severity > 0.5),
        'deliberate strike produces real contact feedback',
      );
      assert.ok(
        maximum < 260,
        shipId + ' bounded post-impact motion ' + maximum,
      );
      runtime.dispose();
    }
  } finally {
    dynamics.dispose();
    collisionWorld.dispose();
  }
});

test('closed machine housings expose outward faces on the sides and end caps', () => {
  const straight = {
    sample: (s) => ({
      position: new T.Vector3(0, 0, s),
      right: new T.Vector3(1, 0, 0),
      up: new T.Vector3(0, 1, 0),
    }),
  };
  const g = housingGeometry(straight, 0, 20, [
    [-2, -3],
    [2, -3],
    [2, 3],
    [-2, 3],
  ]);
  const p = g.attributes.position,
    n = g.attributes.normal,
    center = new T.Vector3(0, 0, 10);
  for (let i = 0; i < p.count; i++)
    assert.ok(
      new T.Vector3()
        .fromBufferAttribute(p, i)
        .sub(center)
        .dot(new T.Vector3().fromBufferAttribute(n, i)) > 0,
      'machined exterior must face outward',
    );
  g.dispose();
});

test('the intake beams seat behind the cast frame at both ends of the finish bay', (t) => {
  const parts = [];
  const material = new T.MeshBasicMaterial();
  const owner = createLevel({ shape: true }).createEnvironment({
    track,
    collisionOnly: true,
    collectSolid({ name, geometry }) {
      if (
        name === 'Factory / tapered cast bearing cheek' ||
        name === 'Factory / connected mezzanine'
      ) {
        const part = new T.Mesh(geometry, material);
        part.name = name;
        parts.push(part);
      }
    },
  });
  t.after(() => {
    material.dispose();
    owner.dispose();
  });
  // Probe the web where the steel and cast silhouettes overlap in elevation.
  for (const [distance, end] of [
    [28, 1],
    [182, -1],
  ]) {
    const { position, tangent } = track.sample(distance);
    const forward = tangent.clone().setY(0).normalize();
    const right = new T.Vector3(0, 1, 0).cross(forward);
    // The pilot-left side now opens directly onto the excavator.
    const origin = position.clone().addScaledVector(right, -128);
    origin.y += 34;
    const inward = forward.clone().multiplyScalar(end);
    origin.addScaledVector(inward, -4);
    const ray = new T.Raycaster(origin, inward, 0, 12);
    const [frame, beam] = ray.intersectObjects(parts, false);
    assert.equal(frame.object.name, 'Factory / tapered cast bearing cheek');
    assert.equal(beam.object.name, 'Factory / connected mezzanine');
    assert.ok(beam.distance - frame.distance > 0.5);
  }
});

test('cruise and boosted flight corridors clear the decorative factory solids', async () => {
  const shapeLevel = createLevel({ shape: true }),
    environment = shapeLevel.createEnvironment({ track });
  try {
    await environment.ready;
    environment.update({ time: 0 });
    environment.group.updateMatrixWorld(true);
    const ray = new T.Raycaster();
    for (const jump of track.jumps)
      for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
        const pace = getVehiclePace(shipId, track.pace);
        for (const speed of [pace.cruiseSpeed, pace.boostSpeed]) {
          const result = inspectJump({
            track,
            jump,
            shipId,
            speed,
            retainTrace: true,
            runtime: level.createRuntime({ track, presentation: false }),
          });
          for (let i = 6; i < result.trace.length; i += 6) {
            const a = new T.Vector3().fromArray(result.trace[i - 6].position),
              b = new T.Vector3().fromArray(result.trace[i].position),
              delta = b.clone().sub(a),
              right = new T.Vector3(0, 1, 0).cross(delta).normalize();
            for (const [lateral, vertical] of [
              [0, 0],
              [-2.5, 0],
              [2.5, 0],
              [0, 1.5],
              [0, -1.5],
            ]) {
              const origin = a.clone().addScaledVector(right, lateral);
              origin.y += vertical;
              ray.set(origin, delta.clone().normalize());
              ray.far = delta.length();
              const hit = ray.intersectObjects(
                environment.group.children,
                true,
              )[0];
              assert.ok(
                !hit,
                `${jump.id}/${shipId}/${speed} intersects ${hit?.object.name} at ${hit?.point.toArray()}`,
              );
            }
          }
        }
      }
  } finally {
    environment.dispose();
  }
});
