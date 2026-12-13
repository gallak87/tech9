import * as T from 'three';

// One small lateen-rigged cutter, keel through the local water plane.
// Overlapping, cambered strips keep the sails lit even in silhouette.
export function createReservoirCutter() {
  const positions = [],
    colors = [],
    index = [];
  function quad(a, b, c, d, tone) {
    const base = positions.length / 3,
      color = new T.Color(tone);
    for (const p of [a, b, c, d]) {
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const fair = '#fff3d7',
    dark = '#143335',
    stripe = '#bc5c29';
  const frames = [
    [-12, 0.16, 2.7],
    [-7, 2.44, 2],
    [0, 3.1, 1.82],
    [6, 2.84, 1.94],
    [10, 1.76, 2.3],
  ];
  for (let i = 1; i < frames.length; i++) {
    const [z, w, h] = frames[i - 1],
      [zz, ww, hh] = frames[i];
    for (const side of [1, -1]) {
      const a = [side * w, h, z],
        b = [side * ww, hh, zz];
      quad(a, b, [side * ww * 0.7, -1, zz], [side * w * 0.7, -1, z], dark);
      quad(a, b, [side * ww, hh + 0.38, zz], [side * w, h + 0.38, z], fair);
      quad([0, h, z], a, b, [0, hh, zz], '#ce9052');
    }
  }
  quad([1.76, 2.3, 10], [-1.76, 2.3, 10], [-1, -1, 10], [1, -1, 10], dark);
  for (const s of [-1, 1]) {
    quad(
      [-0.18, 2, s * 0.17],
      [0.18, 2, s * 0.17],
      [0.085, 31, s * 0.08],
      [-0.085, 31, s * 0.08],
      dark,
    );
    quad(
      [s * 0.18, 2, -0.17],
      [s * 0.18, 2, 0.17],
      [s * 0.085, 31, 0.08],
      [s * 0.085, 31, -0.08],
      dark,
    );
  }
  for (const [foot, head, reach] of [
    [4, 30, 12],
    [3, 23, -10],
  ]) {
    const point = (u, v) => [
      0.23 + (1 - v) * (Math.sin(u * Math.PI) * 2 + u * 2.25),
      foot + v * (head - foot) + u * (1 - v) * 1.6,
      (1 - v) * u * reach,
    ];
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 10; j++) {
        const a = i / 6,
          b = (i + 1) / 6,
          c = j * 0.099,
          d = (j + 1) * 0.099;
        quad(
          point(a, c),
          point(b, c),
          point(b, d),
          point(a, d),
          j === 7 || j === 0 ? stripe : i === 0 ? '#e6ceb0' : fair,
        );
      }
  }
  // Broken foam and contact darkening stay within the curved waterline.
  for (const side of [-1, 1]) {
    const bank = (x, z) => [side * x, 0.12, z];
    quad(bank(0, -12), bank(3.55, -2), bank(3.35, 9), bank(0, 12), '#13575b');
    quad(bank(0.1, -12), bank(1, -11), bank(5, 2), bank(4.1, 1), '#a8dbcd');
    quad(bank(4.7, 4), bank(5.35, 5), bank(8, 16), bank(7.5, 15), '#7cbfb4');
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
