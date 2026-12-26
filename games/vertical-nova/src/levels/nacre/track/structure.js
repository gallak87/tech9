import * as T from 'three';
import { framePoint as point } from '../../../track/frames.js';
import { nacreSeabedHeight } from '../environment/seabed.js';

// Brushed titanium, anodized recesses and the same warm ceramic as the deck.
// Flat bevels and painted edges remain legible in the shaded receiver face.
const graphite = 0x20343d,
  titanium = 0x63818c,
  steel = 0x405d69,
  pearl = 0xced7cd,
  lip = 0x91acac;

function fabrication() {
  const vertices = [],
    colors = [];
  const pigment = new T.Color();
  function triangle(a, b, c, tint, ca = 1, cb = 1, cc = 1) {
    vertices.push(...a, ...b, ...c);
    pigment.setHex(tint);
    for (const k of [ca, cb, cc])
      colors.push(pigment.r * k, pigment.g * k, pigment.b * k);
  }
  // Closed courses ordered counterclockwise around X/Z, lower to upper.
  function loft(rows, finishes, exposure = []) {
    const n = rows[0].length;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i];
      const low = exposure[i - 1] ?? 1,
        high = exposure[i] ?? 1;
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        const tint = finishes[i - 1][j] ?? finishes[i - 1];
        triangle(a[j], b[j], a[k], tint, low, high, low);
        triangle(a[k], b[j], b[k], tint, low, high, high);
      }
    }
    const bottom = rows[0],
      top = rows.at(-1);
    for (let j = 1; j < n - 1; j++) {
      triangle(bottom[0], bottom[j], bottom[j + 1], graphite);
      triangle(top[0], top[j + 1], top[j], lip);
    }
  }
  // Cross-sections in deck coordinates. The exposed face looks down -Z.
  function plate(profile, front, rear, tint, edge = steel) {
    const outline = profile.map(([x, y]) => new T.Vector2(x, y));
    if (T.ShapeUtils.isClockWise(outline)) outline.reverse();
    const a = outline.map(({ x, y }) => [x, y, front]);
    const b = outline.map(({ x, y }) => [x, y, rear]);
    for (const [i, j, k] of T.ShapeUtils.triangulateShape(outline, [])) {
      triangle(a[i], a[k], a[j], tint);
      triangle(b[i], b[j], b[k], edge);
    }
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      triangle(a[i], a[j], b[i], edge);
      triangle(b[i], a[j], b[j], edge);
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(vertices, 3),
    );
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
  return { loft, plate, finish };
}

// A streamlined six-face pier section with a broad flank and cutwater ends.
const pier = [
  [0, -1],
  [0.5, -0.52],
  [0.5, 0.52],
  [0, 1],
  [-0.5, 0.52],
  [-0.5, -0.52],
];

// Geometry and weather share these surveyed shafts. Forks terminate at the
// same knee on either side of the waterline, regardless of pier height.
export function tidalPierLayout(track) {
  const sites = [];
  // Each apron needs a nearby anchor for the cantilevers. Replace any
  // regular pier crowding a new anchor and keep all forks behind the lip.
  const stations = track.jumps.flatMap((jump) => [
    { distance: jump.takeoff - 32, lip: jump.takeoff - 2.5 },
    { distance: jump.landingStart + 32, lip: jump.landingStart + 2.5 },
  ]);
  for (let distance = 45; distance < track.length; distance += 104) {
    if (track.isGap(distance)) continue;
    const nearby = stations.find((s) => Math.abs(s.distance - distance) < 40);
    if (!nearby) stations.push({ distance });
    else if (Math.abs(nearby.distance - distance) < 4)
      nearby.distance = distance;
  }
  for (const { distance, lip: apron } of stations) {
    const frame = track.sample(distance);
    for (const side of [-1, 1]) {
      const root = point(frame, side * 20, -28);
      root.y = nacreSeabedHeight(track, root.x, root.z) - 4;
      const top = point(frame, side * 10, -3.5);
      const drop = top.y - root.y;
      const knee = top
        .clone()
        .lerp(root, T.MathUtils.clamp(drop * 0.24, 12, 33) / drop);
      sites.push({ distance, frame, side, apron, root, top, knee });
    }
  }
  return sites;
}

