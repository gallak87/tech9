import {
  pearl,
  ivory,
  navy,
  ink,
  silver,
  red,
  aqua,
  glass,
  teak,
  suites,
  ports,
} from './yard.js';

function radome({ pole }, x, y, z, r) {
  // The small radar caps on the yachts project to only a few pixels.
  if (r < 1.1) {
    pole(silver, x, y, z, r * 0.74, r * 0.4, r * 0.46, 4);
    pole(pearl, x, y + r * 0.74, z, 1.18 * r, r * 0.67, r * 0.94, 6);
    pole(pearl, x, y + r * 1.92, z, 0.68 * r, r * 0.94, r * 0.33, 6);
    return;
  }
  pole(silver, x, y, z, r * 0.8, r * 0.38);
  let h = y + r * 0.65;
  for (const [a, b, k] of [
    [0.38, 0.88, 0.43],
    [0.88, 1, 0.47],
    [1, 0.83, 0.53],
    [0.83, 0.46, 0.34],
    [0.46, 0.18, 0.13],
  ]) {
    pole(pearl, x, h, z, k * r, a * r, b * r, 8);
    h += k * r;
  }
}

// The white liner cuts the channel at the second bridge. The chine broadens
// into a projecting bow, then sweeps back into the terraced observation decks.
export function liner(kit) {
  const { shell, deck, box, pole } = kit;
  const keel = [
    [-94, -2, 11],
    [-85, -2, 14],
    [-65, -2, 15],
    [48, -2, 15],
    [64, -2, 14.4],
    [80, -2, 10.2],
    [91, -2, 5.7],
    [100, -2, 0.3],
  ];
  const chine = [
    [-99, 2.2, 12],
    [-92, 2.2, 14],
    [-69, 2.2, 15.8],
    [48, 2.2, 15.8],
    [65, 2.2, 15.3],
    [81, 2.2, 11],
    [94, 2.2, 5.8],
    [101, 2.2, 0.3],
  ];
  const strip = chine.map(([x, y, w]) => [x, y + 0.45, w]);
  const rail = [
    [-102, 9.8, 11],
    [-96, 9.8, 14.6],
    [-79, 9.8, 15.8],
    [53, 9.8, 15.8],
    [69, 9.8, 15.4],
    [84, 10.2, 13],
    [97, 11.8, 7.8],
    [106, 13, 0.3],
  ];
  shell(0x1f435b, keel, chine);
  shell(0xcd4232, chine, strip);
  shell(ports, strip, rail, teak);
  shell(
    pearl,
    rail,
    rail.map(([x, y, w]) => [x, y + 1.24, w]),
    ivory,
  );
  deck(glass, -101, 81, 11, 1.2, 15.1);
  deck(pearl, -101, 82, 12.2, 0.78, 15.38);
  deck(glass, -96, 78, 12.98, 3.85, 12.42);
  // Recessed tender bays and bright, enclosed double-ended rescue boats.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = -74 + i * 14.2;
      deck(0xd04413, x - 6.3, x + 6.3, 13.4, 1.4, 1.63, -0.46, red, 14 * side);
      deck(
        0xff7621,
        x - 5.89,
        x + 5.89,
        14.8,
        0.93,
        1.59,
        1.2,
        ivory,
        14 * side,
      );
      box(silver, x - 6.87, 14.98, 13.94 * side, 0.5, 4.12, 3.12);
      box(ink, x + 0.3, 15.17, 15.61 * side, 8.71, 0.44, 0.09);
    }
    box(pearl, -91, 14.4, 13.55 * side, 10.5, 3.48, 2.2);
    box(pearl, 67, 14.4, 13.14 * side, 14.5, 3.48, 2.5);
    box(glass, 68, 14.74, 14.43 * side, 11.34, 1.22, 0.1);
  }
  for (let i = 0; i < 4; i++) {
    const y = 16.83 + i * 3,
      stern = -97 + 2.6 * i,
      bow = 77 - 1.6 * i;
    deck(pearl, stern, bow, y, 0.48, 15.4);
    deck(suites, stern + 0.67, bow - 0.83, y + 0.48, 2.52, 15.05, 0.38);
  }
  deck(pearl, -88, 72, 28.83, 0.68, 15.64);
  deck(ink, -85, 68, 29.51, 1.1, 14.26);
  deck(pearl, -84, 68, 30.61, 0.4, 14.83, 0.2, teak);
  deck(glass, 45, 71, 31.01, 2.38, 15.05, -1.8);
  deck(pearl, 44.1, 73.6, 33.39, 0.62, 15.6, 0.5);
  deck(ivory, -74, -27, 31.01, 2.68, 11.4);
  // A sculpted funnel flanked by aft-swept glazed fins and four exhausts.
  deck(navy, -54, -30, 33.69, 1.23, 8.98);
  shell(
    0x1b3857,
    [
      [-51, 34.92, 5.7],
      [-31, 34.92, 5.7],
    ],
    [
      [-53, 40.9, 4],
      [-43, 40.9, 4],
    ],
    ink,
  );
  for (const sign of [-1, 1]) {
    const z = sign * 6;
    for (const paint of [silver, pearl]) {
      const offset = paint === pearl ? 0.47 : 0;
      kit.face(
        paint,
        [-52, 34.25, z + sign * offset],
        [-27 + offset, 34.25, z + sign * offset],
        [-44.2 + offset, 40.79, z + sign * offset],
        [-52.8, 40.79, z + sign * offset],
      );
    }
    for (const x of [-51, -46])
      pole(ink, x, 40.9, sign * 2.05, 2.33, 1.04, 1.04, 6, -0.42);
    radome(kit, 49.5, 34.01, sign * 9, 1.98);
    radome(kit, -66, 33.69, sign * 6.16, 1.97);
    deck(glass, -16, 35.5, 31.01, 1.9, 2, 0, pearl, sign * 11);
    deck(pearl, -16.32, 36, 32.91, 0.31, 2.51, 0, pearl, sign * 11);
  }
  pole(pearl, 62, 34.01, 0, 8.67, 0.72, 0.2, 6, -2.7);
  box(silver, 60, 40.1, 0, 0.42, 0.46, 10.77);
  box(navy, 60, 40.71, 0, 0.81, 0.77, 5.7);
  deck(pearl, 1, 27, 31.01, 0.47, 5.8);
  deck(aqua, 2, 26, 31.48, 0.13, 5.28, 0, aqua);
  for (const x of [89, 94]) pole(silver, x, 11.65, 0, 1.6, 1.4);
}

