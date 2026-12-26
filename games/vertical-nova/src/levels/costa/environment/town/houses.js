import {
  HOUSE,
  LOGGIA,
  PIETRA,
  CANVAS,
  PALAZZO,
  PORTICO,
  GARLAND,
  BALUSTRADE,
} from './masonry.js';

export const limestone = 0xf0d5ad;
export const cream = 0xfff1d5;
export const snow = 0xfff9ed;
const tufa = 0xc7a582;
const wallColors = [
  0xffc365, 0xfea276, 0xf4af94, 0xf6775f, 0xe88b6f, 0xf8ca89, 0xffdd8b,
  0xf3d6a8, 0xf8ead3, 0xfad6bb, 0xfde1a0, 0xe15b47, 0xfadfce, 0x8cb7ac,
  0xef978a,
];
const tiles = [0xc44c2c, 0xca6a41, 0xd3582b, 0xe66b34, 0xc25a39, 0xb63d23];
const cloth = [0x034690, 0xac252c, 0xf5a002, 0x27717b, 0x094679];
const foliage = [0x2f562e, 0x436332, 0x597638];

export function deck({ box }, lot) {
  const { width: w, depth: d, kind, near } = lot;
  const h = lot.y - lot.bottom;
  // Retaining walls extend below the sampled hill. Large drops carry a row
  // of shaded harbour stores just under the hotel promenade.
  const arcade = kind !== 'house' || lot.seed % 5 === 0;
  const stories = arcade ? 1 : Math.min(4, Math.floor((h - 8) / 5));
  const cut = arcade ? Math.min(8.1, h - 4) : Math.max(0, stories) * 4.85;
  const stone = lot.seed % 2 ? limestone : tufa;
  const height = h - cut - 0.58;
  const lower = Math.max(0, Math.min(4, Math.floor((height - 8) / 5.2)));
  box(
    0,
    -h,
    0,
    w - 0.48,
    height - lower * 5.2,
    d - 0.48,
    stone,
    PIETRA,
    1,
    1,
    1,
    false,
  );
  if (lower) {
    box(
      0,
      -cut - 0.58 - lower * 5.2,
      0,
      w - 0.46,
      lower * 5.2,
      d - 0.46,
      wallColors[Math.floor(lot.seed / 79) % wallColors.length],
      HOUSE,
      lower,
      Math.round(w / 5.14),
      Math.round(d / 5.14),
      false,
    );
  }
  if (cut) {
    const wash = wallColors[(lot.seed + 4) % wallColors.length];
    const spacing = arcade ? 7.2 : 4.72;
    const material = arcade ? PORTICO : lot.seed % 3 ? HOUSE : LOGGIA;
    box(
      0,
      -cut - 0.58,
      0,
      w - 0.47,
      cut,
      d - 0.47,
      arcade ? limestone : wash,
      material,
      stories,
      Math.round(w / spacing),
      Math.round(d / spacing),
      false,
    );
    box(
      0,
      -cut - 0.81,
      0,
      w + 0.54,
      0.55,
      d + 0.54,
      limestone,
      0,
      1,
      1,
      1,
      true,
      true,
    );
    if (arcade && near) {
      const count = Math.round(w / spacing);
      for (let i = 0; i <= count; i++) {
        const x = (i / count - 0.5) * (w - 0.71);
        box(
          x,
          -cut - 0.37,
          d * 0.5 - 0.16,
          0.88,
          cut - 0.2,
          1.28,
          cream,
          0,
          1,
          1,
          1,
          false,
        );
      }
      box(
        0,
        -cut * 0.47 - 0.58,
        d * 0.5 - 0.13,
        w + 0.51,
        0.46,
        1.57,
        limestone,
        0,
        1,
        1,
        1,
        true,
        true,
      );
    }
  }
  box(0, -0.58, 0, w, 0.58, d, cream, 0, 1, 1, 1, true, true);
  if (near) {
    box(
      0,
      0,
      d * 0.5 - 0.28,
      w - 0.3,
      1.24,
      0.62,
      limestone,
      BALUSTRADE,
      1,
      Math.round(w / 0.91),
    );
    box(
      0,
      1.24,
      d * 0.5 - 0.28,
      w - 0.26,
      0.28,
      0.79,
      cream,
      0,
      1,
      1,
      1,
      true,
      true,
    );
  }
}

