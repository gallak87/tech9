import {
  ROCK,
  TIMBER,
  WINDOW,
  PANEL,
  RAIL,
  GLASS,
  LIGHT,
  SNOW,
} from './resort-batch.js';

const snow = 0xe5edf6,
  shadow = 0x576274,
  slate = 0x323f52,
  ashlar = 0x8d8981;
const sides = [-1, 1];
const fir = [0xa95d2f, 0x9a5431, 0x8a4b2a, 0xbd763c, 0x8f532d];
const plank = 0x562e21,
  gold = 0xd79c49;

function plinth({ box, face, detail }, site) {
  const { bottom, y, width: w, depth: d } = site;
  box(0, bottom - y, 0, w, -0.4 + y - bottom, d, ashlar, ROCK);
  box(0, -0.53, 0, w + 0.3, 0.19, d + 0.3, shadow);
  box(0, -0.34, 0, w + 0.6, 0.34, d + 0.6, snow);
  // Ground floors double as hillside galleries where the retaining walls are tall.
  const height = y - bottom;
  const summit = site.kind === 'summit';
  if (height > 10) {
    const bays = Math.round(w / 5.7);
    const front = d / 2;
    for (let floor = 0; floor < (summit ? 4 : 1); floor++) {
      const sill = -5.6 - floor * 5.4;
      const l = -w * 0.47,
        r = w * 0.47;
      const z = front + 0.06;
      face(
        [l, sill, z],
        [r, sill, z],
        [r, sill + 3.94, z],
        [l, sill + 3.94, z],
        summit ? 0x46505b : 0xa79984,
        summit ? GLASS : WINDOW,
        bays,
        1,
        37 + floor,
      );
      box(0, sill - 0.53, front + 0.17, w, 0.56, 0.92, shadow);
      box(0, sill + 0.03, front + 0.34, w, 0.19, 0.68, snow);
    }
    detail(() => {
      for (let i = 0; i <= bays; i++) {
        const x = w * 0.94 * (i / bays - 0.5);
        box(
          x,
          -height,
          front + 0.33,
          0.87,
          height - 0.35,
          0.93,
          0xb5b4ae,
          PANEL,
        );
        box(x, -0.8, front + 0.32, 1.16, 0.55, 1.07, slate);
      }
    });
  }
}

// Levels of glazing wrap all four corners under a deeper projecting upper storey.
function rooms(batch, site, w, d, y, h, col, type) {
  const { face, place } = batch;
  for (let i = 0; i < 4; i++) {
    place(site, (i * Math.PI) / 2);
    const a = (i % 2 ? d : w) / 2,
      z = (i % 2 ? w : d) / 2;
    face(
      [-a, y, z],
      [a, y, z],
      [a, y + h, z],
      [-a, y + h, z],
      col,
      type,
      Math.max(2, Math.round(a / (type === WINDOW ? 2 : 1.65))),
      1,
      i * 37 + (site.seed % 26) + Math.floor(y / 4),
    );
  }
  place(site);
}

// A timber gable with a snow lip that turns both corners and a dark soffit.
function gable({ face }, w, d, y, rise, z, clad, lip = 2.6) {
  const extent = w / 2,
    depth = d / 2,
    slope = rise / extent;
  for (const s of sides) {
    const a = s * extent,
      b = s * depth;
    face(
      [-a, y, z + b],
      [a, y, z + b],
      [0, y + rise, z + b],
      null,
      clad,
      TIMBER,
      w,
      rise,
    );
    const x = s * (extent + lip),
      e = s * (depth + lip);
    const base = y - slope * lip,
      ridge = y + rise;
    const near = [x, base, z + e],
      far = [x, base, z - e];
    const top = [0, ridge, z + e],
      back = [0, ridge, z - e];
    face(near, top, back, far, plank);
    function add([u, v, r], lift) {
      return [u, v + lift, r];
    }
    for (const [low, high, paint] of [
      [0, 0.36, slate],
      [0.36, 0.89, snow],
    ]) {
      face(
        add(near, low),
        add(far, low),
        add(far, high),
        add(near, high),
        paint,
      );
      face(
        add(top, low),
        add(near, low),
        add(near, high),
        add(top, high),
        paint,
      );
      face(
        add(far, low),
        add(back, low),
        add(back, high),
        add(far, high),
        paint,
      );
    }
    face(
      add(top, 0.89),
      add(near, 0.89),
      add(far, 0.89),
      add(back, 0.89),
      snow,
      SNOW,
      extent,
      depth * 2,
    );
  }
}

