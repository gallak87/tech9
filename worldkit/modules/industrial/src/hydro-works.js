import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beveledBoxGeometry } from './beveled-box.js';

// Metre-scale civil works, plumb along Y, inspection faces toward -Z.
// The caller owns a non-indexed buffer per finish and supplies its own lights.
function fabricate(recipe) {
  const batches = new Map();
  function add(kind, geometry, at) {
    geometry.translate(...at);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind).push(flat);
  }
  function box(kind, size, at, chamfer = 0, roll = 0) {
    const g = chamfer
      ? beveledBoxGeometry(...size, chamfer)
      : new T.BoxGeometry(...size);
    add(kind, g.rotateZ(roll), at);
  }
  function shaft(kind, radius, length, at, segments = 16, vertical = false) {
    const g = new T.CylinderGeometry(radius, radius, length, segments);
    if (!vertical) g.rotateX(Math.PI / 2);
    add(kind, g, at);
  }
  function casting(kind, at, section, segments = 40) {
    const path = section.map(([r, z]) => new T.Vector2(r, z));
    add(kind, new T.LatheGeometry(path, segments).rotateX(Math.PI / 2), at);
  }
  function pipe(kind, points, radius) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    add(
      kind,
      new T.TubeGeometry(curve, points.length * 3, radius, 12),
      [0, 0, 0],
    );
  }
  function walk(width, y, z, count) {
    box('iron', [width, 1.1, 4.6], [0, y, z], 0.14);
    box('alloy', [width, 0.21, 0.3], [0, y + 0.43, z - 2.31]);
    for (const h of [1.4, 2.45])
      box('iron', [width, 0.19, 0.21], [0, y + h, z - 2.19]);
    for (let i = 0; i <= count; i++)
      box(
        'iron',
        [0.23, 2.1, 0.24],
        [(i / count - 0.5) * (width - 0.3), y + 1.5, z - 2.19],
      );
  }
  recipe({ add, box, shaft, casting, pipe, walk });
  return Array.from(batches, ([kind, parts]) => {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return { kind, geometry };
  });
}