export function createTidalPiers(track) {
  const { loft, finish } = fabrication();
  const pads = [],
    landings = [];
  for (const { distance, frame, side, apron, root, knee } of tidalPierLayout(
    track,
  )) {
    const forward = frame.tangent.clone().setY(0).normalize();
    const across = new T.Vector3(forward.z, 0, -forward.x);
    pads.push({
      from: root.clone().setY(root.y - 3),
      to: root.clone().setY(root.y + 3),
      width: 13,
      depth: 15,
    });
    const ring = (center, width, reach, offset = 0) =>
      pier.map(([x, z]) =>
        center
          .clone()
          .addScaledVector(across, x * width)
          .addScaledVector(forward, offset + z * reach)
          .toArray(),
      );
    const course = (t, width, reach) =>
      ring(root.clone().lerp(knee, t), width, reach);
    // Battered shafts rise out of a stepped scour collar. Bright leading
    // arrises and a thin bearing plate break up the shaded titanium flanks.
    const shaft = [titanium, steel, graphite, titanium, steel, graphite];
    loft(
      [
        course(0, 12, 9),
        course(0.09, 11, 8.7),
        course(0.115, 7.2, 6.1),
        course(0.6, 5.2, 4),
        course(0.925, 7.5, 6.3),
        course(0.968, 8.6, 6.6),
        course(1, 8.6, 6.6),
      ],
      [steel, lip, shaft, shaft, graphite, titanium],
      [0.24, 0.81, 0.61, 1, 0.73, 0.43, 1],
    );
    // The pierced yoke fans out along the actual banked underside. Each
    // top edge terminates in the hull cheek, including through the twists.
    for (const sign of [-1, 1]) {
      const foot = ring(knee.clone().setY(knee.y - 0.6), 6.2, 3.6, sign * 2.25);
      const saddle = (width, reach, height) =>
        pier.map(([x, z]) =>
          point(
            track.sample(distance + sign * 14 + z * reach),
            side * 10 + x * width,
            height,
          ).toArray(),
        );
      const seat = saddle(5.1, 5.6, -2.8);
      const throat = foot.map((p, i) =>
        new T.Vector3(...p)
          .lerp(new T.Vector3(...seat[i]), 0.44)
          .addScaledVector(forward, -sign * 2.8)
          .toArray(),
      );
      loft(
        [foot, throat, saddle(5.7, 6.1, -5.2), seat],
        [[lip, pearl, titanium, lip, pearl, titanium], pearl, steel],
        [0.38, 1, 0.74, 0.33],
      );
    }
    if (apron !== undefined) {
      landings.push({
        from: point(track.sample(apron), side * 11, -3.35),
        to: knee.clone().setY(knee.y - 0.6),
        width: 3.5,
        depth: 4.1,
      });
    }
  }
  return { geometry: finish(), pads, landings };
}

