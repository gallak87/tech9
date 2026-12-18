import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Matrix4, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { createNarrowsTrack } from './model.js';
import { createNarrowsRoad } from './road.js';
import { supports } from './structure.js';

const track = createNarrowsTrack();

// Test the actual GPU instance transforms. A vertical shaft can poke through
// a steep bank even when its centre and the inclined crosshead are clear.
function fixtures(group) {
  const boxes = [];
  const matrix = new Matrix4();
  const piers = supports(track);
  let checked = 0;
  group.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    const pier = mesh.count === piers.length;
    mesh.geometry.computeBoundingBox();
    const local = mesh.geometry.boundingBox;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrixWorld);
      if (pier) {
        const expected = piers[i].matrix.elements;
        assert.ok(
          matrix.elements.every((v, k) => Math.abs(v - expected[k]) < 0.001),
          piers[i].id + ' disagrees with collision',
        );
        checked++;
      }
      boxes.push({
        id: pier ? piers[i].id : 'guidance-' + i,
        bounds: local.clone().applyMatrix4(matrix),
        solid: new OBB().fromBox3(local).applyMatrix4(matrix),
      });
    }
  });
  assert.ok(checked > 0);
  assert.equal(checked, piers.length);
  return boxes;
}

// A convex box in the local road basis encloses both edge pairs, all the
// triangles between them and 10 metres above them for the ship and camera.
// Bounding the full span catches wedges between samples as well as vertices.
function corridors(group, { id, upper }) {
  const mesh = group.getObjectByName(id);
  const { position } = mesh.geometry.attributes;
  const {
    start,
    end,
    rows,
    columns: [width],
  } = mesh.geometry.userData.sweep;
  const road = track.forSurface(upper ? 'ceiling' : null);
  const spans = [];
  let previous;
  for (let i = 0; i < rows; i++) {
    const s = start + ((end - start) * i) / (rows - 1);
    const points = [];
    for (let j = 0; j < width; j++) {
      const k = i * width + j;
      const point = new Vector3()
        .fromBufferAttribute(position, k)
        .applyMatrix4(mesh.matrixWorld);
      const x = track.width * (j / (width - 1) - 0.5);
      const f = road.sampleSurface(s, x);
      assert.ok(
        point.distanceTo(f.position) < 0.001,
        id + ' lateral ' + x + ' at ' + s,
      );
      points.push(point, point.clone().addScaledVector(f.up, 10));
    }
    if (previous) {
      const f = road.sample(s);
      const basis = new Matrix4()
        .makeBasis(f.right, f.up, f.tangent)
        .setPosition(f.position);
      const inverse = basis.clone().invert();
      const local = new Box3().setFromPoints(
        [...previous, ...points].map((p) => p.clone().applyMatrix4(inverse)),
      );
      const solid = new OBB().fromBox3(local);
      solid.center.applyMatrix4(basis);
      solid.rotation.setFromMatrix4(basis);
      spans.push({
        id: id + ' at ' + s.toFixed(1) + 'm',
        solid,
        bounds: local.applyMatrix4(basis),
      });
    }
    previous = points;
  }
  return spans;
}

test('Narrows pier caps, shafts and signal posts clear both roads from shoulder to shoulder', (t) => {
  const road = createNarrowsRoad({ track });
  t.after(() => road.dispose());
  road.group.updateMatrixWorld();
  const posts = fixtures(road.group);
  const floor = [],
    ceiling = [];
  for (const deck of track.decks) {
    (deck.upper ? ceiling : floor).push(...corridors(road.group, deck));
  }
  assert.ok(floor.length && ceiling.length && posts.length);
  function check(a, obstacles) {
    for (const b of obstacles)
      if (a.bounds.intersectsBox(b.bounds) && a.solid.intersectsOBB(b.solid))
        assert.fail(a.id + ' intersects ' + b.id);
  }
  for (const a of floor) {
    check(a, posts);
    check(a, ceiling);
  }
  for (const a of ceiling) check(a, posts);
});
