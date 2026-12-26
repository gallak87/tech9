import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Box3,
  Group,
  Matrix4,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Triangle,
  Vector3,
} from 'three';
import { createCameraRig } from '../../camera/index.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { getCollisionHull } from '../../ships/collision-hulls.js';
import { disposeScene } from './batch.js';
import { viaducts } from './environment/bridges.js';
import { createLevelPresentation } from '../presentation.js';
import createLevel from './index.js';
import { bridgeSurface, cycles, span, split } from './bridges.js';

test('shape inspection loads two drawbridges and an open jump without scenery', async () => {
  const level = createLevel({ shape: true }),
    track = level.createTrack(),
    scene = new Scene();
  const presentation = await createLevelPresentation(level, {
    track,
    view: { scene },
  });
  try {
    assert.equal(presentation.environment.children.length, 0);
    const road = presentation.road;
    for (const id of ['porto', 'regina']) {
      assert.ok(road.getObjectByName('Costa / deck-leaf-' + id));
      assert.ok(road.getObjectByName('Costa / deck-quay-' + id));
    }
    assert.equal(road.getObjectByName('Costa / deck-leaf-corniche'), undefined);
    assert.equal(road.getObjectByName('Costa / deck-quay-corniche'), undefined);
  } finally {
    presentation.dispose();
  }
  assert.equal(scene.children.length, 0);
});

test('visible bridge leaves follow the magnetic surface at both edges through both cycles', (t) => {
  const level = createLevel(),
    track = level.createTrack(),
    road = level.createRoad({ track });
  t.after(() => road.dispose());
  const v = new Vector3();
  for (const { id, takeoff } of track.bridges) {
    const deck = road.group.getObjectByName('Costa / deck-leaf-' + id);
    const { roadCoord, position } = deck.geometry.attributes;
    const { peak, period } = cycles[id];
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      const time = peak + phase * period;
      road.update({ time, settings: { reducedMotion: true } });
      road.group.updateMatrixWorld();
      for (let k = 0; k < position.count; k++) {
        const s = roadCoord.getX(k),
          x = roadCoord.getY(k);
        const expected = bridgeSurface(
          track,
          Math.max(s, takeoff - span),
          Math.min(x, split - 0.00001),
          time,
        );
        v.fromBufferAttribute(position, k).applyMatrix4(deck.matrixWorld);
        assert.ok(
          v.distanceTo(expected.position) < 0.001,
          id + ' station ' + s,
        );
      }
    }
  }
});

// Test the world from both camera positions. The separate cabin pass can
// mask a low target behind the dashboard until the ship pitches into flight.
test('the road and scenery leave clear sightlines to the tower tops at each lip', (t) => {
  const level = createLevel(),
    track = level.createTrack(),
    world = level.createEnvironment({ track }),
    road = level.createRoad({ track });
  t.after(() => {
    world.dispose();
    road.dispose();
  });
  const roots = [road.group, world.group];
  const { min, max } = getCollisionHull('kestrel').bounds;
  const bounds = new Box3(new Vector3(...min), new Vector3(...max));
  const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
  function check(jump, time, mode, speed) {
    const camera = new PerspectiveCamera(
      61,
      16 / 9,
      level.renderer.near,
      17000,
    );
    const rig = createCameraRig(camera, level.camera, bounds);
    const subject = new Object3D();
    const state = { ...createVehicleState('kestrel'), speed };
    for (let frame = Math.ceil((360 * 60) / speed); frame >= 0; frame--) {
      state.distance = jump.takeoff - 0.5 - (frame * speed) / 60;
      state.time = time - frame / 60;
      const f =
        bridgeSurface(track, state.distance, 0, state.time) ??
        track.sample(state.distance);
      subject.position.copy(f.position).addScaledVector(f.up, 1.15);
      subject.quaternion.copy(f.quaternion);
      rig.update(track, state, 1 / 60, { mode, subject });
    }
    camera.updateMatrixWorld();
    const landing = track.sample(jump.landingStart);
    for (const side of [-1, 1]) {
      const label = [jump.id, time, mode, speed, side].join(' ');
      const target = new Vector3(side * 25.6, 17.5, 1.3)
        .applyQuaternion(landing.quaternion)
        .add(landing.position);
      const { x, y, z } = target.clone().project(camera);
      assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1 && z < 1, label);
      const ray = new Raycaster();
      ray.setFromCamera({ x, y }, camera);
      const [hit] = ray.intersectObjects(roots);
      assert.equal(hit?.object.name, 'Costa / travertine piers', label);
      assert.ok(hit.point.distanceTo(target) < 4, label);
    }
  }
  for (const jump of track.jumps) {
    const cycle = cycles[jump.id];
    const times = cycle ? [cycle.peak, cycle.peak + cycle.period / 2] : [50];
    for (const time of times) {
      world.update({ time });
      road.update({ time });
      for (const root of roots) root.updateMatrixWorld();
      for (const mode of ['chase', 'cockpit'])
        for (const speed of [cruiseSpeed, boostSpeed])
          check(jump, time, mode, speed);
    }
  }
});