export function createReceiver() {
  const { plate, finish } = fabrication();
  // Match the folded cheeks and deep keel. The face is recessed inside the
  // last 1.5 m of each solid interval, leaving both open spans untouched.
  plate(
    [
      [-16.7, -0.55],
      [-15, -0.04],
      [15, -0.04],
      [16.7, -0.55],
      [15, -2.9],
      [9, -4.55],
      [5, -4.94],
      [3.8, -6.22],
      [-3.8, -6.22],
      [-5, -4.94],
      [-9, -4.55],
      [-15, -2.9],
    ],
    -1.1,
    1.6,
    graphite,
  );
  plate(
    [
      [-15, -0.08],
      [15, -0.08],
      [14.1, -0.57],
      [-14.1, -0.57],
    ],
    -1.45,
    -1,
    lip,
  );
  plate(
    [
      [-5.3, -1],
      [5.3, -1],
      [3.65, -4.9],
      [-3.65, -4.9],
    ],
    -1.24,
    -1,
    steel,
  );
  plate(
    [
      [-3.8, -1.47],
      [3.8, -1.47],
      [3, -3.51],
      [-3, -3.51],
    ],
    -1.32,
    -1.19,
    graphite,
  );
  for (const side of [-1, 1]) {
    const half = (profile, ...args) =>
      plate(
        profile.map(([x, y]) => [side * x, y]),
        ...args,
      );
    half(
      [
        [15.04, -0.04],
        [15.8, 0.87],
        [16.75, 0.48],
        [16.65, -0.85],
        [15.5, -0.89],
      ],
      -1.46,
      -1,
      steel,
      lip,
    );
    half(
      [
        [4.45, -0.68],
        [14.7, -0.68],
        [13.2, -2.74],
        [5, -4.37],
      ],
      -1.25,
      -1,
      steel,
    );
    half(
      [
        [5.2, -1.05],
        [12.2, -1.05],
        [11.4, -2.39],
        [5.9, -3.5],
      ],
      -1.32,
      -1.21,
      graphite,
    );
    half(
      [
        [16.5, -0.64],
        [14.98, -3.04],
        [9.1, -4.74],
        [4.42, -5.13],
        [5.55, -3.95],
        [10.6, -3.14],
        [13.58, -0.69],
      ],
      -1.48,
      -1,
      pearl,
      lip,
    );
    half(
      [
        [3.8, -6.15],
        [0.3, -6.15],
        [0.3, -5.37],
        [3.2, -5.06],
        [5.32, -1.16],
        [5.63, -2.19],
      ],
      -1.45,
      -1,
      lip,
    );
    for (let i = 0; i < 5; i++) {
      const x = 6.1 + i * 1.08;
      half(
        [
          [x, -1.24],
          [x + 0.38, -1.24],
          [x + 0.77, -3.28 + i * 0.2],
          [x + 0.52, -3.21 + i * 0.2],
        ],
        -1.43,
        -1.27,
        titanium,
      );
    }
  }
  return finish();
}

export function createReceiverLenses() {
  const { plate, finish } = fabrication();
  for (const side of [-1, 1]) {
    plate(
      [
        [0.32, -1.83],
        [3.13, -1.83],
        [2.92, -2.47],
        [0.32, -2.47],
      ].map(([x, y]) => [x * side, y]),
      -1.47,
      -1.27,
      lip,
    );
    plate(
      [
        [12.5, -0.24],
        [4, -0.24],
        [4.22, -0.43],
        [12.25, -0.43],
      ].map(([x, y]) => [x * side, y]),
      -1.49,
      -1.4,
      lip,
    );
  }
  return finish();
}

// Graduated pressure-rated markers. A replaceable three-cell amber lens
// sits between the dark gasket and two swept ceramic protective flanges.
export function createBeacon(lens = false) {
  const { loft, finish } = fabrication();
  const ring = (y, w, z, d) => [
    [-0.64 * w, y, z - d],
    [0.64 * w, y, z - d],
    [w, y, z - d * 0.51],
    [w, y, z + d],
    [-w, y, z + d],
    [-w, y, z - d * 0.51],
  ];
  if (lens) {
    for (const [a, b] of [
      [0.22, 0.39],
      [0.43, 0.63],
      [0.67, 0.91],
    ]) {
      const pane = (y) => ring(y, 0.38 - 0.09 * y, -0.42 + 0.33 * y * y, 0.29);
      loft([pane(a), pane(b)], [pearl]);
    }
  } else {
    const rim = [graphite, lip, pearl, steel, pearl, lip];
    loft(
      [
        ring(-0.04, 0.63, 0, 1.18),
        ring(0.15, 0.65, 0, 1.14),
        ring(0.2, 0.53, 0, 0.84),
        ring(0.22, 0.52, 0, 0.51),
        ring(0.64, 0.49, 0.12, 0.51),
        ring(0.92, 0.42, 0.3, 0.52),
        ring(0.96, 0.45, 0.3, 0.58),
        ring(1, 0.32, 0.43, 0.34),
      ],
      [steel, lip, graphite, rim, rim, titanium, pearl],
    );
  }
  return finish();
}