// A working street crossing above a floodgate. The span springs from
// piers at ±52 m. The winch carriage is allowed to travel on its guides.
export function createSluiceBridge({ lift = 0 } = {}) {
  if (!Number.isFinite(lift) || lift < 0 || lift > 1)
    throw new RangeError('Sluice lift must be between 0 and 1');
  return fabricate(({ add, box, shaft, casting, pipe, walk }) => {
    const span = new T.Shape();
    span.moveTo(-60, 0);
    span.lineTo(-60, 68);
    span.lineTo(60, 68);
    span.lineTo(60, 0);
    span.lineTo(43.7, 0);
    const step = Math.PI / 32;
    for (let i = 0; i <= 32; i++)
      span.lineTo(Math.cos(step * i) * 43.7, 39.7 + Math.sin(step * i) * 17);
    span.lineTo(-43.7, 0);
    span.closePath();
    add(
      'stone',
      new T.ExtrudeGeometry(span, { depth: 24, bevelEnabled: false }),
      [0, 0, -12],
    );
    box('concrete', [125, 4.5, 31], [0, 69.5, 0], 0.45);
    // Each voussoir returns into the soffit. The reveal joints expose the
    // dark bed behind the arch, without loose trim at the springing point.
    for (let i = 0; i < 32; i++) {
      const sector = new T.Shape(),
        a = i * step + 0.002,
        b = (i + 1) * step - 0.002;
      sector.moveTo(Math.cos(a) * 43.3, Math.sin(a) * 16.6);
      sector.lineTo(Math.cos(b) * 43.3, Math.sin(b) * 16.6);
      sector.lineTo(Math.cos(b) * 46.5, Math.sin(b) * 20.1);
      sector.lineTo(Math.cos(a) * 46.5, Math.sin(a) * 20.1);
      sector.closePath();
      add(
        'concrete',
        new T.ExtrudeGeometry(sector, { depth: 27, bevelEnabled: false }),
        [0, 39.7, -13.5],
      );
    }
    // Conduit follows the arch rather than cutting across the opening.
    for (const z of [-10.5, 10.5]) {
      const path = Array.from({ length: 17 }, (_, i) => [
        Math.cos(2 * i * step) * 42.82,
        39.7 + Math.sin(2 * i * step) * 16.2,
        z,
      ]);
      pipe('iron', path, 0.58);
      for (let i = 2; i < 16; i += 2) {
        const [x, y] = path[i];
        box(
          'pressure',
          [1.27, 2.35, 2],
          [x, y + 0.31, z],
          0,
          -Math.atan2(x / 43.3 ** 2, (y - 39.7) / 16.6 ** 2),
        );
      }
    }
    walk(117, 66.8, -16.8, 24);
    for (const end of [-1, 1]) {
      const x = 52 * end;
      box('concrete', [3.1, 39.7, 27], [44.85 * end, 19.85, 0], 0.16);
      box('stone', [5.1, 2, 29], [45.25 * end, 39, 0], 0.24);
      box('splash', [19, 3, 37], [x, 1.25, -1.9], 0.52);
      box('iron', [4, 2, 11.5], [end * 44.7, 43, -16.6], 0.22);
      box('alloy', [3, 1, 4], [end * 44.7, 42, -20.8]);
      box('iron', [4.1, 2.2, 3.6], [end * 42.45, 26, -8], 0.26);
      // Sliding gate shoes, ram body, rod, gland and travelling crosshead.
      const y = 20 + lift * 15;
      box('seal', [13, 62, 1.8], [x, 33, -12.8]);
      for (const side of [-1, 1]) {
        const u = x + side * 5.55;
        box('oxide', [2.7, 62, 4.3], [u, 33, -15], 0.42);
        box('iron', [1.6, 61, 2.8], [u, 33, -17]);
        box('alloy', [0.6, 59, 0.8], [u, 33, -18.35]);
        for (const h of [5, 17, 32, 46, 57])
          box('iron', [3.5, 1.35, 5.4], [u, h, -14.17]);
      }
      shaft('pressure', 3.2, 16, [x, 54.5, -16.4], 20, true);
      shaft('alloy', 1.85, 47 - y, [x, (47 + y) / 2, -16.4], 16, true);
      for (const h of [46.75, 59.7])
        shaft('iron', 3.6, 1.5, [x, h, -16.4], 20, true);
      box('oxide', [15, 5.4, 8.7], [x, 62, -15.4], 0.6);
      box('iron', [15, 11.4, 5.2], [x, y, -18.9], 0.65);
      box('oxide', [13, 12.6, 3], [x, y, -22], 0.45);
      casting(
        'oxide',
        [x, y, -23],
        [
          [4.5, 0],
          [4.5, -2.2],
          [4.85, -2.6],
          [6, -2.6],
          [6.5, -2],
          [6.5, 1],
        ],
        28,
      );
      box('pressure', [6.4, 6, 5.88], [x, y - 8.3, -19.36], 0.53);
      box('iron', [5.4, 7, 2.9], [x, y - 8.5, -21.47], 0.35);
      for (const u of [-1, 0, 1])
        box('alloy', [0.44, 4.8, 0.7], [x + u * 1.4, y - 8.5, -22.86]);
      shaft('seal', 4.7, 1.8, [x, y, -24], 24);
      shaft('alloy', 2, 3.9, [x, y, -24.2], 16);
      shaft('iron', 1.45, 1, [x, y, -26.3], 8);
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        shaft(
          'alloy',
          0.34,
          0.55,
          [x + Math.cos(a) * 5.49, y + Math.sin(a) * 5.49, -25.7],
          6,
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        box(
          'pressure',
          [3, 0.56, 0.56],
          [x + Math.cos(a) * 3.3, y + Math.sin(a) * 3.3, -25.12],
          0,
          a,
        );
      }
      // Angled support shoes carry a service gantry over the ram.
      for (const u of [x - 4, x + 4]) {
        box('iron', [1.4, 12, 2.5], [u, 71, -16.6]);
        box('oxide', [1.8, 2, 3], [u, 76, -16.5], 0.2);
      }
      box('oxide', [13, 2.6, 5], [x, 77.5, -15.8], 0.36);
      box('seal', [9, 1.65, 2], [x, 76.5, -17.9]);
      box('workLight', [8, 0.64, 0.6], [x, 76.3, -18.9]);
      // Recessed lamps visible along the inside of each jamb.
      for (const z of [-9, 7]) {
        box('iron', [2.8, 16, 3.5], [42.7 * end, 16, z], 0.35);
        box('workLight', [0.48, 11.7, 1.2], [41.25 * end, 16, z]);
        for (const h of [10, 22])
          box('alloy', [3.4, 0.7, 3.8], [42.55 * end, h, z]);
      }
    }
    // Pressure header serves both banks; the large elbows turn back into
    // the jack manifolds, with steel saddles under the inspection walk.
    pipe(
      'oxide',
      [
        [-52, 62, -18],
        [-50, 62, -20],
        [-46, 62, -20],
        [-38, 62, -20],
        [38, 62, -20],
        [46, 62, -20],
        [50, 62, -20],
        [52, 62, -18],
      ],
      1.4,
    );
    for (let x = -42; x <= 42; x += 14) {
      box('iron', [1.4, 2, 9], [x, 60, -16.3]);
      box('iron', [1.4, 6, 1.4], [x, 63, -18]);
      add(
        'alloy',
        new T.CylinderGeometry(1.68, 1.68, 1, 16).rotateZ(Math.PI / 2),
        [x, 62, -20],
      );
      box('seal', [4.6, 1.55, 2.6], [x, 59.8, -19.8]);
      box('workLight', [3.7, 0.61, 0.45], [x, 59.66, -21.12]);
    }
    for (let i = -10; i <= 10; i++)
      box('iron', [0.29, 2.15, 0.28], [i * 6, 72.8, 14.9]);
    box('iron', [121, 0.32, 0.33], [0, 73.8, 14.9]);
  });
}

