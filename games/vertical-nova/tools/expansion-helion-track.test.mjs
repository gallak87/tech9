import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createHelionTrack,
  buildHelionRoad,
} from '../src/levels/helion/track/index.js';
import { helionVisibility } from '../src/levels/helion/track/visibility.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../src/core/simulation.js';
import createLevel from '../src/levels/helion/index.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { vehicleHandling } from '../src/ships/catalog.js';
import { framePoint } from '../src/track/frames.js';

const track = createHelionTrack();

test('Helion has continuous 56 m roads over an 11.8 km loop with 960 m of relief', () => {
  assert.equal(track.length, 11800);
  assert.equal(track.width, 56);
  let minY = Infinity;
  let maxY = -Infinity;
  let measured = 0;
  let steep = 0;
  for (let s = 0; s < track.length; s += 1) {
    const span = Math.min(1, track.length - s);
    const a = track.sample(s);
    const b = track.sample(s + span);
    const chord = a.position.distanceTo(b.position);
    measured += chord;
    if (Math.abs(a.tangent.y) > 0.4) steep++;
    for (const lateral of [-28, 28]) {
      const shoulder = framePoint(a, lateral, 0).distanceTo(
        framePoint(b, lateral, 0),
      );
      assert.ok(
        shoulder > 0.75 && shoulder < 1.3,
        `Shoulder continuity at ${s}`,
      );
    }
    assert.ok(Math.abs(chord - span) < 0.0005, `Arc length at ${s}`);
    assert.ok(a.quaternion.angleTo(b.quaternion) < 0.026, `Frame step at ${s}`);
    assert.ok(Math.abs(a.curvature) < 0.025, `Curvature at ${s}`);
    for (const axis of [a.tangent, a.right, a.up])
      assert.ok(Math.abs(axis.length() - 1) < 1e-8);
    assert.ok(Math.abs(a.tangent.dot(a.right)) < 1e-8);
    assert.ok(Math.abs(a.up.dot(a.right)) < 1e-8);
    minY = Math.min(minY, a.position.y);
    maxY = Math.max(maxY, a.position.y);
  }
  assert.ok(Math.abs(measured - track.length) < 0.02);
  assert.ok(Math.abs(maxY - minY - 960) < 0.05);
  assert.ok(steep > 5000);
  assert.ok(
    track.sample(0).position.distanceTo(track.sample(track.length).position) <
      1e-8,
  );
  assert.ok(
    track.sample(0).quaternion.angleTo(track.sample(track.length).quaternion) <
      1e-8,
  );
});

test('rim dive inverts into the solar run and exits via a sustained 103 degree wall ride', () => {
  assert.ok(track.sample(4390).tangent.y < -0.999);
  for (let s = 5060; s < 6450; s += 10) {
    assert.ok(track.sample(s).up.y < -0.45, `Inverted solar face at ${s}`);
  }
  const wall = track.wallRide;
  assert.ok(wall.holdEnd - wall.holdStart >= 220);
  for (let s = wall.holdStart; s <= wall.holdEnd; s += 2) {
    const sample = track.sample(s);
    assert.ok(Math.abs(THREE.MathUtils.radToDeg(sample.bank) + 103) < 0.001);
    assert.ok(sample.up.y < -0.2, `Beyond vertical at ${s}`);
    assert.ok(sample.right.y < -0.94);
  }
  assert.ok(track.sample(wall.end).up.y > 0.7);
  assert.ok(track.sample(8360).up.y > 0.999);
  assert.ok(
    track.sample(track.scenarios['slope-rest'].distance).tangent.y > 0.18,
  );
  assert.equal(track.scenarios['bank-rest'].speed, 0);
});

