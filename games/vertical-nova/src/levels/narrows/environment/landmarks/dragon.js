import * as T from 'three';
import { assembly, turn } from './assembly.js';

const jade = 0x03d8ad,
  deep = 0x035650,
  gold = 0xffa42a,
  red = 0xfe2c32;
const ivory = 0xffe7a0,
  black = 0x170b20;

// The figurehead faces up the approach (+Z). Local origin at the eye line.
// Two asymmetric views, the mouth from the freeway and the horns from above.
function mask() {
  const { oval, stem, build } = assembly();
  oval(0, -1, 0, 13, 12, 10, deep, 0.45);
  oval(0, 2, 3, 10, 11, 8, jade, 0.34);
  oval(0, -11, 6, 9.8, 8.5, 7.8, 0x450321, 0.4);
  oval(0, -17, 9, 8.8, 3.8, 9, deep, 0.7, 0.1);
  oval(0, -15, 10, 8.2, 2.5, 8.4, red, 0.74, 0.11);
  oval(0, -15, 12, 4.6, 1.5, 5.9, 0xff4568, 0.58, 0.24);
  oval(0, -5, 10, 8.8, 4, 8, jade, 0.53);
  oval(0, -3, 15, 8.4, 3.5, 4, gold, 0.8);
  for (let side of [-1, 1]) {
    // Mirrored pieces retain their winding.
    const x = (v) => v * side;
    const curl = (points, ...args) =>
      stem(
        points.map(([a, b, c]) => [x(a), b, c]),
        ...args,
      );
    // Forked antlers with narrow lit tips. The crimson mane fans behind them.
    for (let i = 0; i < 8; i++) {
      const a = -0.87 + i * 0.33,
        y = Math.cos(a),
        u = Math.sin(a),
        d = i % 2 ? 29 : 34;
      curl(
        [
          [4 + 7 * u, 6 * y, 0],
          [5 + 16 * u, 16 * y, -2],
          [6 + 22 * u, 22 * y, -7],
          [8 + d * u, d * y, -14],
        ],
        4.7,
        i % 2 ? 0xed1749 : 0xff4914,
        0.63,
        0.08,
      );
      curl(
        [
          [4 + 9 * u, 7 * y, 4],
          [6 + 15 * u, 16 * y, 1],
          [7 + 22 * u, 22 * y, -5],
          [8 + d * u, d * y, -14],
        ],
        1.25,
        gold,
        2.2,
        0.05,
      );
    }
    curl(
      [
        [6, 7, 3],
        [12, 16, 4],
        [12, 24, 4],
        [17, 31, -3],
        [19, 41, -8],
      ],
      2.45,
      gold,
      1.57,
      0.09,
    );
    curl(
      [
        [12, 20, 4],
        [20, 25, -2],
        [23, 35, -6],
      ],
      1.6,
      ivory,
      1.45,
      0.06,
    );
    curl(
      [
        [12, 23, 4],
        [9, 28, 1],
        [10, 33, -2],
      ],
      1.4,
      gold,
      1.5,
      0.07,
    );
    curl(
      [
        [8, 3, 1],
        [18, 8, -5],
        [24, 14, -14],
      ],
      3.5,
      jade,
      0.5,
      0.06,
    );
    // Flame cheeks, beard, sweeping whiskers.
    for (let i = 0; i < 4; i++) {
      const h = -4 * i;
      curl(
        [
          [10, h + 1, 4],
          [16, h - 2, -1],
          [22 - i, h - 2.5, -3],
          [31 - 3 * i, h + 4, -5],
        ],
        4.2,
        red,
        0.74,
        0.1,
      );
      curl(
        [
          [9, h, 7],
          [16, h - 1, 3],
          [22 - i, h - 2, -1],
          [31 - 3 * i, h + 4, -5],
        ],
        1.8,
        gold,
        1.43,
        0.05,
      );
      curl(
        [
          [7 - i * 2, -16, 13],
          [9 - i * 2, -24, 12],
          [9 - i * 2, -26 - i * 2, 9],
          [12 - i * 3, -30 - i * 2, 5],
        ],
        1.7,
        i % 2 ? gold : red,
        0.96,
        0.05,
      );
    }
    curl(
      [
        [6, -4, 16],
        [14, -6, 15],
        [22, -15, 12],
        [36, -17, 4],
        [45, -5, -5],
        [52, -4, -22],
        [56, -10, -28],
      ],
      1.12,
      ivory,
      3,
      0.13,
      36,
    );
    curl(
      [
        [6, -4, 15],
        [14, -8, 14],
        [21, -18, 11],
        [31, -21, 6],
        [39, -16, 2],
      ],
      0.51,
      gold,
      2.4,
      0.08,
    );
    // Gold-rimmed sockets, glowing eyes and slit pupils.
    oval(x(7.1), 0.7, 8.7, 5.3, 5.1, 3.4, gold, 1);
    oval(x(7.1), 0.8, 9.4, 4.8, 4.6, 3.2, black);
    oval(x(6.8), 0.7, 10.4, 3.65, 3.46, 2.9, 0xff6312, 1.6);
    oval(x(6.65), 0.68, 10.9, 3.1, 2.98, 2.73, 0xffe277, 2.55);
    oval(x(6.2), 0.7, 12.8, 1.22, 2.76, 1.1, black, 0, 0, 0, x(-0.22));
    oval(x(6.6), 1.9, 13.8, 0.45, 0.48, 0.4, ivory, 5);
    curl(
      [
        [1, 0.95, 11.4],
        [5, 3.9, 11.6],
        [12, 6.8, 9.6],
        [18, 13, 7.6],
      ],
      2.27,
      red,
      1.1,
      0.09,
    );
    curl(
      [
        [1, 1.8, 12.8],
        [5, 4.45, 12.9],
        [12, 7.3, 9.9],
        [18, 13, 7.6],
      ],
      1.05,
      gold,
      2.4,
      0.09,
    );
    oval(x(4.05), -2.7, 16, 3.4, 2.8, 3.4, deep, 0.9);
    oval(x(4.05), -2.1, 18.2, 1.92, 1.6, 1.28, black, 0, -0.3, 0, x(0.32));
    curl(
      [
        [0, -7, 17],
        [6, -7, 15],
        [10, -5, 10],
        [14, -5, 7],
        [18, -1, 5],
      ],
      1.35,
      gold,
      1.2,
      0.18,
    );
    curl(
      [
        [0, -18, 17],
        [5, -18, 16],
        [8, -15, 13],
        [10, -9, 7],
      ],
      1.3,
      gold,
      1.12,
      0.65,
    );
    for (let i = 0; i < 3; i++) {
      const a = 1.15 + i * 2.37;
      const long = i === 2;
      curl(
        [
          [a, -7, 16 - i * 0.55],
          [a + 0.3, -8, 16 - i * 0.5],
          [a + 0.15, long ? -13 : -10, 16.6 - i * 0.5],
        ],
        long ? 1.4 : 1.13,
        ivory,
        1.46,
        0.04,
        6,
      );
      curl(
        [
          [a, -16.3, 16 - i * 0.55],
          [a + 0.4, -15.2, 16.5 - i * 0.5],
          [a + 1, i === 2 ? -11.3 : -13.3, 17.1 - i * 0.5],
        ],
        1.06,
        ivory,
        1.26,
        0.02,
        6,
      );
    }
  }
  return build();
}

