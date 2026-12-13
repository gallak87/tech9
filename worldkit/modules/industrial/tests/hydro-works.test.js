import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createGeneratingBay,
  createDischargePier,
  createQuayDerrick,
  createSurgeColumn,
  createGorgeHorizon,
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
  const curtain = new T.Box3(
    new T.Vector3(-17, -224, -48),
    new T.Vector3(17, -0.1, -36),
  );
  inspect(createDischargePier({ depth: 240 }), (tri) =>
    curtain.intersectsTriangle(tri),
  );
  inspect(createQuayDerrick({ depth: 90 }));
  inspect(createSurgeColumn({ depth: 550, height: 132 }));
  for (const build of [
    createQuayDerrick,
    createSurgeColumn,
    createDischargePier,
  ])
    assert.throws(() => build({ depth: Infinity }), RangeError);
  assert.ok(bridges + 4 * (turning + bypass) + intake < 65000);
  assert.throws(() => createSluiceBridge({ lift: 2 }), RangeError);
});

test('the inhabited horizon wraps around the gorge and leaves the storm sky open', (t) => {
  const map = createGorgeHorizon();
  t.after(() => map.dispose());
  assert.equal(map.wrapS, T.RepeatWrapping);
  assert.equal(map.colorSpace, T.SRGBColorSpace);
  assert.equal(map.generateMipmaps, true);
  assert.equal(map.minFilter, T.LinearMipmapLinearFilter);
  const { width, height, data } = map.image;
  for (let x = 0; x < width; x++) {
    assert.equal(data[4 * x + 3], 255);
    assert.equal(data[4 * ((height - 1) * width + x) + 3], 0);
  }
});
