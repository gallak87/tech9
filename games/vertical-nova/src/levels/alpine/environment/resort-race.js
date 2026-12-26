import { seededRandom } from '../../../track/geometry.js';
import { PANEL, BANNER, COAT, HOOD, LIGHT } from './resort-batch.js';

const red = 0xe30b28,
  snow = 0xebf2fc,
  steel = 0x455463;
const coats = [
  0x384677, 0x27374d, 0x151f2e, 0x982e31, 0xd42925, 0x115872, 0x2c2b33,
  0xe49724,
];
const caps = [0xffffff, 0x184d7b, 0xdb151a, 0xffbf33, 0xb7c4d2];

// Narrow winter championship banners with a slightly billowed fabric profile.
// Local X is across the direction of travel, the pole is by the road.
export function flags({ box, place, face }, site) {
  const side = site.offset > 0 ? 1 : -1;
  place(site, (side * Math.PI) / 2);
  const y = site.bottom - site.y;
  box(0, y, 0, 0.84, -y + 3, 0.84, steel);
  if (y < -20) {
    box(-side * 1.58, 0.17, 0, 4.3, 1.14, 2.14, steel);
    box(-side * 1.58, 1.31, 0, 4.37, 0.19, 2.2, snow);
    box(0, y, 0, 2.37, -y - 7.15, 2.37, 0x8690a2, PANEL);
    box(0, -7.23, 0, 2.67, 0.68, 2.67, red);
  }
  box(0, 3, 0, 0.28, 17.5, 0.28, 0x9babb3);
  box(side * 2.65, 19.93, 0, 5.66, 0.23, 0.25, steel);
  box(0, 20.39, 0, 0.49, 0.39, 0.49, red);
  const count = 8,
    point = (i, top) => [
      side * (0.18 + (5.3 * i) / count),
      top ? 19.91 : 3.2 + 0.46 * Math.sin(0.84 * i),
      0.38 * Math.sin(i * 1.3) * (top ? 0.19 : 1),
    ];
  for (let i = 0; i < count; i++) {
    const a = point(i, false),
      b = point(i + 1, false),
      c = point(i + 1, true),
      d = point(i, true);
    face(a, b, c, d, red, BANNER, 1 / count, 1, i / count);
    face(b, a, d, c, red, BANNER, 1 / count, 1, 1 - (i + 1) / count);
  }
}

function spectator(face, x, y, z, rng) {
  const coat = coats[Math.floor(rng() * coats.length)],
    hat = caps[Math.floor(rng() * caps.length)];
  const h = 1.13 + rng() * 0.42;
  const wide = 0.21 + rng() * 0.09;
  const lean = (rng() - 0.5) * 0.31;
  const rings = [
    [0, wide * 0.81],
    [h - 0.2, wide],
    [h, 0.134],
    [h + 0.32, 0.117],
  ];
  const point = (i, [v, r]) => [
    x + Math.sin(i * Math.PI * 0.5 + 0.83) * r * 1.48 + (lean * v) / h,
    y + v,
    z + Math.cos(i * Math.PI * 0.5 + 0.83) * r + 0.073 * v,
  ];
  for (let k = 0; k < 4; k++) {
    for (let t = 1; t <= 3; t++) {
      face(
        point(k, rings[t - 1]),
        point(k + 1, rings[t - 1]),
        point(k + 1, rings[t]),
        point(k, rings[t]),
        t === 3 ? hat : coat,
        t === 3 ? HOOD : t === 1 ? COAT : 0,
      );
    }
  }
  face(...[0, 1, 2, 3].map((i) => point(i, rings[3])), hat);
  // A mix of cheering and clapping spectators. Each sleeve is a small
  // tapered triangular prism, held clear of the row in front of it.
  const lifted = rng() < 0.38;
  for (const s of [-1, 1]) {
    if (!lifted && rng() < 0.34) continue;
    const sy = y + h - 0.22;
    const sx = x + lean * 0.8 + s * wide * 0.88;
    const raised = lifted && rng() < 0.83;
    const ex = sx + s * (raised ? 0.22 + rng() * 0.17 : -0.14);
    const ey = sy + (raised ? 0.43 + 0.22 * rng() : -0.16);
    const ez = z + (raised ? 0.27 : 0.66);
    const a = [sx, sy - 0.11, z],
      b = [sx + s * 0.16, sy + 0.044, z + 0.12],
      c = [sx - s * 0.12, sy + 0.12, z + 0.12];
    const d = [ex, ey - 0.055, ez],
      e = [ex + s * 0.08, ey, ez + 0.084],
      f = [ex - s * 0.089, ey + 0.072, ez + 0.068];
    const sleeve = (p, q, r, t) =>
      s > 0 ? face(p, q, r, t, coat) : face(t, r, q, p, coat);
    sleeve(a, b, e, d);
    sleeve(b, c, f, e);
    sleeve(c, a, d, f);
  }
}

export function stand({ box, place, detail, face }, site) {
  place(site);
  const rng = seededRandom(site.seed);
  const { width: w, depth: d, bottom, y } = site;
  box(0, bottom - y, 0, w, y - bottom, d, 0x8292a3, PANEL);
  for (let k = 0; k < 8; k++) {
    const h = 0.9 * (k + 1),
      z = 7 - k * 2;
    box(0, 0, z, w, h, 2, 0x495365);
    box(0, h - 0.3, z + 1.05, w, 0.22, 0.31, 0xa8adb8);
    detail(() => {
      for (let i = 0; i < 35; i++) {
        if (i % 9 === 8 || rng() < 0.16 || k === 0) continue;
        spectator(
          face,
          (i - 17) * 1.16 + rng() * 0.39,
          h,
          z + rng() * 0.63 - 0.16,
          rng,
        );
      }
    });
  }
  box(0, 0, -7.9, w + 0.31, 8.46, 0.82, steel);
  box(0, 8.4, -7.9, w + 0.41, 0.43, 1.05, snow);
  for (let i = -3; i <= 3; i++) {
    const x = i * 6.6;
    box(x, 0.96, 6.51, 0.21, 2.86, 0.21, steel);
    box(x, 8.29, -7.88, 0.19, 2.03, 0.19, steel);
  }
  box(0, 3.82, 6.51, w, 0.21, 0.21, steel);
  box(0, 2.62, 6.51, w, 0.17, 0.17, steel);
  box(0, 10.23, -7.88, w, 0.17, 0.17, steel);
  if (site.lights) {
    box(0, 6, -6.94, 1.14, 23, 1.14, steel);
    box(0, 22, -6.94, 1.22, 2, 1.22, red);
    box(0, 24, -6.94, 1.22, 2, 1.22, snow);
    box(0, 27, -6.94, 12, 4.7, 1.7, steel, PANEL);
    box(0, 31.7, -6.94, 12.26, 0.35, 1.92, snow);
    for (let row = 0; row < 3; row++)
      for (let j = -4; j <= 4; j++) {
        box(
          1.23 * j,
          27.53 + 1.27 * row,
          -6.04,
          0.94,
          1,
          0.21,
          0xffefd4,
          LIGHT,
        );
      }
  }
  box(0, 0.06, 7.93, w + 0.12, 1.33, 0.37, red);
  box(0, 1.35, 7.93, w + 0.18, 0.28, 0.53, snow);
}