export function yacht(kit, paint = ivory, flag = red) {
  const { shell, deck, box, pole } = kit;
  const lower = [
    [-34.6, -1, 5.7],
    [-25, -1, 6.7],
    [11, -1, 6.7],
    [22, -1, 5.15],
    [29, -1, 3.37],
    [34, -1, 0.18],
  ];
  const band = [
    [-35, 1.2, 6],
    [-25, 1.2, 7],
    [12, 1.2, 7],
    [23, 1.2, 5.63],
    [31, 1.2, 3.8],
    [36, 1.2, 0.15],
  ];
  const rail = [
    [-36, 4.8, 6.16],
    [-26, 4.8, 7.3],
    [13, 5, 7.3],
    [24, 5.54, 6.52],
    [32, 6.55, 4.95],
    [37.5, 7.81, 0.12],
  ];
  shell(navy, lower, band);
  shell(paint, band, rail, teak);
  shell(
    pearl,
    rail,
    rail.map(([x, y, w]) => [x, y + 0.55, w]),
    pearl,
  );
  // The bathing platform, rounded transom and three descending terraces.
  box(teak, -36.1, 1.04, 0, 2.8, 0.45, 10.3);
  for (let i = 0; i < 3; i++)
    box(ivory, -36.45 + 0.28 * i, 1.72 + i * 1.16, 0, 1.66, 0.91, 5);
  deck(teak, -35.73, 19.12, 5.35, 0.39, 6.77, 0, teak);
  deck(glass, -24.81, 18.14, 5.74, 3.04, 6.11, 3.1);
  deck(pearl, -32.2, 19.9, 8.78, 0.63, 6.95, 0.42, teak);
  deck(glass, -17.83, 14.93, 9.41, 2.97, 5.83, 3.96);
  deck(pearl, -25.1, 13.97, 12.38, 0.58, 6.42, 0.59, teak);
  deck(glass, -12.8, 5.87, 12.96, 1.63, 4.12, 1.95);
  deck(pearl, -17.7, 4.54, 14.59, 0.58, 5.48, 0.56);
  for (const sign of [-1, 1]) {
    const z = sign * 7.39;
    kit.face(
      glass,
      [-21, 2.08, z],
      [11.5, 2.08, z],
      [17.5, 3.76, z],
      [-17.5, 3.22, z],
    );
    kit.face(
      pearl,
      [-26, 4.93, z],
      [-13, 5.07, z],
      [-23, 8.85, z * 0.88],
      [-27.5, 8.85, z * 0.88],
    );
    kit.face(
      pearl,
      [-24.1, 9.12, z * 0.87],
      [-11.55, 9.13, z * 0.87],
      [-18.1, 12.71, z * 0.8],
      [-22.95, 12.71, z * 0.8],
    );
    radome(kit, -8.2, 15.17, sign * 2.02, 1.02);
  }
  deck(aqua, -29.88, -23.44, 9.41, 0.43, 3.16, 0, aqua);
  pole(ink, -1.2, 15.17, 0, 7.38, 0.48, 0.2, 5, -3.2);
  box(silver, -3.2, 19.15, 0, 0.47, 0.39, 7.1);
  pole(pearl, -31.5, 9.41, 0, 3.48, 0.12, 0.1, 4, -1);
  kit.face(
    flag,
    [-32.5, 12.79, 0],
    [-36.07, 12.28, -0.76],
    [-36.48, 10.43, -0.22],
    [-32.08, 11.16, 0],
  );
}

