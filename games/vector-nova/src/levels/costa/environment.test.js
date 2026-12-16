import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Scene, Triangle, Vector3 } from 'three';
import { disposeScene } from './batch.js';
import { viaducts } from './environment/bridges.js';
import { createLevelPresentation } from '../presentation.js';
import createLevel from './index.js';
import { bridgeSurface, span, split } from './bridges.js';

test('shape inspection loads both crossings without scenery and releases the scene', async () => {
  const level = createLevel({ shape: true }),
    track = level.createTrack(),
    scene = new Scene();
  const presentation = await createLevelPresentation(level, {
    track,
    view: { scene },
  });
  try {
    assert.equal(presentation.environment.children.length, 0);
    for (const jump of track.jumps)
      assert.ok(
        presentation.road.getObjectByName('Costa / deck-leaf-' + jump.id),
      );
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
  for (const { id, takeoff } of track.jumps) {
    const deck = road.group.getObjectByName('Costa / deck-leaf-' + id);
    const { roadCoord, position } = deck.geometry.attributes;
    for (const time of [0, 0.5, 5, 7, 13.5, 22]) {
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
