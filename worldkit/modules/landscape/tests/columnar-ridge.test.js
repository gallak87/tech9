import test from 'node:test';
import assert from 'node:assert/strict';
import { createColumnarRidge } from '@worldkit/environment/landscape';

test('columnar ridge geometry is reproducible, closed and rooted at unit scale', (t) => {
  const build = () => {
    const geometry = createColumnarRidge({
      seed: 413,
      columns: 13,
      crown: 0.53,
    });
    t.after(() => geometry.dispose());
    return geometry;
  };
  const geometry = build();
  const { position, color } = geometry.attributes;
  assert.deepEqual(position.array, build().attributes.position.array);
  assert.equal(color.count, position.count);
  geometry.computeBoundingBox();
  assert.equal(geometry.boundingBox.min.y, 0);
  assert.equal(geometry.boundingBox.max.y, 1);

  // Collision cooks every column as a solid. Each edge must occur in
  // opposite directions even where the face normals have split vertices.
  const open = new Set();
  const key = (i) =>
    [position.getX(i), position.getY(i), position.getZ(i)].join(',');
  for (let i = 0; i < position.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = key(i + k),
        b = key(i + ((k + 1) % 3));
      assert.notEqual(a, b);
      if (!open.delete(b + '/' + a)) {
        assert.ok(!open.has(a + '/' + b));
        open.add(a + '/' + b);
      }
    }
  }
  assert.equal(open.size, 0);
});