// One bay in the powerhouse. Running gear is supplied by the host.
// The impeller sits on (0,25,-19); the blind bay takes paired penstocks.
export function createGeneratingBay({ rotor = true } = {}) {
  return fabricate(({ box, shaft, casting, pipe, walk }) => {
    walk(53, 61.1, -30, 12);
    // The pressure return dives back into the wall above the foundation.
    // A separate, narrower service riser is paired with its support chase.
    pipe(
      'oxide',
      [
        [22, 56, -26],
        [22, 56, -29],
        [22, 54, -32],
        [22, 50, -32],
        [22, 8, -32],
        [22, 4, -32],
        [22, 2, -29],
        [22, 2, -25],
      ],
      1.6,
    );
    shaft('pressure', 0.59, 51, [24.8, 29, -31], 12, true);
    for (const y of [5, 18, 40, 53]) {
      box('iron', [5.8, 1.65, 4], [22.8, y, -29.2]);
      shaft('alloy', 1.93, 1, [22, y, -32], 14, true);
      shaft('iron', 0.87, 1.43, [24.8, y, -31], 10, true);
    }
    box('oxide', [7, 10, 6], [22.3, 29.5, -31.3], 0.48);
    box('iron', [7.5, 1.29, 6.45], [22.3, 34, -31.4], 0.24);
    box('iron', [7.5, 0.9, 6.45], [22.3, 24.68, -31.4], 0.19);
    for (const y of [26.7, 29, 31.3]) {
      box('pressure', [0.5, 0.76, 3.44], [18.73, y, -31.43], 0.08);
      shaft('alloy', 0.37, 0.51, [24.68, y, -34.51], 6);
    }
    shaft('iron', 2.9, 1.1, [22, 30, -34.5]);
    shaft('alloy', 1.95, 1.2, [22, 30, -35.5], 12);
    shaft('oxide', 1.32, 0.68, [22, 30, -36.3], 8);
    box('seal', [5.9, 1.32, 1], [22.25, 26, -34.33]);
    box('workLight', [4.8, 0.54, 0.49], [22.25, 26, -34.88]);
    // Lash the walk back to its bearing wall and shield the lifting lights.
    for (const side of [-1, 1]) {
      box('iron', [1.1, 4.1, 4], [11.5 * side, 59, -30]);
      box('iron', [1.25, 5.7, 13], [18 * side, 54, -24], 0, side * 0.25);
      box('pressure', [4, 12, 7], [19 * side, 6, -28], 0.53);
      box('alloy', [4.8, 1, 7.5], [19 * side, 12, -28]);
      box('iron', [4, 2.4, 5], [16 * side, 45, -28]);
      box('workLight', [2.8, 0.66, 2], [16 * side, 44, -29.4]);
    }
    if (!rotor) {
      // Rising mains turn through the brickwork behind the access balcony.
      for (const x of [-10, 0.8]) {
        pipe(
          'pressure',
          [
            [x, 0, -18],
            [x, 7, -18],
            [x, 31, -18],
            [x, 36, -18],
            [x, 40, -16],
            [x, 42, -11],
            [x, 42, -1],
          ],
          4.22,
        );
        for (const y of [3, 20, 34]) {
          shaft('iron', 4.94, 1.8, [x, y, -18], 18, true);
          shaft('alloy', 5.04, 0.5, [x, y, -18], 18, true);
          box('iron', [4, 2.5, 10], [x, y, -9]);
        }
      }
      box('oxide', [24, 5.2, 13], [-4, 14, -17.2], 0.55);
      for (const x of [-10, 0.8]) {
        shaft('iron', 3.8, 2, [x, 14, -23.4], 20);
        shaft('oxide', 3.2, 1.3, [x, 14, -24.68], 16);
        shaft('alloy', 1.36, 1, [x, 14, -25.6], 8);
      }
      return;
    }
    // Recessed volute with a turned intake, shoulder, bolt circle, axle and
    // service cap. Keep the full swept volume clear of the moving vanes.
    const datum = [0, 25, -19];
    shaft('seal', 19, 2.2, [0, 25, -12], 40);
    casting(
      'iron',
      datum,
      [
        [17.6, 7],
        [17.6, -4.2],
        [18.3, -5.2],
        [21, -5.2],
        [21, 7],
      ],
      48,
    );
    casting(
      'oxide',
      datum,
      [
        [17.85, -4.2],
        [17.85, -7],
        [18.36, -7.57],
        [20.7, -7.57],
        [21.14, -7],
        [21.14, -4.1],
      ],
      48,
    );
    casting(
      'alloy',
      datum,
      [
        [17.4, -3.55],
        [17.4, -7.25],
        [17.75, -7.7],
        [18.4, -7.7],
        [18.4, -7.2],
      ],
      48,
    );
    shaft('pressure', 3.8, 4.7, [0, 25, -14.8], 24);
    shaft('iron', 4.71, 0.47, [0, 25, -21.99], 32);
    for (let i = 0; i < 10; i++) {
      const theta = (Math.PI * i) / 5;
      shaft(
        'alloy',
        0.36,
        0.48,
        [Math.cos(theta) * 4, 25 + Math.sin(theta) * 4, -22.34],
        6,
      );
    }
    shaft('alloy', 3.37, 2, [0, 25, -22.2], 24);
    shaft('oxide', 2.81, 2.64, [0, 25, -24.2], 24);
    shaft('iron', 1.87, 0.87, [0, 25, -25.74], 12);
    shaft('alloy', 1.21, 0.54, [0, 25, -26.25], 8);
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) * Math.PI) / 12;
      shaft(
        'iron',
        0.49,
        0.68,
        [Math.cos(a) * 19.36, 25 + Math.sin(a) * 19.36, -26.78],
        6,
      );
    }
    for (const side of [-1, 1]) {
      box('oxide', [5, 9, 12], [side * 11, 5, -20], 0.52, side * 0.25);
      box('iron', [6, 1.5, 13], [side * 11.83, 1, -20]);
    }
  });
}