// Suspended cloth, a folded and banded valance and two open end flaps.
// Tile an integral number of alternating stripes over the real width.
export function canopy({ face }, x, y, z, w, d, pigment) {
  const a = x - w * 0.5,
    b = x + w * 0.5;
  const h = y - d * 0.32;
  const bands = Math.round(w / 1.53);
  face(
    [a, h, z + d],
    [b, h, z + d],
    [b, y, z],
    [a, y, z],
    pigment,
    CANVAS,
    bands,
  );
  face(
    [a, y, z],
    [b, y, z],
    [b, h, z + d],
    [a, h, z + d],
    pigment,
    CANVAS,
    bands,
  );
  face(
    [a, h - 0.58, z + d],
    [b, h - 0.58, z + d],
    [b, h, z + d],
    [a, h, z + d],
    pigment,
    CANVAS,
    bands,
  );
  face([a, h, z + d], [a, y, z], [a, h, z], null, cream);
  face([b, h, z + d], [b, h, z], [b, y, z], null, cream);
}

export function cypress({ turn }, x, z, h, r) {
  turn(
    x,
    0,
    z,
    [
      [r * 0.33, 0],
      [r * 0.83, h * 0.14],
      [r, h * 0.46],
      [r * 0.7, h * 0.76],
      [0, h],
    ],
    7,
    0x24472c,
  );
}

// Clip bouquets into a zig-zag ribbon of stout leafy crowns and trailing
// branches. The lower faces tilt back into the planter against the wall.
export function flowering({ face }, x, y, z, size, seed) {
  const flowers = [0xc40b57, 0xc01a89, 0xec3873, 0xdf165e, 0xff678e];
  const crown = (u, v, w, r, h, col) => {
    const p = (a, b, c) => [
      x + (u + r * a) * size,
      y + (v + h * b) * size,
      z + (w + r * c) * size,
    ];
    const ring = [p(-1, 0, 0), p(0, -1, 0.21), p(1, 0, 0), p(0.23, 0.72, 0)];
    for (let i = 0; i < 4; i++) {
      const a = ring[i],
        b = ring[(i + 1) % 4];
      face(a, b, p(0, 0.03, 0.85), null, col, GARLAND);
      face(b, a, p(0, 0.07, -0.87), null, col, GARLAND);
    }
  };
  crown(-0.68, 0.14, 0, 1.44, 1.37, foliage[seed % 3]);
  crown(0.82, 0.24, 0, 1.34, 1.1, foliage[(seed + 1) % 3]);
  for (let i = -2; i <= 2; i++) {
    const drop = 0.5 + 0.47 * Math.sin(seed + i * 13.96);
    const col = flowers[(seed + i + 5) % 5];
    crown(
      i * 0.76,
      0.49 - drop * 0.66,
      0.68,
      0.77,
      0.83 + drop * (i % 2 ? 2.21 : 0.88),
      col,
    );
  }
}

function balcony(b, x, y, z, w) {
  // A deep stone return with an inset ceramic parapet and pale coping.
  b.box(x, y - 0.21, z + 1.05, w, 0.47, 2.27, cream, 0, 1, 1, 1, true, true);
  b.box(
    x,
    y + 0.26,
    z + 1.96,
    w - 0.14,
    1.24,
    0.44,
    0x544942,
    BALUSTRADE,
    1,
    Math.round(w / 0.73),
    1,
    false,
  );
  b.box(x, y + 1.5, z + 1.96, w, 0.25, 0.62, snow);
}

function terrace(b, lot, color) {
  const { width: w, depth: d, seed } = lot;
  canopy(b, w * 0.046, 4.42, d * 0.5 - 4.63, w * 0.72, 4.08, color);
  if (seed % 2 === 0)
    cypress(b, -w * 0.405, d * 0.5 - 2.36, 9 + (seed % 8), 1.13);
  const side = seed % 7 < 3 ? -1 : 1;
  flowering(b, w * 0.23 * side, 1.11, d * 0.5 - 0.46, 1.68, seed);
  if (seed % 4 !== 0)
    flowering(b, w * 0.018 * side, 1.27, d * 0.5 - 0.36, 1.61, seed + 3);
}

