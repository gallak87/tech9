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
      }
    }
    for (const edge of edges) {
      const start = Math.floor(edge / position.count);
      assert.ok(edges.has((edge % position.count) * position.count + start));
    }
    geometry.dispose();
  }
});

test('Nacre CPU surface sampling finds the uppermost overlapping coastal block', () => {
  const material = new T.MeshBasicMaterial();
  const size = [68, 164, 52],
    rotation = [0, 1.7, 0];
  for (const shape of ['basaltA', 'basaltB']) {
    const batches = createBatches();
    const position = [120, 30, -22];
    const x = position[0] - 4,
      z = position[2] + 6;
    const y = batches.surface(shape, position, size, rotation, x, z);
    batches.add(shape, material, position, size, rotation);
    const ray = new T.Raycaster(
      new T.Vector3(x, 130, z),
      new T.Vector3(0, -1, 0),
    );
    const group = batches.finish('Nacre / contact');
    const hits = ray.intersectObject(group);
    assert.ok(hits.length > 1);
    assert.ok(Math.abs(hits[0].point.y - y) < 0.0001);
    group.children.forEach((mesh) => {
      mesh.dispose();
      mesh.geometry.dispose();
    });
  }
  material.dispose();
});