// Hoisting gear for the facing wall of the first generating bay. A narrow
// operating room occupies the raised portion above the travelling shutter.
export function createIntakeHoist() {
  return fabricate(({ box, shaft, casting, pipe, walk }) => {
    walk(51, 49.5, -7, 10);
    box('iron', [24, 13, 5], [4, 63, -5.5], 0.57);
    box('pressure', [27, 2, 9], [4, 70.25, -5], 0.32);
    box('stone', [25, 2.4, 8], [4, 56, -5], 0.32);
    for (let i = -2; i <= 2; i++)
      box('iron', [0.4, 11, 1.2], [4 + 4.2 * i, 63, -8.21]);
    for (const sign of [-1, 1]) {
      const x = sign * 26.3;
      box('iron', [5.8, 52, 6], [x, 26, -7], 0.55);
      box('oxide', [4.5, 48, 3], [x, 26, -10.5], 0.41);
      shaft('alloy', 1, 36, [x, 26, -12], 12, true);
      box('oxide', [8, 8.5, 8], [x, 43, -11], 0.8);
      shaft('iron', 3.33, 2.5, [x, 43, -15.5], 20);
      shaft('alloy', 2.65, 1.3, [x, 43, -16.8], 16);
      shaft('oxide', 1.95, 1.2, [x, 43, -17.63], 8);
      for (const y of [7, 17, 27, 37])
        box('pressure', [5.5, 1.1, 5.9], [x, y, -10.9]);
      box('iron', [5, 12, 4], [x, 16.5, -14], 0.42);
      box('workLight', [1.2, 9, 0.69], [x, 16.5, -16.13]);
      pipe(
        'oxide',
        [
          [x, 43, -9],
          [x, 48, -10],
          [x * 0.88, 51, -10],
          [x * 0.62, 51, -10],
          [x * 0.48, 51, -8],
          [x * 0.48, 51, -3],
        ],
        1.3,
      );
    }
    // The room above a closed gate remains occupied on approach.
    box('oxide', [34, 4, 5], [-6, 27, 12], 0.49);
    box('iron', [29, 2, 6], [-6, 11, 12], 0.29);
    for (const x of [-19, -12, -5, 2, 9])
      box('pressure', [1.9, 24, 4], [x, 19.2, 12.8], 0.22);
    casting(
      'iron',
      [-6, 27, 10],
      [
        [2, 1],
        [2, -3],
        [3, -3.6],
        [5, -3.6],
        [5.5, -3],
        [5.5, 1],
      ],
      24,
    );
    shaft('oxide', 3, 5, [-6, 27, 8], 20);
    shaft('alloy', 1.85, 2, [-6, 27, 5.6], 12);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      shaft(
        'alloy',
        0.37,
        0.63,
        [-6 + Math.sin(a) * 4, 27 + Math.cos(a) * 4, 6.16],
        6,
      );
    }
  });
}

