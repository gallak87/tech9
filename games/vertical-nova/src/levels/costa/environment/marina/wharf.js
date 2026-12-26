import {
  pearl,
  ivory,
  ink,
  silver,
  navy,
  glass,
  teak,
  amber,
  red,
  turn,
} from './yard.js';
import { yacht } from './fleet.js';

const sandstone = 0xe7c699,
  brick = 0xa66240,
  paving = 0xffe3b5;

// Cut the promenade slightly into the cliff along each berth so that the
// revetment finishes against the actual rock, even on the bay's inside curve.
function quay(kit, land, z, span, depth) {
  let low = Infinity,
    high = -Infinity;
  for (let t = -span / 2; t <= span / 2; t += 2) {
    const x = land.shore(z + t);
    low = Math.min(low, x);
    high = Math.max(high, x);
  }
  const front = low - depth,
    w = high - front + 12;
  kit.lot(front, 0, z);
  kit.box(brick, w / 2, 0.41, 0, w, 2.14, span);
  kit.box(sandstone, w / 2, 1.43, 0, w + 0.42, 1.26, span + 0.3);
  kit.box(paving, w / 2, 2.14, 0, w + 0.8, 0.18, span + 0.78);
  return front;
}

function pontoon({ box, pole }, length, width, z) {
  box(0x665852, -length / 2, 0.72, z, length, 1.15, width);
  box(teak, -length / 2, 1.36, z, length + 0.65, 0.24, width + 0.53);
  box(navy, -length / 2, 0.94, z, length + 0.3, 0.38, width + 0.29);
  for (let d = 4; d < length; d += 12) {
    for (const side of [-1, 1]) {
      const x = -d,
        sideZ = z + (width / 2 + 0.18) * side;
      pole(0x63432c, x, -0.45, sideZ, 2.72, 0.34, 0.34, 4);
      pole(pearl, x, 2.27, sideZ, 0.36, 0.36, 0.36, 4);
    }
  }
}

export function berths(kit, marks, land, z, scales, spacing = 24, reach = 0) {
  const span = scales.length * spacing + 14;
  const front = quay(kit, land, z, span, 10 + reach);
  for (const [i, scale] of scales.entries()) {
    const along = (i - (scales.length - 1) / 2) * spacing;
    kit.lot(front, 0, z);
    pontoon(kit, scale * 52, 3, along - spacing * 0.43);
    const x = front - 37.5 * scale - 4;
    kit.lot(x, 0, z + along, Math.PI, scale);
    yacht(kit, [ivory, pearl, navy, 0x78b0c3][i % 4], i % 2 ? amber : red);
    marks.at(x, z + along, Math.PI, 75 * scale, 14.66 * scale);
  }
}

// The beacon's wide red bands make the breakwater visible on the banked
// approach. Keep it below the road deck and off the two shipping lanes.
export function mole(kit, land, z, length) {
  const x = quay(kit, land, z, 17, 8);
  kit.box(0x98704c, -length / 2, 0.79, 0, length, 2.95, 15.34);
  kit.box(paving, -length / 2, 2.32, 0, length, 0.53, 16.05);
  for (let i = 4; i < length - 12; i += 13)
    kit.box(sandstone, -i, 3.07, 0, 1.7, 1.49, 16.83);
  kit.lot(x - length + 4, 0, z);
  const { pole } = kit;
  pole(ink, 0, -0.5, 0, 1.62, 13, 12, 12);
  pole(sandstone, 0, 1.12, 0, 2.55, 12, 11, 12);
  pole(paving, 0, 3.67, 0, 0.47, 11.66, 11.66, 12);
  for (let i = 0; i < 5; i++)
    pole(
      i % 2 ? red : pearl,
      0,
      4.14 + 4.4 * i,
      0,
      4.4,
      6.15 - 0.46 * i,
      5.69 - 0.46 * i,
      12,
    );
  pole(navy, 0, 26.14, 0, 1.07, 4.06, 5.86, 12);
  pole(silver, 0, 27.21, 0, 0.39, 5.91, 5.91, 12);
  pole(glass, 0, 27.6, 0, 4.96, 3.5, 3.5, 12);
  pole(red, 0, 32.56, 0, 2.56, 4.45, 0.7, 12);
  pole(silver, 0, 35.12, 0, 3.88, 0.24, 0.13, 6);
  for (let i = 0; i < 8; i++) {
    const a = (i * turn) / 8;
    for (const y of [11.04, 19.84]) {
      const r = 5.54 - (y - 11) * 0.105;
      kit.box(navy, Math.cos(a) * r, y, Math.sin(a) * r, 1.21, 1.85, 1.21);
    }
    pole(
      pearl,
      3.46 * Math.cos(a),
      27.56,
      3.46 * Math.sin(a),
      5.05,
      0.21,
      0.21,
      4,
    );
  }
}

function umbrella({ pole, face, box }, x, z, color) {
  const point = (k, r, h) => [
    x + r * Math.cos((turn * k) / 12),
    h,
    z + r * Math.sin((turn * k) / 12),
  ];
  pole(ivory, x, 2.23, z, 4.32, 0.13, 0.1, 4);
  for (let k = 0; k < 12; k++) {
    const paint = k % 2 ? pearl : color;
    face(paint, [x, 6.61, z], point(k, 2.99, 5.52), point(k + 1, 2.99, 5.52));
    face(
      paint,
      point(k, 2.99, 5.52),
      point(k + 1, 2.99, 5.52),
      point(k + 0.5, 2.91, 4.99),
    );
    face(
      0xbe8e62,
      [x + 0.52, 2.27, z + 0.39],
      point(k, 2.86, 2.27),
      point(k + 1, 2.86, 2.27),
    );
  }
  // Two cream chaises angled back from a stripe of shade.
  for (const side of [-1, 1]) {
    const w = z + 1.67 * side;
    box(0xb97647, x - 0.18, 2.57, w, 4.05, 0.51, 1.67);
    box(ivory, x - 0.24, 2.93, w, 4.23, 0.32, 1.6);
    face(
      pearl,
      [x + 0.77, 3.08, w - 0.79],
      [x + 0.77, 3.08, w + 0.79],
      [x + 1.87, 3.98, w + 0.79],
      [x + 1.87, 3.98, w - 0.79],
    );
    box(color, x - 1.58, 3.02, w, 0.59, 0.24, 1.66);
  }
}

export function lido(kit, land, z, accent) {
  const x = quay(kit, land, z, 99, 38);
  const { box } = kit;
  box(teak, 16, 2.26, -41, 31, 0.09, 12);
  box(pearl, 18, 2.71, 1, 16, 0.95, 58);
  box(0x168999, 18, 3.18, 1, 14.76, 0.13, 56.68);
  box(0x30d6dc, 18, 3.21, 1, 13.87, 0.18, 55.95);
  for (let i = 0; i < 9; i++) {
    umbrella(kit, 4.37, i * 9.61 - 32, accent);
    umbrella(kit, 31.29, i * 9.61 - 32, accent);
  }
  kit.lot(x, 0, z - 42);
  pontoon(kit, 27, 6, 0);
  box(teak, -27, 1, 0, 12, 1.85, 13.4);
  box(ivory, -25, 2.04, 0, 1.6, 0.37, 13.56);
  for (const side of [-1, 1]) {
    box(pearl, -30, 2.02, side * 5.54, 5.8, 0.37, 0.46);
    box(accent, -30.55, 2.21, side * 5.54, 3.9, 0.19, 0.49);
  }
}