// Setbacks leave open roof terraces, often with a small raised belvedere.
// A traditional flush-fronted house carries a steeper roof and tall chimney.
export function villa(b, lot) {
  const { width: w, depth: d, seed, stories: n, near } = lot;
  const style = Math.floor(seed / 19) % 7;
  const wall = wallColors[Math.floor(seed / 211) % wallColors.length];
  const tile = tiles[Math.floor(seed / 13) % tiles.length];
  const stripe = cloth[Math.floor(seed / 41) % cloth.length];
  const stepped = style <= 2 && n > 2;
  const floors = stepped ? n - 1 : n;
  const h = floors * 4.62;
  const width = w - 2.65,
    depth = d - 5.8;
  const z = d * 0.5 - 4.55 - depth * 0.5,
    front = z + depth * 0.5;
  const bays = Math.max(3, Math.round(width / 4.34));
  const sides = Math.max(2, Math.round(depth / 4.3));
  const plaster = seed % 4 === 0 ? PALAZZO : HOUSE;
  const arcade = seed % 3 === 0;
  if (arcade) {
    b.box(0, 0, z, width, 4.62, depth, wall, LOGGIA, 1, bays, sides, false);
    b.box(
      0,
      4.62,
      z,
      width,
      h - 4.62,
      depth,
      wall,
      plaster,
      floors - 1,
      bays,
      sides,
      false,
    );
    b.box(
      0,
      4.5,
      z,
      width + 0.75,
      0.42,
      depth + 0.75,
      cream,
      0,
      1,
      1,
      1,
      true,
      true,
    );
  } else {
    b.box(0, 0, z, width, h, depth, wall, plaster, floors, bays, sides, false);
  }
  const rise = Math.min(width, depth) * (0.18 + 0.046 * (style % 3));
  const sign = seed % 7 < 3 ? -1 : 1;
  b.box(
    0,
    h - 0.23,
    z,
    width + 1.15,
    0.77,
    depth + 1.15,
    cream,
    0,
    1,
    1,
    1,
    stepped,
    true,
  );
  if (stepped) {
    const x = sign * width * 0.164,
      upper = width * 0.57;
    b.box(
      x,
      h + 0.54,
      z - 1.5,
      upper,
      4.98,
      depth - 4.8,
      style === 1 ? cream : wall,
      LOGGIA,
      1,
      bays - 2,
      sides - 1,
      false,
    );
    b.roof(x, h + 5.52, z - 1.5, upper + 1.51, depth - 3.42, rise * 0.72, tile);
    b.box(
      0,
      h + 0.54,
      front,
      width,
      1.31,
      0.56,
      limestone,
      BALUSTRADE,
      1,
      bays * 4,
    );
    if (near) canopy(b, x, h + 4.83, front - 3.97, upper * 0.96, 3.78, stripe);
  } else {
    b.roof(0, h + 0.54, z, width + 1.71, depth + 1.71, rise, tile);
    if (style === 4) {
      const x = width * 0.29 * sign;
      b.box(
        x,
        h + 0.14,
        z,
        width * 0.34,
        5.09,
        depth * 0.67,
        wall,
        LOGGIA,
        1,
        2,
        2,
        false,
      );
      b.roof(
        x,
        h + 5.23,
        z,
        width * 0.34 + 1.27,
        depth * 0.67 + 1.27,
        2.28,
        tile,
      );
    } else if (near && seed % 3 !== 1) {
      b.box(
        -width * 0.3,
        h + 0.23,
        z - depth * 0.12,
        1.32,
        rise + 1.37,
        1.53,
        wall,
      );
      b.box(
        -width * 0.3,
        h + rise + 1.58,
        z - depth * 0.12,
        1.83,
        0.46,
        1.91,
        tile,
        0,
        1,
        1,
        1,
        true,
        true,
      );
    }
  }
  if (!near) {
    if (seed % 3 !== 0)
      canopy(b, 0, 4.41, front - 0.07, width * 0.84, 3.62, stripe);
    if (seed % 2) flowering(b, w * 0.18, 1, d * 0.5 - 0.34, 1.78, seed);
    return;
  }
  if (style % 2)
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        b.box(
          side * (width * 0.5 - 0.18),
          0,
          z + end * (depth * 0.5 - 0.18),
          0.72,
          h - 0.23,
          0.72,
          cream,
          0,
          1,
          1,
          1,
          false,
        );
      }
  if (floors > 2 && seed % 2 === 0)
    b.box(
      0,
      h - 4.71,
      z,
      width + 0.88,
      0.43,
      depth + 0.88,
      limestone,
      0,
      1,
      1,
      1,
      true,
      true,
    );
  terrace(b, lot, stripe);
  const y = (floors > 2 && style % 2 ? floors - 1 : 1) * 4.62 + 0.38;
  const dx = width * 0.17 * sign;
  balcony(b, dx, y, front, width * 0.57);
  if (seed % 5 !== 1)
    canopy(b, dx, y + 3.76, front - 0.06, width * 0.58, 2.64, stripe);
  if (style !== 0)
    flowering(b, dx - width * 0.09 * sign, y + 1.49, front + 2, 1.18, seed + 4);
  // Side elevations lead into view on the steep hairpins.
  for (const side of [-1, 1]) {
    b.place({ ...lot, cs: -lot.sn * side, sn: lot.cs * side });
    const center = -side * z;
    const base = side === sign ? h - 4.14 : 0.47;
    if (side === sign) balcony(b, center, base, width * 0.5, depth * 0.78);
    canopy(
      b,
      center,
      base + 3.87,
      width * 0.5 - 0.07,
      depth * 0.78,
      2.35,
      stripe,
    );
  }
  b.place(lot);
}
