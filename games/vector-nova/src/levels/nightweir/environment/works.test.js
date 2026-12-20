import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createNightweirTrack } from '../track/model.js';
import { createNightweirBlackstart } from './blackstart.js';
import {
  createDistrictWorks,
  createWorksSolids,
  dischargeSources,
} from './works.js';
import { hydraulics } from './hydraulics.js';

test('grounded works share the visible mesh bounds and remain non-driving solids', (t) => {
  const track = createNightweirTrack();
  const kit = hydraulics(track);
  const targets = [];
  const faces = createWorksSolids(track, targets);
  const bounds = new T.Box3();
  for (const site of targets) {
    bounds.expandByPoint(new T.Vector3(...site.min));
    bounds.expandByPoint(new T.Vector3(...site.max));
    assert.equal(site.kind, 'structure');
  }
  const ids = new Set(targets.map((site) => site.id));
  assert.equal(ids.size, targets.length);
  assert.ok(
    faces.every((face) => face.kind === 'structure' && ids.has(face.id)),
  );
  const system = createNightweirBlackstart(track, kit);
  t.after(() => system.dispose());
  const { front, wardFront } = system.uniforms;
  const works = createDistrictWorks(track, wardFront);
  const visible = new T.Box3().setFromObject(works.group, true);
  assert.ok(visible.equals(bounds));
  const count = works.group.children.reduce(
    (n, m) => n + m.geometry.attributes.position.count / 3,
    0,
  );
  assert.equal(count, faces.length);
  assert.equal(wardFront.value, front.value);
  system.update({ state: { distance: track.finishDistance }, time: 1 });
  const wards = targets.filter((site) =>
    site.id.startsWith('nightweir-spill-'),
  );
  assert.ok(wards.length);
  assert.ok(
    wards.every((site) => site.max[2] + 90 < wardFront.value),
    'all of the spillway galleries receive power',
  );
  system.update({ state: { distance: 0 }, reset: true });
  assert.equal(wardFront.value, front.value);

  const resources = new Set(
    works.group.children.flatMap((o) => [o.geometry, o.material]),
  );
  let released = 0;
  for (const r of resources) r.addEventListener('dispose', () => released++);
  works.dispose();
  works.dispose();
  assert.equal(released, resources.size);
  assert.equal(works.group.children.length, 0);
});

test('each overflow starts on its own sill with a clear drop to its receiving basin', () => {
  const track = createNightweirTrack();
  const kit = hydraulics(track);
  const sources = dischargeSources(track);
  const faces = createWorksSolids(track).filter((f) =>
    f.id.startsWith('nightweir-spill-'),
  );
  const ids = new Set(faces.map((f) => f.id));
  assert.ok(ids.size > 0);
  const up = new T.Vector3(0, 1, 0);
  const triangle = new T.Triangle();
  const origin = new T.Vector3(),
    closest = new T.Vector3();
  for (const { top, right, width, distance } of sources) {
    const id = 'nightweir-spill-' + distance;
    assert.ok(ids.delete(id));
    const basis = new T.Vector3(...right);
    const local = new T.Matrix4()
      .makeBasis(basis, up, basis.clone().cross(up))
      .setPosition(...top)
      .invert();
    const basin = kit.basins.find((b) => top[2] < b.end);
    // Leave 1 mm at the wetted face of the sill for float32 placement.
    const curtain = new T.Box3(
      new T.Vector3(-width / 2, basin.y - top[1], -7),
      new T.Vector3(width / 2, -0.1, -0.001),
    );
    assert.ok(!curtain.isEmpty());
    let gap = Infinity;
    for (const face of faces) {
      if (face.id !== id) continue;
      triangle.set(
        ...face.points.map((p) => new T.Vector3(...p).applyMatrix4(local)),
      );
      gap = Math.min(
        gap,
        triangle.closestPointToPoint(origin, closest).length(),
      );
      assert.ok(!curtain.intersectsTriangle(triangle), id);
    }
    assert.ok(gap < 0.001, id);
  }
  assert.equal(ids.size, 0);
});