export function sailboat(kit, accent = red) {
  const { shell, box, pole, face } = kit;
  const bottom = [
    [-13.2, -0.74, 2.3],
    [-5, -0.74, 3.25],
    [4, -0.74, 3.14],
    [12, -0.74, 0.4],
  ];
  const top = [
    [-13.89, 1.82, 2.87],
    [-5, 1.86, 4],
    [5, 2, 3.7],
    [13.58, 2.58, 0.19],
  ];
  shell(pearl, bottom, top, teak);
  shell(
    navy,
    top,
    top.map(([x, y, w]) => [x, y + 0.31, w]),
    ivory,
  );
  box(glass, -1.5, 2.61, 0, 9.8, 1.42, 4.13);
  box(pearl, -1.78, 3.47, 0, 10.59, 0.39, 4.45);
  pole(silver, 1.4, 3.61, 0, 27, 0.19, 0.08, 5, -1.86);
  box(navy, -5.3, 4.3, 0, 13.5, 0.34, 0.29);
  for (const side of [-1, 1]) {
    const p = (u, t) => {
      const foot = side < 0 ? -12.58 : 11.82;
      const h = side < 0 ? 30.04 : 26.99;
      const x = 1.26 - 1.76 * t;
      const edge = side < 0 ? 4.42 : 3.14;
      return [
        x + foot * u * (1 - t) + side * 0.32,
        edge + (h - edge) * t,
        (u * 3.3 + 2.4 * Math.sin(Math.PI * u)) * (1 - t),
      ];
    };
    for (let k = 0; k < 4; k++) {
      const a = k / 4,
        b = (k + 1) / 4;
      for (const [lo, hi, paint] of [
        [0, 0.07, ivory],
        [0.07, 0.14, accent],
        [0.14, 0.88, pearl],
      ])
        face(paint, p(a, lo), p(b, lo), p(b, hi), p(a, hi));
      face(side < 0 ? accent : pearl, p(a, 0.88), p(b, 0.88), p(0, 1));
    }
  }
}
