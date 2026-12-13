import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import {
  createHabitatStructure,
  visitOrielSupports,
} from './environment/structure.js';
import { createOrielTrack } from './track/model.js';

test('Oriel support visits borrow the actual rendered faces and release each part', (t) => {
  const track = createOrielTrack();
  const structure = createHabitatStructure((resource) => {
    t.after(() => resource.dispose());
    return resource;
  }, track);
  const faces = (geometry) =>
    indexedTriangles(geometry.attributes.position.array, geometry.index.array, {
      id: 'support',
      kind: 'structure',
    });
  const rendered = new Set();
  structure.group.traverse((object) => {
    if (object.isMesh)
      for (const face of faces(object.geometry))
        rendered.add(face.points.join());
  });
  const families = new Set();
  let borrowed = 0;
  visitOrielSupports(track, (geometry, id) => {
    assert.equal(borrowed, 0);
    borrowed++;
    geometry.addEventListener('dispose', () => borrowed--);
    families.add(id);
    for (const face of faces(geometry))
      assert.ok(rendered.has(face.points.join()), id);
  });
  assert.equal(borrowed, 0);
  assert.deepEqual(
    families,
    new Set([
      'oriel-foundation-belt',
      'oriel-foundation-stay',
      'oriel-viaduct-pier',
      'oriel-viaduct-arm',
      'oriel-hub-pier',
      'oriel-hub-bridge',
      'oriel-coil-spine',
      'oriel-coil-strut',
      'oriel-coil-bridge',
      'oriel-coil-abutment',
    ]),
  );
  assert.throws(
    () =>
      visitOrielSupports(track, (geometry) => {
        borrowed++;
        geometry.addEventListener('dispose', () => borrowed--);
        throw new Error('stopped extraction');
      }),
    /stopped extraction/,
  );
  assert.equal(borrowed, 0);
});

test('Oriel habitat foundations leave the complete driving width clear above the running skin', () => {
  const track = createOrielTrack();
  const resources = new Set();
  const structure = createHabitatStructure((resource) => {
    resources.add(resource);
    return resource;
  }, track);
  let world;
  try {
    structure.group.updateWorldMatrix(true, true);
    const triangles = [];
    structure.group.traverse((object) => {
      if (!object.isMesh) return;
      triangles.push(
        ...indexedTriangles(
          object.geometry.attributes.position.array,
          object.geometry.index.array,
          { id: object.name, kind: 'structure' },
          object.matrixWorld,
        ),
      );
    });
    world = createCollisionWorld({
      id: 'oriel-foundation-driving-clearance',
      version: 1,
      geometryId: track.geometryVersion,
      triangles,
    });
    const bottom = 0.05;
    const top = 6.05;
    const step = 2;
    for (let distance = 0; distance < track.length; distance += step) {
      const next = Math.min(distance + step, track.length);
      if (track.isGap(distance) || track.isGap(next)) continue;
      const before = track.sample(distance);
      const after = track.sample(next);
      for (const frame of [before, after])
        frame.position.addScaledVector(frame.up, (bottom + top) / 2);
      const hit = world.sweepHull(before, after, {
        halfWidth: track.width / 2,
        halfLength: 0.1,
        hover: (top - bottom) / 2,
      });
      assert.equal(
        hit,
        null,
        `foundation structure enters the full-width driving volume at ${distance} m: ${hit?.shape.id}`,
      );
    }
  } finally {
    world?.dispose();
    structure.group.removeFromParent();
    structure.group.clear();
    for (const resource of resources) resource.dispose();
  }
});
