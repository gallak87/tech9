import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCoastalBasalt } from './basalt.js';
import { createBatches } from './geometry.js';

test('Nacre basalt remains closed inside its surveyed radius after quantization', () => {
  for (const name of ['Stack', 'Ridge']) {
    const geometry = createCoastalBasalt(name);
    const { index, boundingBox, attributes } = geometry;
    const { position, normal, color } = attributes;
    assert.equal(boundingBox.min.y, -0.5);
    assert.equal(boundingBox.max.y, 0.5);
    assert.equal(color.count, position.count);
    assert.equal(color.normalized, true);
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.hypot(position.getX(i), position.getZ(i)) <= 1);
      assert.ok(new T.Vector3().fromBufferAttribute(normal, i).length() > 0.99);
    }
    const edges = new Set();
    const neighbors = Array.from({ length: position.count }, () => []);
    const triangle = new T.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2);
      triangle.setFromAttributeAndIndices(position, a, b, c);
      assert.ok(triangle.getArea() > 0);
      for (const [start, end] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const key = start * position.count + end;
        assert.ok(!edges.has(key));
        edges.add(key);
        neighbors[start].push(end);
      }
    }
    for (const edge of edges) {
      const start = Math.floor(edge / position.count);
      assert.ok(edges.has((edge % position.count) * position.count + start));
    }
    // A closed chip can still be floating separately from the cliff.
    const connected = new Set([0]);
    for (const vertex of connected) {
      for (const neighbor of neighbors[vertex]) connected.add(neighbor);
    }
    assert.equal(connected.size, position.count);
    geometry.dispose();
  }
});

test('Nacre CPU surface sampling finds the uppermost coastal ledge over undercuts', () => {
  const material = new T.MeshBasicMaterial();
  const size = [68, 164, 52],
    rotation = [0, 1.7, 0];
  for (const shape of ['basaltA', 'basaltB']) {
    const batches = createBatches();
    const position = [120, 30, -22];
    batches.add(shape, material, position, size, rotation);
    const ray = new T.Raycaster(
      new T.Vector3(0, 130, 0),
      new T.Vector3(0, -1, 0),
    );
    const group = batches.finish('Nacre / contact');
    let overhangs = 0;
    for (let x = 90; x <= 150; x += 6) {
      for (let z = -54; z <= 10; z += 8) {
        ray.ray.origin.set(x, 130, z);
        const hits = ray.intersectObject(group);
        const y = batches.surface(shape, position, size, rotation, x, z);
        if (hits.length === 0) {
          assert.equal(y, null);
          continue;
        }
        if (hits.length > 1) overhangs++;
        assert.ok(Math.abs(hits[0].point.y - y) < 0.0001);
      }
    }
    assert.ok(overhangs > 0);
    group.children.forEach((mesh) => {
      mesh.dispose();
      mesh.geometry.dispose();
    });
  }
  material.dispose();
});