// A straight arch can cut through the middle of a banked deck while all
// its vertices stay below it. Test the deck triangles in each arch's frame.
test('the full span of every viaduct arch clears the road', (t) => {
  const level = createLevel({ shape: true });
  const track = level.createTrack();
  const road = level.createRoad({ track });
  const group = new Group();
  t.after(() => {
    road.dispose();
    disposeScene(group);
  });
  viaducts(group, track);
  const arches = group.getObjectByName('Costa / arcade');
  arches.geometry.computeBoundingBox();
  const bounds = arches.geometry.boundingBox;
  const decks = [];
  road.group.updateMatrixWorld();
  road.group.traverse((mesh) => {
    if (mesh.userData.drivingSurface)
      decks.push({ mesh, box: new Box3().setFromObject(mesh) });
  });
  const frame = new Matrix4(),
    local = new Matrix4();
  const triangle = new Triangle(),
    box = new Box3();
  let tested = 0;
  for (let i = 0; i < arches.count; i++) {
    arches.getMatrixAt(i, frame);
    box.copy(bounds).applyMatrix4(frame);
    frame.invert();
    for (const { mesh, box: deck } of decks) {
      if (!box.intersectsBox(deck)) continue;
      local.multiplyMatrices(frame, mesh.matrixWorld);
      const { position } = mesh.geometry.attributes;
      const indices = mesh.geometry.index.array;
      for (let j = 0; j < indices.length; j += 3) {
        triangle.a
          .fromBufferAttribute(position, indices[j])
          .applyMatrix4(local);
        triangle.b
          .fromBufferAttribute(position, indices[j + 1])
          .applyMatrix4(local);
        triangle.c
          .fromBufferAttribute(position, indices[j + 2])
          .applyMatrix4(local);
        if (bounds.intersectsTriangle(triangle))
          assert.fail('Arch ' + i + ' intersects ' + mesh.name);
        tested++;
      }
    }
  }
  assert.ok(tested > 0);
});

// Index the route in XZ, then test actual transformed vertices in the
// banked reference frame. A vertical height test misses the wall ride.
test('cliff details and bridge supports leave the full racing corridor clear', (t) => {
  const level = createLevel(),
    track = level.createTrack(),
    world = level.createEnvironment({ track });
  t.after(() => world.dispose());
  const samples = new Map();
  const cell = (d) => Math.floor(d / 48);
  const key = (a, b) => a * 10000 + b;
  for (let s = 0; s < track.length; s += 5) {
    const f = track.sample(s),
      x = cell(f.position.x),
      z = cell(f.position.z);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const id = key(i, j);
        if (!samples.has(id)) samples.set(id, []);
        samples.get(id).push({ ...f, s });
      }
  }
  const p = new Vector3(),
    v = new Vector3(),
    m = new Matrix4();
  // Include the extra leaf layer above the shore near the first arcade.
  world.update({ time: 9, camera: track.sample(track.landmarks.piazza - 17) });
  world.group.updateMatrixWorld();
  let checked = 0;
  world.group.traverse((o) => {
    if (!o.isMesh || o.isWater) return;
    const { position } = o.geometry.attributes;
    for (let i = 0; i < (o.count ?? 1); i++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(i, m);
        m.premultiply(o.matrixWorld);
      } else m.copy(o.matrixWorld);
      for (let k = 0; k < position.count; k++) {
        p.fromBufferAttribute(position, k).applyMatrix4(m);
        const frames = samples.get(key(cell(p.x), cell(p.z)));
        if (!frames) continue;
        checked++;
        for (const f of frames) {
          v.subVectors(p, f.position);
          if (Math.abs(v.y) > 45 || Math.abs(v.dot(f.tangent)) > 3) continue;
          const y = v.dot(f.up);
          if (
            y > 0.1 &&
            y < 8 &&
            Math.abs(v.dot(f.right)) < track.width / 2 - 0.3
          )
            assert.fail(o.name + ' enters the racing surface at ' + f.s + 'm');
        }
      }
    }
  });
  assert.ok(checked > 0);
});
