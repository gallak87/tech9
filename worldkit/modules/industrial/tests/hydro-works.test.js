import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createGeneratingBay,
  createSluiceBridge,
  createIntakeHoist,
} from '@worldkit/environment/industrial';

test('hydraulic castings leave the sprung opening and the running impellers clear', (t) => {
  const inspect = (parts, exclusion) => {
    const seen = new Set(),
      tri = new T.Triangle();
    let count = 0;
    for (const { kind, geometry } of parts) {
      t.after(() => geometry.dispose());
      assert.ok(!seen.has(kind), kind);
      seen.add(kind);
      assert.equal(geometry.index, null);
      const { position, uv, normal } = geometry.attributes;
      for (const attribute of [position, uv, normal]) {
        assert.equal(position.count, attribute.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      for (let i = 0; i < position.count; i += 3) {
        tri.setFromAttributeAndIndices(position, i, i + 1, i + 2);
        assert.ok(tri.getArea() > 1e-8, kind);
        if (exclusion) assert.ok(!exclusion(tri), kind);
        count++;
      }
    }
    return count;
  };
  const clearance = new T.Box3(
    new T.Vector3(-36, -12, -35),
    new T.Vector3(36, 39, 35),
  );
  const road = (tri) => clearance.intersectsTriangle(tri);
  // A 17 m swept disc with 2.4 m depth fits inside this spherical slice.
  const slab = new T.Box3(
    new T.Vector3(-18, 7, -21.6),
    new T.Vector3(18, 43, -19.2),
  );
  const sphere = new T.Sphere(new T.Vector3(0, 25, -20.4), 17.2);
  const closest = new T.Vector3();
  // The axle intentionally enters the hub. Exempt only faces entirely
  // inside that central spindle, never the rotor annulus.
  const rotor = (tri) =>
    slab.intersectsTriangle(tri) &&
    [tri.a, tri.b, tri.c].some((p) => Math.hypot(p.x, p.y - 25) > 3.4) &&
    sphere.containsPoint(tri.closestPointToPoint(sphere.center, closest));
  const bridges =
    inspect(createSluiceBridge({ lift: 0 }), road) +
    inspect(createSluiceBridge({ lift: 1 }), road);
  const bypass = inspect(createGeneratingBay({ rotor: false }));
  const turning = inspect(createGeneratingBay(), rotor);
  const intake = inspect(createIntakeHoist());
  assert.ok(bridges + 4 * (turning + bypass) + intake < 65000);
  assert.throws(() => createSluiceBridge({ lift: 2 }), RangeError);
});