export function chalet(batch, site) {
  const { box, face, detail, place } = batch;
  const { width, depth, floors, seed } = site;
  const w = width - 6,
    d = depth - 6,
    h = 3.9 * floors;
  const wood = fir[seed % fir.length];
  place(site);
  plinth(batch, site);
  for (let k = 0; k < floors; k++) {
    const y = k * 3.9;
    rooms(batch, site, w, d, y, 3.9, k ? wood : 0xe1ccae, WINDOW);
    if (!k) continue;
    const wrap = seed % 3 === 1 && k === floors - 1;
    box(0, y - 0.26, 0, w + (wrap ? 3.4 : 0.94), 0.32, d + 3.4, plank);
    if (!wrap && seed % 2 === 1) {
      // Thin white sills on the flanks contrast with the darker balcony fronts.
      for (const s of sides) box(s * w * 0.5, y + 0.37, 0, 0.7, 0.19, d, snow);
    }
    for (let i = 0; i < (wrap ? 4 : 2); i++) {
      place(site, wrap ? (i * Math.PI) / 2 : i * Math.PI);
      const a = (wrap && i % 2 ? d : w) / 2 + (wrap ? 1.56 : 0.38);
      const b = (wrap && i % 2 ? w : d) / 2 + 1.56;
      face(
        [-a, y, b],
        [a, y, b],
        [a, y + 1.31, b],
        [-a, y + 1.31, b],
        wood,
        RAIL,
        2 * a,
        1,
      );
      box(0, y + 1.28, b, 2 * a + 0.24, 0.18, 0.27, plank);
      detail(() => {
        box(0, y + 1.45, b, 2 * a + 0.26, 0.11, 0.28, snow);
        for (const s of sides)
          box(s * (a - 0.21), y - 0.34, b, 0.32, 3.97, 0.29, plank);
      });
    }
    place(site);
  }
  const rise = w * (0.246 + 0.05 * (seed % 3));
  gable(batch, w, d, h, rise, 0, wood);
  if (seed % 4 === 1 || seed % 4 === 2) {
    // Tucked cross gable and attic window cut through the main roof.
    place(site, ((seed % 4 === 1 ? 1 : -1) * Math.PI) / 2);
    const roof = w * 0.36,
      top = h + rise * 0.65,
      bottom = h + rise * 0.16;
    box(0, bottom, w * 0.34, roof, top - bottom, w * 0.29, wood, TIMBER);
    box(
      0,
      bottom + 0.04,
      w * 0.486,
      roof * 0.59,
      top - bottom - 0.06,
      0.21,
      slate,
    );
    gable(batch, roof, w * 0.29, top, rise * 0.25, w * 0.34, wood, 1);
    place(site);
  }
  const chimney = h + rise + (seed % 3) * 0.43;
  box(w * 0.25, h, -d * 0.28, 1.47, chimney - h + 1.2, 1.83, ashlar, ROCK);
  box(w * 0.25, chimney + 1.2, -d * 0.28, 1.92, 0.48, 2.21, slate);
  box(w * 0.25, chimney + 1.68, -d * 0.28, 2, 0.21, 2.29, snow);
  detail(() => {
    for (const s of sides) {
      for (const t of sides)
        box(s * (w * 0.5 - 0.08), 0, t * d * 0.5, 0.38, h, 0.48, plank);
      box(s * 1.34, h + 0.19, d * 0.5 + 0.07, 1.65, rise * 0.42, 0.14, slate);
    }
    box(0, -0.05, d * 0.5 + 0.13, 1.97, 3.14, 0.32, plank, TIMBER);
    box(0, 0.67, d * 0.5 + 0.3, 1.47, 2.11, 0.06, slate);
    box(0, 3.14, d * 0.5 + 0.24, 2.47, 0.16, 0.39, gold, LIGHT);
  });
}