// The zero datum is the operating platform. Extend each pier into the bed,
// independent of freeboard. Structural faces are kept separate from fittings.
export function createDischargePier({ depth }) {
  if (!Number.isFinite(depth) || depth <= 0)
    throw new RangeError('Foundation depth must be positive and finite');
  return fabricate(({ box, walk, shaft }) => {
    box('concrete', [65, depth, 54], [0, -depth / 2, 0], 1.6);
    for (const side of [-1, 1]) {
      box(
        'concrete',
        [11, depth + 12, 68],
        [side * 28, -depth / 2 + 5, 0],
        1.25,
      );
      box('iron', [8, depth, 5], [side * 28, -depth / 2, -35]);
      for (let y = -46; y > -depth + 6; y -= 86)
        box('stone', [10, 4, 9], [side * 28, y, -37], 0.32);
      box('pressure', [8, 23, 66], [side * 28, 16, 0], 1.1);
      box('alloy', [9, 2, 68], [side * 28, 25, 0], 0.22);
      shaft(
        'oxide',
        3.45,
        depth + 23,
        [side * 34, 11.4 - depth * 0.5, -16],
        12,
        true,
      );
    }
    box('seal', [46, 13, 60], [0, 6, 0]);
    box('stone', [49, 4, 20], [0, 0, -25], 0.32);
    box('iron', [49, 2, 20], [0, 1, -26]);
    box('pressure', [54, 12, 61], [0, 18, 0], 0.44);
    box('workLight', [44, 0.8, 1], [0, 12.4, -30.65]);
    walk(65, 16, -32, 16);
    box('stone', [68, 2, 70], [0, 27, 0], 0.32);
    box('iron', [67, 2, 48], [0, 33, 7]);
    box('gallery', [64, 5, 46], [0, 30, 7]);
    for (let x = -30; x <= 30; x += 6)
      box('iron', [0.65, 6, 1.8], [x, 30, -16]);
  });
}

