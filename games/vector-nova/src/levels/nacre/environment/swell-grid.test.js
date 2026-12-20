import assert from 'node:assert/strict';
import test from 'node:test';
import { tessellateSwell } from './swell-grid.js';

test('adjoining swell tiles share every edge and cover the complete water plane', () => {
  const center = { x: 151, z: -70 };
  const track = { length: 1, sample: () => ({ position: center }) };
  for (const low of [false, true]) {
    const columnCount = 141;
    const rowCount = 78;
    const xs = Array.from(
      { length: columnCount },
      (_, i) => (i - 22) * (low ? 12 : 8),
    );
    const zs = Array.from(
      { length: rowCount },
      (_, i) => (i - 37) * (low ? 12 : 8),
    );
    const count = columnCount * rowCount;
    const edges = new Set();
    const indices = [];
    const x = (v) => xs[v % columnCount];
    const z = (v) => zs[Math.floor(v / columnCount)];
    const detail = new Float32Array(count * 3);
    tessellateSwell(track, center, xs, zs, detail, indices, low);
    assert.ok(indices.length < (columnCount - 1) * (rowCount - 1) * 6);
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.slice(i, i + 3);
      const twiceArea =
        (z(b) - z(a)) * (x(c) - x(a)) - (x(b) - x(a)) * (z(c) - z(a));
      assert.ok(twiceArea > 0);
      area += twiceArea / 2;
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        if (edges.delete(v * count + u)) continue;
        assert.ok(!edges.has(u * count + v));
        edges.add(u * count + v);
      }
    }
    assert.equal(area, (xs.at(-1) - xs[0]) * (zs.at(-1) - zs[0]));
    for (const edge of edges) {
      const u = Math.floor(edge / count);
      const v = edge % count;
      assert.ok(
        (x(u) === x(v) && [xs[0], xs.at(-1)].includes(x(u))) ||
          (z(u) === z(v) && [zs[0], zs.at(-1)].includes(z(u))),
        'Only the outer perimeter may have an unmatched edge',
      );
    }
  }
});
