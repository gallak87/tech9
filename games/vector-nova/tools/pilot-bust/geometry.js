import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { sin, cos } = Math;

// Millimetres, jacket front facing +Z. Contour rows run from bottom to top.
// Each station gives height, half-width, depth and fore/aft offset.
export function contour(rows, v) {
  const index = Math.min(rows.length - 2, Math.floor(v));
  return rows[index].map((a, i) =>
    T.MathUtils.lerp(a, rows[index + 1][i], v - index),
  );
}
export function ring([y, w, d, z], angle) {
  return [w * sin(angle), y, z + d * cos(angle)];
}
export function surface(cols, rows, point) {
  const positions = [],
    uv = [],
    indices = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      positions.push(...point(j / cols, i / rows));
      uv.push(j / cols, i / rows);
      if (i && j) {
        const d = i * (cols + 1) + j,
          a = d - cols - 2;
        indices.push(a, a + 1, d, a, d, d - 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Batch by material. The preview owns the merged buffers.
export function assembly(group, life) {
  const parts = new Map();
  function add(g, material) {
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(g);
  }
  function tube(m, points, r) {
    const c = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    add(new T.TubeGeometry(c, Math.max(8, points.length * 2), r, 6, false), m);
  }
  function finish() {
    for (const [material, geos] of parts) {
      const merged = mergeGeometries(geos);
      group.add(new T.Mesh(life.own(merged), material));
      for (const g of geos) g.dispose();
    }
    parts.clear();
  }
  return { add, tube, finish };
}