function coil() {
  const { fit, stem, build } = assembly();
  // Separate the belly, enamel plates and raised spine on the lantern body.
  // The armour overlaps like shingles. Each radial panel is a single fold.
  function point(t, angle, relief = 0) {
    const a = -turn * 2.42 * t;
    const r = 10.4 * (1 - t ** 4) + relief;
    const offset = 45 + r * Math.cos(angle);
    return [
      offset * Math.sin(a),
      144 + t * 176 + 6 * Math.sin(2 * a) + r * Math.sin(angle),
      offset * Math.cos(a),
    ];
  }
  const n = 128;
  const knots = Array.from({ length: n + 1 }, (_, i) =>
    point(i / n, 0, -10.4 * (1 - (i / n) ** 4)),
  );
  stem(knots, 6.5, deep, 0.45, 0.4, 256, 12);
  const plate = new T.BufferGeometry();
  const p = new T.BufferAttribute(new Float32Array(18), 3);
  plate.setAttribute('position', p);
  plate.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 1]);
  for (let i = 0; i < n; i++) {
    const t = i / n,
      peak = point(t, Math.PI * 0.5);
    if (i % 2 === 0) {
      const top = point(t + 0.01, Math.PI * 0.5, (1 - t) * 7 + 1.5);
      stem([peak, top], 2.85, red, 0.92, 0.06, 2, 6);
    }
    for (let j = 0; j < 16; j++) {
      const u = (j / 16) * turn,
        w = turn / 16,
        v = i + (j % 2) * 0.5;
      for (const [k, [a, b, c]] of [
        [0.65, 0.5, 1.22],
        [0, 0, 0],
        [0, 1, 0],
        [1.08, 1, 0.35],
        [1.53, 0.5, 0.57],
        [1.08, 0, 0.35],
      ].entries()) {
        p.setXYZ(k, ...point((v + a) / n, u + w * b, c));
      }
      plate.computeVertexNormals();
      const belly = j >= 9 && j <= 14;
      fit(
        plate,
        belly ? ((i + j) % 2 ? gold : 0xff7d18) : (i + j) % 2 ? 0x01a897 : jade,
        belly ? 0.7 : 0.43,
      );
    }
  }
  plate.dispose();
  for (let j of [0, 4, 9, 15]) {
    const edge = knots.map((_, i) => point(i / n, (j * turn) / 16, 1.2));
    stem(edge, j === 4 ? 1.27 : 0.6, j === 4 ? red : ivory, 1.8, 0.1, 240, 5);
  }
  return build();
}

