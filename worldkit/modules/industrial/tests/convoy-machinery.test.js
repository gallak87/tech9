import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createConvoyMachinery,
  createIndustrialKit,
} from '@worldkit/environment/industrial';

test('convoy stations have distinct supported silhouettes and borrow the six kit finishes', () => {
  const kit = createIndustrialKit();
  const first = createConvoyMachinery(kit.materials);
  const second = createConvoyMachinery(kit.materials);
  const palette = Object.values(kit.materials);
  const released = new Set();
  let count = 0;
  for (const material of palette)
    material.addEventListener('dispose', () => released.add(material));
  try {
    assert.deepEqual(Object.keys(first.prototypes), [
      'axialIntake',
      'accumulatorBank',
      'exchangerStack',
      'serviceCab',
    ]);
    for (const [name, parts] of Object.entries(first.prototypes)) {
      const bounds = new T.Box3();
      assert.equal(new Set(parts.map((p) => p.material)).size, parts.length);
      let triangles = 0;
      for (const [index, part] of parts.entries()) {
        assert.ok(palette.includes(part.material));
        const { geometry } = part;
        bounds.union(geometry.boundingBox);
        assert.equal(geometry.index, null);
        assert.equal(
          geometry.attributes.position.count,
          geometry.attributes.industrialCoord.count,
        );
        for (const [key, attribute] of Object.entries(geometry.attributes)) {
          assert.ok(attribute.array.every(Number.isFinite));
          assert.deepEqual(
            attribute.array,
            second.prototypes[name][index].geometry.attributes[key].array,
          );
        }
        triangles += geometry.attributes.position.count / 3;
        geometry.addEventListener('dispose', () => {
          assert.ok(!released.has(geometry));
          released.add(geometry);
        });
        count++;
      }
      assert.equal(bounds.min.y, 0, name);
      assert.ok(bounds.max.y >= 75 && bounds.max.y <= 110, name);
      assert.ok(bounds.max.x <= 28 && bounds.min.x >= -28, name);
      assert.ok(triangles < 2500, name);
    }
    first.dispose();
    first.dispose();
    assert.equal(released.size, count);
    assert.ok(palette.every((material) => !released.has(material)));
    assert.throws(() => createConvoyMachinery({}), /industrial finish/);
  } finally {
    first.dispose();
    second.dispose();
    kit.dispose();
  }
});