// A silhouette of rings around the vertical axis; start at half a facet so
// the clock belfry and projecting roof have a flat face on each elevation.
function rings({ face }, x, z, profile, n) {
  function at(i, [y, r]) {
    const a = ((i + 0.5) * Math.PI * 2) / n;
    return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
  }
  for (let i = 0; i < n; i++) {
    for (let k = 1; k < profile.length; k++) {
      const low = profile[k - 1],
        high = profile[k];
      face(
        at(i, low),
        at(i + 1, low),
        at(i + 1, high),
        high[1] ? at(i, high) : null,
        high[2],
      );
    }
  }
}

export function church(batch, site) {
  const { box, face, place } = batch;
  const plaster = 0xf7eddb,
    trim = 0xd6c4a3;
  place(site);
  plinth(batch, site);
  box(0, 0, -5, 22, 17, 35, plaster);
  gable(batch, 22, 35, 17, 10, -5, plaster);
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const z = i * 6.9 - 18.5;
      box(s * 11.09, 4.7, z, 0.44, 9, 2.7, trim);
      box(s * 11.2, 5, z, 0.46, 8.4, 2.1, slate);
      box(s * 11.53, 0, z - 3.1, 1.16, 15.93, 1.46, trim);
    }
    box(s * 11.2, 0, -5, 1, 2.1, 35, ashlar, ROCK);
  }
  box(0, 0, 16, 10, 44, 10, plaster);
  for (const [y, span, height, paint] of [
    [0, 10.7, 2.7, ashlar],
    [28.7, 10.56, 0.45, trim],
    [35.92, 10.81, 0.62, ashlar],
    [36.55, 11, 0.47, snow],
    [44, 11, 0.54, trim],
    [44.54, 11.69, 0.31, slate],
  ])
    box(0, y, 16, span, height, span, paint);
  // Open arch sound vents and gilded clock dials on all four faces.
  const tower = {
    ...site,
    x: site.x + 16 * Math.sin(site.yaw),
    z: site.z + 16 * Math.cos(site.yaw),
  };
  for (let k = 0; k < 4; k++) {
    place(tower, (k * Math.PI) / 2);
    for (const s of sides) {
      const x = s * 1.95;
      box(x, 37.64, 4.99, 2.52, 4.14, 0.14, 0x342b2b);
      for (let i = 0; i < 8; i++) {
        const point = (j) => [
          x + 1.26 * Math.cos((j * Math.PI) / 8),
          41.78 + 1.26 * Math.sin((j * Math.PI) / 8),
          5.06,
        ];
        face([x, 41.78, 5.06], point(i), point(i + 1), null, 0x342b2b);
        box(x, 37.83 + 0.45 * i, 5.1, 2.56, 0.14, 0.15, plank);
      }
      box(s * 4.67, 0, 4.99, 0.67, 44, 0.24, trim);
    }
    if (k !== 2) {
      box(0, 14.25, 5.03, 1.35, 6.89, 0.15, trim);
      box(0, 14.61, 5.14, 0.78, 6.12, 0.14, slate);
      box(0, 14.01, 5.21, 1.88, 0.3, 0.39, snow);
    }
    if (k === 0) {
      box(0, 0, 5.28, 6.2, 8.42, 0.63, trim);
      box(0, 0, 5.63, 4.91, 7.91, 0.46, plank, TIMBER);
      box(0, 8.4, 5.6, 7.26, 0.52, 1.41, snow);
      box(0, 0, 5.9, 0.18, 7.91, 0.24, slate);
    }
    for (let i = 0; i < 24; i++) {
      const point = (j, r) => [
        r * Math.cos((j * Math.PI) / 12),
        32.47 + r * Math.sin((j * Math.PI) / 12),
        5.13,
      ];
      face([0, 32.47, 5.13], point(i, 2.58), point(i + 1, 2.58), null, slate);
      face(
        point(i, 2.58),
        point(i, 2.92),
        point(i + 1, 2.92),
        point(i + 1, 2.58),
        gold,
      );
      if (i % 2 === 0) {
        const [x, y] = point(i, 2.14);
        box(x, y - 0.13, 5.16, 0.27, 0.27, 0.08, gold);
      }
    }
    box(-0.68, 32.38, 5.21, 1.57, 0.19, 0.08, gold);
    box(-0.04, 32.38, 5.21, 0.22, 2.04, 0.08, gold);
  }
  place(site);
  rings(
    batch,
    0,
    16,
    [
      [44.85, 9],
      [46, 7.67, slate],
      [48, 6.7, snow],
      [77, 0.31, 0x273847],
      [77.51, 0.57, gold],
      [78.3, 0, gold],
    ],
    8,
  );
  box(0, 77.5, 16, 0.28, 4.1, 0.28, gold);
  box(0, 79.9, 16, 2.4, 0.29, 0.28, gold);
}