test('route bays and return keep nonadjacent driving corridors apart', () => {
  const samples = [];
  for (let s = 0; s < track.length; s += 10)
    samples.push({ s, point: track.sample(s).position });
  for (let i = 0; i < samples.length; i += 1) {
    for (let j = i + 1; j < samples.length; j += 1) {
      const along = Math.min(
        samples[j].s - samples[i].s,
        track.length - samples[j].s + samples[i].s,
      );
      if (along < 140) continue;
      assert.ok(
        samples[i].point.distanceTo(samples[j].point) > 100,
        `Deck/camera envelope at ${samples[i].s}/${samples[j].s}`,
      );
    }
  }
});

test('sections, checkpoint transfer windows and thermal preparation are authored in physical metres', () => {
  assert.equal(track.sections[0].start, 0);
  assert.equal(track.sections.at(-1).end, track.length);
  for (const [i, section] of track.sections.entries()) {
    if (i) assert.equal(track.sections[i - 1].end, section.start);
    assert.ok(
      section.showcase > section.start && section.showcase < section.end,
    );
    assert.ok(track.scenarios[`${section.id}-showcase`]);
  }
  assert.equal(track.jumps.length, 2);
  for (const [i, jump] of track.jumps.entries()) {
    assert.equal(jump.optional, true);
    assert.ok(Math.abs(jump.drop - [32, 56][i]) < 0.01);
    assert.equal(jump.halfWidth, 28);
    assert.ok(jump.landingEnd - jump.landingStart >= 425);
    const checkpoints = track.checkpoints.filter(
      ({ distance }) =>
        distance >= jump.landingStart && distance <= jump.recovery,
    );
    assert.equal(checkpoints.length, 1);
    assert.equal(checkpoints[0].distance, jump.landingStart);
    assert.ok(Math.abs(track.sample(jump.takeoff).bank) < 0.001);
    assert.ok(Math.abs(track.sample(jump.takeoff).tangent.y) < 0.001);
    assert.ok(Math.abs(track.sample(jump.landingStart + 30).tangent.y) < 0.001);
  }
  const zones = track.thermalZones;
  for (const [i, zone] of zones.entries()) {
    assert.ok(zone.start < zone.end);
    if (i) assert.ok(zones[i - 1].end < zone.start);
    if (zone.kind === 'cooling') {
      assert.ok(zone.end - zone.start >= 320);
      assert.ok(zone.start - zones[i - 1].end <= 10);
    }
  }
  assert.equal(zones.filter((z) => z.kind === 'cooling').length, 3);
  for (const jump of track.jumps) {
    assert.ok(
      zones.some(
        (z) =>
          z.kind === 'shelter' &&
          z.start < jump.takeoff &&
          z.end > jump.recovery,
      ),
    );
  }
});

test('production and neutral geometry preserve actual left-side gaps and solid right detours', () => {
  for (const shape of [true, false]) {
    const road = buildHelionRoad(track, {
      shape,
      settings: { quality: 'high' },
    });
    const surface = road.group.children.find(
      (mesh) => mesh.userData.drivingSurface,
    );
    surface.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    for (const jump of track.jumps) {
      for (const s of [
        jump.takeoff + 8,
        (jump.takeoff + jump.landingStart) / 2,
        jump.landingStart - 8,
      ]) {
        const frame = track.sample(s);
        for (const lateral of [-8, 8]) {
          ray.set(framePoint(frame, lateral, 20), frame.up.clone().negate());
          ray.far = 35;
          assert.equal(
            ray.intersectObject(surface).length > 0,
            lateral < 0,
            `${shape}/${s}/${lateral}`,
          );
          assert.equal(track.surfaceCoverage(s, lateral), lateral < 0 ? 1 : 0);
          assert.equal(track.sampleSurface(s, lateral) !== null, lateral < 0);
        }
      }
      const frame = track.sample(jump.landingStart + 15);
      ray.set(framePoint(frame, 8, 20), frame.up.clone().negate());
      assert.ok(
        ray.intersectObject(surface).length > 0,
        'Receiving deck is real',
      );
    }
    assert.ok(road.group.children.length <= 56);
    road.dispose();
    road.dispose();
    assert.equal(road.group.children.length, 0);
  }
});