function skyscraper() {
  const { box, fit, build } = assembly();
  for (const [top, bottom, height, y, color, light] of [
    [35, 36, 305, 152.5, 0x142249, 0.35],
    [35, 35, 2, 306, gold, 1.6],
    [28, 35, 19, 316, 0x025462, 0.71],
    [27, 27, 1, 326, ivory, 2],
    [18, 25, 18, 335, deep, 0.32],
    [16, 17, 2, 345, gold, 1.6],
    [3, 16, 34, 363, 0x146479, 0.6],
    [0.15, 1.8, 37, 392, red, 2],
  ]) {
    const g = new T.CylinderGeometry(top, bottom, height, 12).translate(
      0,
      y,
      0,
    );
    fit(g, color, light);
    g.dispose();
  }
  for (let k = 0; k < 12; k++) {
    const a = (turn * (k + 0.5)) / 12;
    const panel = (x, y, z, ...params) =>
      box(
        x * Math.cos(a) + z * Math.sin(a),
        y,
        z * Math.cos(a) - x * Math.sin(a),
        ...params,
        0,
        a,
      );
    panel(-9, 152, 34.8, 1.3, 304, 1.1, 0x93453d, 0.25);
    panel(-9, 152, 35.4, 0.3, 304, 0.25, gold, 0.96);
    for (let i = 0; i < 61; i++) {
      panel(0, i * 5 + 1, 34.94, 17.7, 1.5, 0.44, 0x111426, 0.42);
      const lit = Math.sin(44.1 * i + 23.2 * k);
      panel(
        lit * 3,
        i * 5 + 3.6,
        34.96,
        10.3,
        2.4,
        0.12,
        lit > 0.55 ? 0xffac75 : 0x227e86,
        lit > 0.55 ? 0.52 : 0.18,
      );
    }
  }
  return build();
}

export function createDragon(material) {
  const tower = new T.Group();
  tower.name = 'Dragon pearl / Kowloon';
  tower.position.set(-800, 0, 515);
  tower.add(new T.Mesh(skyscraper(), material), new T.Mesh(coil(), material));
  const head = new T.Mesh(mask(), material);
  head.position.set(1, 145, 42);
  head.rotation.set(0.16, 0.24, -0.06);
  tower.add(head);
  return tower;
}