export function summit(batch, site) {
  const { box, place } = batch;
  place(site);
  plinth(batch, site);
  const red = 0xd4262f;
  // The uphill wall meets the rock, the exposed end walls carry stepped
  // snow shelves and a red lift shaft under the observation deck.
  for (const side of sides) {
    place(site, (side * Math.PI) / 2);
    for (let i = 0; i < 4; i++) {
      box(0, -5.4 * i - 1.14, 35, 39, 0.63, 1.71, slate);
      box(0, -5.4 * i - 0.51, 35, 39.4, 0.33, 2.08, snow);
    }
    box(
      0,
      site.bottom - site.y,
      35.3,
      6.3,
      site.y - site.bottom + 1.7,
      2.58,
      red,
      PANEL,
    );
    box(0, 1.7, 35.3, 6.62, 0.47, 2.91, snow);
    box(
      0,
      site.bottom - site.y,
      36.68,
      3.1,
      site.y - site.bottom + 0.8,
      0.32,
      slate,
      PANEL,
    );
    for (let i = -2; i <= 2; i++)
      if (i !== 0) {
        box(
          i * 7.48,
          site.bottom - site.y,
          35,
          0.91,
          site.y - site.bottom,
          2.32,
          shadow,
        );
      }
  }
  place(site);
  box(0, 0, 0, 59, 6.2, 29, 0x8b97a3, PANEL);
  box(0, 5.34, 0, 67, 0.97, 35, slate);
  box(0, 6.3, 0, 67, 0.27, 35, snow);
  rooms(batch, site, 61, 31, 6.57, 9.5, 0x263041, GLASS);
  box(0, 10.32, 0, 61.5, 0.64, 31.43, slate);
  box(0, 16, 0, 65, 1.3, 34, red, PANEL);
  box(0, 17.3, 0, 65.43, 0.41, 34.4, snow);
  for (let i = -4; i <= 4; i++) {
    box(i * 6.8, 0, 14.74, 0.67, 5.23, 1.18, shadow);
    box(i * 6.8, 6.57, 15.81, 0.57, 9.4, 0.68, 0xced7d9);
    box(i * 6.8, 15.78, 15.89, 5.3, 0.32, 0.26, 0xffc879, LIGHT);
  }
  for (const x of [-23, 23]) {
    box(x, 6.57, 16.61, 4.66, 9.39, 0.54, red);
    box(x, 10.89, 16.98, 3, 0.93, 0.1, snow);
    box(x, 9.82, 16.99, 0.93, 3.01, 0.11, snow);
  }
  for (const side of sides) {
    for (let k = -3; k <= 3; k++) {
      box(side * 30.73, 6.57, 4.42 * k, 0.69, 9.43, 0.66, 0xc1c3ca);
      box(side * 30.9, 14.55, 4.42 * k, 0.75, 1.46, 0.81, red);
    }
  }
  if (site.observatory) {
    rings(
      batch,
      -12,
      0,
      [
        [17.71, 12],
        [20.8, 12, slate],
        [21.35, 12, red],
        [21.35, 11, snow],
        [25.5, 10.27, snow],
        [28.9, 7.75, snow],
        [31.55, 4.08, snow],
        [32.35, 0, snow],
      ],
      24,
    );
  }
  box(19, 17.71, 4, 9, 4, 8, slate);
  box(19, 21.71, 4, 9.3, 0.66, 8.3, snow);
  for (let k = 0; k < 7; k++) {
    box(
      19,
      22.37 + k * 3,
      4,
      0.88 - k * 0.086,
      3,
      0.88 - k * 0.086,
      k % 2 ? red : snow,
    );
    if (k === 4 || k === 6) box(19, 22.37 + k * 3, 4, 7, 0.29, 0.36, slate);
  }
  box(19, 43.37, 4, 0.62, 0.65, 0.62, red, LIGHT);
}