test('radiator support beams remain beneath the running surface', () => {
  const road = buildHelionRoad(track, {
    shape: false,
    settings: { quality: 'low' },
  });
  road.group.updateMatrixWorld(true);
  const surface = road.group.children.find(
    (mesh) => mesh.userData.drivingSurface,
  );
  surface.material.side = THREE.DoubleSide;
  const ray = new THREE.Raycaster();
  const matrix = new THREE.Matrix4();
  const mesh = road.group.getObjectByName('Helion cantilever truss roots');
  assert.ok(mesh.count > 300);
  // Sample both sides throughout the course, including the tall banks.
  for (let i = 0; i < mesh.count; i += 9) {
    mesh.getMatrixAt(i, matrix);
    for (const [x, z] of [
      [0, 0],
      [-0.45, -0.45],
      [-0.45, 0.45],
      [0.45, -0.45],
      [0.45, 0.45],
    ]) {
      const start = new THREE.Vector3(x, -0.5, z).applyMatrix4(matrix);
      const end = new THREE.Vector3(x, 0.5, z).applyMatrix4(matrix);
      ray.set(start, end.clone().sub(start).normalize());
      ray.far = start.distanceTo(end);
      assert.equal(
        ray.intersectObject(surface).length,
        0,
        `${mesh.name} ${i} pierces road`,
      );
    }
  }
  road.dispose();
});

test('vault roofs clear the flight chord and protect both lanes until after the receivers', () => {
  const road = buildHelionRoad(track, { solids: true });
  const roof = road.group.getObjectByName('Vault eclipse roof');
  const ray = new THREE.Raycaster();
  ray.far = 24;
  for (const jump of track.jumps) {
    const lip = track.sample(jump.takeoff);
    for (let z = -45; z < jump.gap + jump.landingLength + 25; z += 8) {
      for (const x of [-25, -8, 3.5, 15, 25]) {
        ray.set(framePoint(lip, x, 24, z), lip.up);
        const [hit] = ray.intersectObject(roof);
        assert.ok(
          hit && hit.distance + 24 >= 32.65,
          `${jump.id} roof clearance at ${x},${z}`,
        );
      }
    }
  }
  road.dispose();
});

test('the pilot-right shelter physically follows each hot zone, including the inverted chase', () => {
  const road = buildHelionRoad(track, { shape: true });
  const shade = road.group.getObjectByName('Graphite shutter eaves');
  const ray = new THREE.Raycaster();
  ray.far = 30;
  for (const zone of track.thermalZones) {
    if (!['flare', 'furnace', 'eclipse'].includes(zone.kind)) continue;
    for (let s = zone.start + 3; s < zone.end - 3; s += 20) {
      const f = track.sample(s);
      for (const x of [-27, -17, -9, 4]) {
        ray.set(framePoint(f, x, 0), f.up);
        assert.equal(
          ray.intersectObject(shade).length > 0,
          x < 0,
          `${zone.id} at ${s},${x}`,
        );
      }
    }
  }
  road.dispose();
});

test('view culling retains the nearby lane and leaves the pickup projection index intact', () => {
  const road = buildHelionRoad(track);
  const { group } = road;
  const triangles = () =>
    group.children.reduce(
      (sum, m) =>
        sum +
        (Math.min(
          m.geometry.index?.count ?? m.geometry.attributes.position.count,
          m.geometry.drawRange.count,
        ) /
          3) *
          (m.isInstancedMesh ? m.count : 1),
      0,
    );
  const all = triangles();
  const update = helionVisibility(group);
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 10000);
  const deck = group.children.find((m) => m.userData.drivingSurface);
  const index = deck.geometry.index.array.slice();
  const ray = new THREE.Raycaster();
  ray.far = 6;
  for (const s of [0, 1750, 4300, 5600, 7130, 8650, 9560, 11300]) {
    const f = track.sample(s);
    camera.position.copy(framePoint(f, 0, 8));
    camera.up.copy(f.up);
    camera.lookAt(track.sample(s + 60).position);
    update({ camera });
    assert.ok(triangles() < all * 0.75);
    ray.set(framePoint(f, -16, 3), f.up.clone().negate());
    assert.ok(ray.intersectObject(deck).length, `Missing local road at ${s}`);
  }
  assert.deepEqual(deck.geometry.index.array, index);
  road.dispose();
});