export function createSurgeColumn({ depth, height = 128 }) {
  if (!Number.isFinite(depth) || depth <= 0)
    throw new RangeError('Foundation depth must be positive and finite');
  if (!Number.isFinite(height) || height <= 0)
    throw new RangeError('Column height must be positive and finite');
  return fabricate(({ box, shaft }) => {
    const cylinder = (kind, r, y, h) => shaft(kind, r, h, [0, y, 0], 32, true);
    cylinder('concrete', 32, -depth * 0.5, depth + 2);
    // The painted downpipes socket into a steel ring. Cast access
    // courses continue below it to keep the long drops in scale.
    cylinder('iron', 36, -39, 8);
    cylinder('alloy', 35, -43, 1.6);
    for (let y = -108; y > -depth + 25; y -= 125) {
      cylinder('iron', 33, y, 5);
      cylinder('pressure', 33.5, y + 3, 1.4);
    }
    cylinder('iron', 35, -4, 8);
    cylinder('pressure', 28, height * 0.5, height);
    for (const y of [6, height * 0.33, height * 0.66, height - 5]) {
      cylinder('iron', 29.2, y, 4.2);
      cylinder('alloy', 29.5, y + 1, 1);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x = Math.sin(a) * 30,
        z = Math.cos(a) * 30;
      shaft('oxide', 3.9, height + 38, [x, (height - 38) * 0.5, z], 12, true);
      for (const y of [height - 6, height * 0.33, 2, -36])
        shaft('iron', 4.4, 3.8, [x, y, z], 12, true);
    }
    cylinder('iron', 36, height, 5);
    cylinder('workLight', 35, height - 2.65, 0.75);
    cylinder('stone', 32, height + 7, 10);
    cylinder('iron', 32.5, height + 13, 3);
    cylinder('gallery', 31.4, height + 18, 8);
    cylinder('iron', 35, height + 23, 3);
    cylinder('pressure', 26, height + 27, 6);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      box(
        'alloy',
        [1.2, 9, 1.2],
        [Math.sin(a) * 31.4, height + 18, Math.cos(a) * 31.4],
      );
    }
    for (const x of [-20, 13]) {
      const h = x < 0 ? 26 : 14;
      shaft('iron', 0.78, h, [x, height + 30 + h / 2, 0], 10, true);
      shaft('signal', 1.05, 2.1, [x, height + 30 + h, 0], 10, true);
    }
  });
}

