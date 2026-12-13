import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createHaloDetails } from '@worldkit/environment/basilica';

// Independent glTF datums: first angle, last angle, number of cut stones.
const blocks = [
  [8, 53, 6],
  [69, 125, 8],
  [144, 192, 7],
  [208, 249, 6],
  [266, 333, 10],
];

test('halo relief registers to every voussoir without spanning a daylight joint or closing a break', (t) => {
  const halo = createHaloDetails();
  t.after(() =>
    halo.children.forEach((m) => {
      m.geometry.dispose();
      m.material.dispose();
    }),
  );
  assert.equal(halo.children.length, 2);
  halo.updateMatrixWorld();
  let triangles = 0;
  for (const { geometry } of halo.children) {
    const { position } = geometry.attributes;
    for (const attribute of Object.values(geometry.attributes)) {
      assert.equal(attribute.count, position.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    triangles += geometry.index.count / 3;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i);
      const r = Math.hypot(x, y);
      assert.ok(r > 103 && r < 140);
      // Only the chipped ends extend into the original open sectors.
      const angle = (T.MathUtils.radToDeg(Math.atan2(y, x)) + 360) % 360;
      assert.ok(blocks.some(([a, b]) => angle > a - 4.5 && angle < b + 4.5));
    }
  }
  assert.ok(triangles <= 20000);
  const ray = new T.Raycaster();
  const hit = (angle, radius, object = halo) => {
    const a = T.MathUtils.degToRad(angle);
    ray.set(
      new T.Vector3(radius * Math.cos(a), radius * Math.sin(a), -20),
      new T.Vector3(0, 0, 1),
    );
    return ray.intersectObject(object, true).length > 0;
  };
  for (const [a, b, n] of blocks) {
    const step = (b - a) / n;
    for (let k = 0; k < n; k++) {
      assert.ok(hit(a + (k + 0.5) * step, 114));
      if (k > 0) assert.ok(!hit(a + k * step, 114));
    }
    // Each broken face has stone embedded in the source and extending past it.
    const stone = halo.getObjectByName('Halo / fractured limestone');
    for (const end of [a, b]) {
      assert.ok(hit(end - 0.8, 114, stone));
      assert.ok(hit(end + 0.8, 114, stone));
    }
  }
});