// A maximum-speed Needle can fly past a receiver sized for a stock Kestrel.
// Exercise real Vector entry, optional last-tick lift and native deck contact.
test('Vector and Jump Drive launches land with room before the receiver curves away', async (t) => {
  const world = await createSimulationWorld(createLevel(), { track });
  const actors = createSimulationActors(world, {
    settings: { steeringAssist: 0.3 },
  });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer({ equipment: true });
  const dt = 1 / 120;
  for (const [ship, boost, upgraded] of [
    ['kestrel', false, false],
    ['kestrel', true, false],
    ['kestrel', true, true],
    ['needle', true, true],
  ]) {
    for (const jump of track.jumps)
      for (const drive of [false, true]) {
        const state = {
          ...createVehicleState(ship),
          distance: jump.takeoff - 192,
          lateral: 13,
          equipment: ['jump', 'deflector'],
          enhancements: upgraded ? { speed: 3, boost: 3, acceleration: 3 } : {},
        };
        // The slow entry needs the Vector. Also test entering at full boost.
        state.speed = boost
          ? getVehiclePace(ship, track.pace, vehicleHandling(state)).boostSpeed
          : 105;
        runtime.reset({ state, reason: 'initialize' });
        world.dynamics.reset();
        const events = [];
        for (let i = 0; i < 560; i++) {
          const lift =
            drive && state.distance >= jump.takeoff - state.speed * dt;
          const batch = runtime.advance(
            state,
            { throttle: 1, boost, steer: 0, equipment1: lift },
            dt,
          );
          events.push(...batch);
          if (batch.some((e) => e.type === 'jump-transfer')) break;
        }
        const label = `${ship} ${jump.id} boost=${boost} upgraded=${upgraded} lift=${drive}`;
        assert.ok(
          events.some(
            (e) => e.type === 'pickup-activate' && e.payload.kind === 'vector',
          ),
          label,
        );
        assert.equal(
          events.some(
            (e) => e.type === 'equipment-activate' && e.payload.kind === 'jump',
          ),
          drive,
          label,
        );
        assert.ok(
          !events.some((e) =>
            ['jump-miss', 'impact', 'road-departure'].includes(e.type),
          ),
          label,
        );
        assert.equal(
          events.find((e) => e.type === 'jump-transfer')?.payload.outcome,
          'landed',
          label,
        );
        assert.ok(
          state.distance > jump.landingStart &&
            state.distance < jump.landingEnd - 20,
          label,
        );
      }
  }
  await t.test(
    '70% cruise lift clears Prominence without a premature miss',
    () => {
      const state = {
        ...createVehicleState('kestrel'),
        ...track.scenarios['jump2-cruise70'],
        equipment: ['jump', 'deflector'],
      };
      runtime.reset({ state, reason: 'initialize' });
      world.dynamics.reset();
      const events = [];
      for (let i = 0; i < 420; i++) {
        const batch = runtime.advance(
          state,
          { throttle: 1, steer: 0, equipment1: i === 0 },
          dt,
        );
        events.push(...batch);
        if (batch.some((e) => e.type === 'jump-transfer')) break;
      }
      assert.ok(events.some((e) => e.type === 'equipment-activate'));
      assert.equal(
        events.find((e) => e.type === 'jump-transfer')?.payload.outcome,
        'landed',
      );
      assert.ok(!events.some((e) => e.type === 'jump-miss'));
    },
  );
});