// Folding ship-to-shore derrick. Local +X points down the boom.
export function createQuayDerrick({ depth }) {
  if (!Number.isFinite(depth) || depth <= 0)
    throw new RangeError('Foundation depth must be positive and finite');
  return fabricate(({ add, box, shaft }) => {
    const beam = (a, b, w, kind = 'oxide') => {
      const p = new T.Vector3(...a),
        q = new T.Vector3(...b);
      const d = q.clone().sub(p);
      const g = new T.BoxGeometry(w, d.length(), w);
      g.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          d.normalize(),
        ),
      );
      add(kind, g, p.lerp(q, 0.5).toArray());
    };
    box('concrete', [63, depth, 67], [0, -depth / 2, 0], 1.45);
    box('iron', [67, 5, 71], [0, -2, 0], 0.3);
    // Fender piles, edge lights and the straddle rails are independent
    // of the slewing ring and stay anchored to the deep-water quay.
    box('pressure', [64, 15, 68], [0, -15, 0]);
    box('stone', [65, 2.7, 71], [0, -23, 0], 0.26);
    for (const sign of [-1, 1]) {
      box('alloy', [61, 0.55, 1.6], [0, 0.68, sign * 18]);
      for (const x of [-28, -14, 0, 14, 28]) {
        box('iron', [3.6, 18, 3], [x, -12, sign * 35]);
        box('oxide', [3.8, 3.4, 3.1], [x, -8.5, sign * 35]);
        box('workLight', [2.3, 0.61, 0.81], [x, -7, sign * 36.66]);
      }
      for (let y = -72; y > -depth + 15; y -= 81)
        box('iron', [61, 3, 3], [0, y, sign * 33.75]);
    }

    for (const z of [-18, 18]) {
      for (const side of [-1, 1]) {
        const x = 21 * side;
        box('iron', [13, 9, 12], [x, 4, z], 0.63);
        beam([x, 6, z], [8 * side, 62, z * 0.55], 6);
        beam([x, 8, z], [-8 * side, 59, z * 0.55], 2, 'iron');
        box('workLight', [6, 1, 2], [x, 7, z - 6]);
        box('iron', [5, depth, 6], [x, -depth / 2, Math.sign(z) * 33]);
      }
      beam([-19, 21, z * 0.88], [19, 21, z * 0.88], 3);
    }
    box('iron', [41, 7, 38], [0, 62, 0], 0.64);
    shaft('alloy', 16, 6, [0, 68, 0], 24, true);
    box('oxide', [81, 7, 21], [-13, 73, 0], 0.8);
    box('iron', [30, 18, 23], [-39, 83, 0], 0.85);
    box('stone', [28, 4, 24], [-40, 91, 0], 0.24);
    box('gallery', [21, 7, 23], [12, 81, 0]);
    box('iron', [25, 1.7, 25], [12, 85, 0], 0.24);
    for (const z of [-7, 7]) {
      beam([-22, 74, z], [-6, 129, z], 3.6);
      beam([16, 76, z], [-6, 129, z], 3.6);
      beam([-47, 87, z], [-6, 129, z], 1, 'iron');
      beam([-6, 129, z], [74, 115, z], 0.85, 'iron');
      beam([-6, 129, z], [119, 132, z], 0.91, 'iron');
      const point = (i, h) => [20 + 11 * i, 74 + i * 5.5 + h, z];
      for (const h of [0, 10]) beam(point(0, h), point(9, h), 2.35);
      for (let i = 0; i < 9; i++) {
        beam(point(i, 0), point(i, 10), 1.32);
        beam(point(i, i % 2 ? 10 : 0), point(i + 1, i % 2 ? 0 : 10), 1.25);
        beam(point(i, 0), [20 + 11 * i, 74 + i * 5.5, 0], 1.25, 'iron');
      }
      beam(point(9, 0), point(9, 10), 2);
      beam(point(7, 0), [97, 70, z], 0.46, 'iron');
    }
    box('iron', [13, 4, 19], [97, 69, 0], 0.25);
    box('oxide', [23, 3, 20], [97, 66, 0]);
    for (const x of [-6, 119]) {
      box('iron', [6, 4, 19], [x, 130, 0]);
      box('signal', [2, 2, 2], [x, 133, 0]);
      box('workLight', [3, 0.85, 1], [x, 130, -9.6]);
    }
  });
}
