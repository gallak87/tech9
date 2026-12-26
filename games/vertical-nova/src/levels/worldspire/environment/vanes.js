import * as T from 'three';
import { framePoint } from '../../../track/frames.js';

// Only the outside of each bank carries the high flutes. Each run tapers
// away ahead of the next vista. Stations fall midway between bridge clasps.
const combs = [
  [1, [4651, 4729, 4781, 4833, 4885], [21, 32, 42, 37, 24]],
  [-1, [5015, 5067, 5119, 5171, 5249], [24, 37, 42, 32, 19]],
  [
    -1,
    [18223, 18301, 18353, 18405, 18457, 18509, 18561],
    [18, 31, 42, 49, 45, 32, 19],
  ],
  [
    1,
    [24255, 24333, 24411, 24463, 24515, 24567, 24645],
    [18, 21, 28, 34, 30, 23, 18],
  ],
];

export function createVanes(track) {
  const positions = [],
    colors = [],
    indices = [];
  const bronze = new T.Color('#ad734d'),
    gold = new T.Color('#ffcf89');
  const jade = new T.Color('#90f6d8'),
    ivory = new T.Color('#f7e6c5');
  const black = new T.Color('#231d2a'),
    stone = new T.Color('#554052');
  // Deep jade channels between rolled bronze lips. The two cheeks fold
  // into a long trailing edge instead of presenting a flat wall on exit.
  const flute = [
    [-1, -0.2, ivory],
    [-0.83, -0.78, bronze],
    [-0.59, -1, gold],
    [-0.46, -1, black],
    [-0.31, -0.67, jade],
    [0.15, -0.67, stone],
    [0.31, -0.99, gold],
    [0.55, -0.99, bronze],
    [0.91, -0.52, stone],
    [1, 0.06, bronze],
    [0.36, 0.84, ivory],
    [-0.3, 0.91, stone],
  ];
  const shoe = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const caps = new Map();
  for (const outline of [flute, shoe])
    caps.set(
      outline,
      T.ShapeUtils.triangulateShape(
        outline.map(([x, z]) => new T.Vector2(x, z)),
        [],
      ),
    );
  for (const [side, stations, heights] of combs) {
    stations.forEach((s, i) => {
      const f = track.sample(s);
      function face(paint, ...points) {
        const k = positions.length / 3;
        for (const p of side === 1 ? points : points.reverse()) {
          positions.push(p.x, p.y, p.z);
          colors.push(paint.r, paint.g, paint.b);
        }
        indices.push(k, k + 1, k + 2);
        if (points.length === 4) indices.push(k, k + 2, k + 3);
      }
      // Rows give outboard offset, height, sweep and two half-widths.
      function loft(section, rows, cap) {
        const loops = rows.map(([x, y, z, w, d]) =>
          section.map(([u, v]) =>
            framePoint(f, side * (track.width / 2 + x + u * w), y, z + v * d),
          ),
        );
        for (let j = 0; j < section.length; j++) {
          const next = (j + 1) % section.length;
          for (let row = 1; row < loops.length; row++) {
            const a = loops[row - 1],
              b = loops[row];
            face(section[j][2] ?? cap, a[j], b[j], b[next], a[next]);
          }
        }
        const top = loops.at(-1),
          base = loops[0];
        for (const [i, j, k] of caps.get(section)) {
          face(cap, base[i], base[j], base[k]);
          face(cap, top[k], top[j], top[i]);
        }
      }
      // A bronze saddle engages the underside of the black ceramic keel.
      loft(
        shoe,
        [
          [2, -6, 0, 5.8, 8],
          [10, -1, 0, 5.7, 7],
        ],
        bronze,
      );
      loft(
        shoe,
        [
          [10, -1.1, 0, 5.8, 7.2],
          [10, 2.6, 0, 5.6, 7.2],
        ],
        black,
      );
      loft(
        shoe,
        [
          [10, 1.3, 0, 6, 7.6],
          [10, 1.95, 0, 6, 7.6],
        ],
        gold,
      );
      const h = heights[i],
        sweep = h * 0.42;
      loft(
        flute,
        [
          [10, 2.5, 0, 5.1, 6.9],
          [12, h * 0.33, sweep * 0.11, 5.1, 5.9],
          [10, h * 0.62, sweep * 0.34, 4.1, 5.1],
          [5, h * 0.84, sweep * 0.64, 3.3, 4.2],
          [5 - h * 0.26, h, sweep, 1.5, 2.1],
        ],
        gold,
      );
      // Short outboard barb sharing the main stem.
      loft(
        flute,
        [
          [13, 2.5, 0, 2, 4],
          [16, h * 0.32, sweep * 0.18, 2.6, 4.2],
          [16, h * 0.51, sweep * 0.42, 2, 3.1],
          [13, h * 0.69, sweep * 0.64, 0.81, 1.2],
        ],
        gold,
      );
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({
    name: 'Worldspire / bronze and jade flutes',
    roughness: 0.43,
    metalness: 0.33,
    vertexColors: true,
  });
  const mesh = new T.Mesh(g, m);
  mesh.name = m.name;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
