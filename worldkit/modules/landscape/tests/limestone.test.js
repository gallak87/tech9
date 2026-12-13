import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Triangle, Vector3 } from 'three';
import {
  createLimestoneSpur,
  createFoldedRange,
  cutReservoir,
} from '@worldkit/environment/landscape';

for (const create of [createLimestoneSpur, createFoldedRange]) {
  test(
    create.name +
      ' produces reproducible solid relief with upward peaks and buried roots',
    (t) => {
      const [a, b] = [1, 2].map(() => create({ seed: 73 }));
      t.after(() => {
        a.dispose();
        b.dispose();
      });
      a.computeBoundingBox();
      assert.ok(a.boundingBox.min.y < 0 && a.boundingBox.max.y > 0);
      assert.deepEqual(
        a.attributes.position.array,
        b.attributes.position.array,
      );
      for (const key of ['position', 'normal', 'color']) {
        assert.equal(a.attributes[key].count, a.attributes.position.count);
        assert.ok(a.attributes[key].array.every(Number.isFinite));
      }
    },
  );
}

test('Reservoir and banks meet exactly and occupy disjoint areas on either diagonal', (t) => {
  for (const indices of [
    [0, 1, 2, 2, 1, 3],
    [0, 1, 3, 0, 3, 2],
  ]) {
    const water = new BufferGeometry();
    t.after(() => water.dispose());
    const positions = [0, 1, 0, 0, 1, 1, 1, -1, 0, 1, -1, 1];
    const land = cutReservoir(
      { positions, colors: new Array(12).fill(1), indices },
      water,
      0,
    );
    const wet = water.attributes.position;
    assert.equal(positions.length, 7 * 3);
    const point = (i) => new Vector3().fromArray(positions, 3 * i);
    const liquid = (i) => new Vector3().fromBufferAttribute(wet, i);
    for (const i of land) assert.ok(point(i).x <= 0.5);
    for (let i = 0; i < wet.count; i++) {
      assert.equal(liquid(i).y, 0);
      assert.ok(liquid(i).x >= 0.5);
    }
    function area(count, get) {
      let total = 0;
      for (let i = 0; i < count; i += 3) {
        const triangle = new Triangle(get(i), get(i + 1), get(i + 2));
        assert.ok(triangle.getNormal(new Vector3()).y > 0);
        total += triangle.getArea();
      }
      return total;
    }
    assert.equal(area(wet.count, liquid), 0.5);
    assert.ok(
      Math.abs(area(land.length, (i) => point(land[i])) - Math.sqrt(5) / 2) <
        1e-6,
    );
  }
});
