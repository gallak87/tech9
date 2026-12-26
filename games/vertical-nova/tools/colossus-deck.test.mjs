import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4 } from 'three';
import { createColossusTrack } from '../src/levels/colossus/track/model.js';
import { createColossusRoad } from '../src/levels/colossus/track/road.js';
import { collectRoadSurfaces } from '../src/pickups/device-mount.js';

test('Colossus rim and backing batches keep every collision span off the pickup surfaces', (t) => {
  const track = createColossusTrack();
  const spans = new Map();
  const physical = createColossusRoad({
    track,
    collectSolid: (solid) => spans.set(solid.name, solid),
  });
  t.after(() => physical.dispose());
  const road = createColossusRoad({ track });
  t.after(() => road.dispose());
  for (const mesh of collectRoadSurfaces(road.group)) {
    const { kind, geometry, start, end } = spans.get(mesh.name);
    assert.equal(kind, 'deck');
    const station = geometry.attributes.roadCoord.getX(0);
    const run = track.runs.find(
      (r) => station >= r.start - 0.001 && station <= r.end + 0.001,
    );
    assert.deepEqual({ start, end }, run);
    assert.deepEqual(
      mesh.geometry.attributes.position.array,
      geometry.attributes.position.array,
    );
    assert.deepEqual(mesh.geometry.index.array, geometry.index.array);
    assert.equal(
      mesh.geometry.attributes.processFinish.count,
      geometry.attributes.position.count,
    );
    spans.delete(mesh.name);
  }
  const batches = road.group.children.filter((mesh) => mesh.isBatchedMesh);
  assert.equal(batches.length, 2);
  for (const batch of batches) {
    assert.ok(
      batch.castShadow && batch.receiveShadow && batch.perObjectFrustumCulled,
    );
    const transform = new Matrix4();
    for (const [id, name] of batch.userData.geometryNames.entries()) {
      const { kind, geometry } = spans.get(name);
      assert.ok(kind === 'rail' || kind === 'structure');
      batch.getMatrixAt(id, transform);
      assert.deepEqual(transform, new Matrix4());
      const { vertexStart, vertexCount, indexStart, indexCount } =
        batch.getGeometryRangeAt(id);
      const positions = batch.geometry.attributes.position.array;
      const indices = batch.geometry.index.array;
      assert.deepEqual(
        positions.subarray(vertexStart * 3, (vertexStart + vertexCount) * 3),
        geometry.attributes.position.array,
      );
      assert.deepEqual(
        Array.from(
          indices.subarray(indexStart, indexStart + indexCount),
          (i) => i - vertexStart,
        ),
        Array.from(geometry.index.array),
      );
      spans.delete(name);
    }
  }
  assert.equal(spans.size, 0);
});
