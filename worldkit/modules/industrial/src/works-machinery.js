import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// One buffer per finish, in the assembly's own metre frame. Placed copies
// share these buffers. The caller owns the returned geometry.
function fabricate(recipe) {
  const batches = new Map();
  const part = (kind, geometry, xyz, rotation) => {
    if (rotation) geometry.applyQuaternion(rotation);
    geometry.translate(...xyz);
    if (geometry.index) {
      const flat = geometry.toNonIndexed();
      geometry.dispose();
      geometry = flat;
    }
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind).push(geometry);
  };
  const box = (kind, size, xyz, bevel = 0) =>
    part(
      kind,
      bevel
        ? new RoundedBoxGeometry(...size, 1, bevel)
        : new T.BoxGeometry(...size),
      xyz,
    );
  const beam = (kind, a, b, width, depth = width) => {
    const start = new T.Vector3(...a);
    const end = new T.Vector3(...b);
    const dir = end.clone().sub(start);
    part(
      kind,
      new T.BoxGeometry(width, dir.length(), depth),
      start.lerp(end, 0.5).toArray(),
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      ),
    );
  };
  const lathe = (kind, xyz, r, h, sides = 16, axis = 'y', base = r) =>
    part(
      kind,
      new T.CylinderGeometry(r, base, h, sides),
      xyz,
      axis === 'y'
        ? null
        : new T.Quaternion().setFromAxisAngle(
            axis === 'z' ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1),
            Math.PI / 2,
          ),
    );
  recipe({ box, beam, lathe, part });
  return Array.from(batches, ([kind, pieces]) => {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    return { kind, geometry };
  });
}

// Replaceable bolsters key into a recessed die carrier. The side guides
// telescope independently of the platen's fixed flanges and lifting eyes.
export function createForgeTooling({ width, depth, height }) {
  const x = width / 2,
    y = height / 2,
    z = depth / 2;
  const shoe = fabricate(({ box, beam, lathe }) => {
    box('cast', [width - 1.1, height - 3.6, depth - 3.4], [0, 0.66, 0], 0.48);
    box('steel', [width, 1.2, depth], [0, y - 0.6, 0], 0.18);
    box('dark', [width - 0.18, 0.7, depth - 0.12], [0, -y + 2.68, 0], 0.12);
    box('caution', [width, 2.4, depth], [0, -y + 1.2, 0], 0.14);
    for (let i = -2; i <= 2; i++) {
      const dx = (i * (width - 2)) / 5;
      box(
        'dark',
        [(width - 2) / 5 - 0.23, 0.22, depth - 0.9],
        [dx, -y + 0.11, 0],
      );
      for (const dz of [-7, 0, 7])
        box('steel', [(width - 2) / 5 - 0.72, 0.19, 5.8], [dx, -y + 0.08, dz]);
    }
    lathe('dark', [0, y + 0.78, 0], 7.6, 1.6, 36, 'y', 8.9);
    lathe('polished', [0, y + 1.7, 0], 6.5, 0.48, 36);
    lathe('steel', [0, y + 2.3, 0], 5.3, 1.1, 36, 'y', 6.3);
    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * i) / 9;
      lathe(
        'polished',
        [Math.cos(a) * 7.12, y + 1.7, Math.sin(a) * 7.12],
        0.32,
        0.62,
        6,
      );
    }
    for (const s of [-1, 1]) {
      const face = s * (z - 0.84);
      box('steel', [width - 1.6, 5.45, 0.42], [0, 0.75, s * (z - 1.55)], 0.15);
      // Angled webs around the deep triangular relief in each cheek.
      for (const k of [-1, 1]) {
        const dx = k * (x - 5.4);
        box('shell', [9.9, 5.4, 1.4], [dx, 0.7, face], 0.25);
        box(
          'dark',
          [2.72, 4.02, 1.35],
          [k * (x - 2.28), 0.78, s * (z - 0.77)],
          0.22,
        );
        box(
          'signal',
          [1.13, 2.38, 0.36],
          [k * (x - 2.28), 0.8, s * (z - 0.06)],
          0.15,
        );
        for (const yy of [-0.46, 0.03, 0.52, 1.01, 1.5, 1.99])
          box('dark', [1.4, 0.08, 0.23], [k * (x - 2.28), yy, s * (z + 0.1)]);
        box('dark', [2.0, 1.04, 0.28], [k * (x - 7.37), 1.43, s * (z - 0.13)]);
        for (const yy of [-1.1, 2.75])
          for (const xx of [4.4, 9.48]) {
            lathe(
              'dark',
              [k * (x - xx), yy, s * (z - 0.15)],
              0.35,
              0.28,
              12,
              'z',
            );
            lathe('steel', [k * (x - xx), yy, s * z], 0.21, 0.26, 6, 'z');
          }
        const cx = k * (x - 5);
        lathe('dark', [cx, y + 0.73, s * 8.8], 3.24, 1.54, 24, 'y', 3.85);
        lathe('steel', [cx, y + 1.74, s * 8.8], 2.26, 0.58, 24);
        lathe('polished', [cx, y + 2.23, s * 8.8], 1.98, 0.44, 24);
      }
      box('dark', [20.6, 4.36, 0.33], [0, 0.62, s * (z - 1.32)], 0.14);
      for (let i = -2; i <= 2; i++) {
        beam(
          'shell',
          [i * 4, -1.68, face],
          [i * 4 + (i % 2 ? -1 : 1) * 2, 3.34, face],
          0.88,
          1.49,
        );
        beam(
          'shell',
          [i * 4, -1.68, face],
          [i * 4 - (i % 2 ? -1 : 1) * 2, 3.34, face],
          0.88,
          1.49,
        );
      }
      for (let i = -10; i <= 10; i++)
        lathe('dark', [i * 2, y - 0.55, s * z], 0.19, 0.17, 6, 'z');
      box('shell', [1.35, 5.48, depth - 4], [s * (x - 0.75), 0.75, 0], 0.22);
      for (let i = -3; i <= 3; i++)
        box('dark', [0.52, 2.82, 0.44], [s * (x - 0.17), 0.67, 1.2 * i]);
    }
  });
  const rams = fabricate(({ lathe }) => {
    lathe('polished', [0, 0, 0], 4.68, 1, 40);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        lathe('polished', [sx * (x - 5), 0, sz * 8.8], 1.51, 1, 20);
  });
  const crown = fabricate(({ lathe, box }) => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const ax = sx * (x - 5),
          az = sz * 8.8;
        lathe('dark', [ax, -4, az], 3.18, 10, 20);
        lathe('steel', [ax, -9, az], 2.34, 0.86, 20);
        lathe('amber', [ax, -2.2, az], 3.34, 0.73, 20);
      }
    box('shell', [width - 2, 4, depth - 1], [0, 0, 0], 0.42);
    lathe('steel', [0, -4, 0], 7.28, 6, 36);
    lathe('dark', [0, -7.4, 0], 6.13, 1.6, 36);
  });
  return { shoe, rams, crown };
}

// An inspection walk with two pipe returns, cantilever brackets and safety
// rail. Its local -X edge faces the operator, +X lands on the service wall.
export function createInspectionWalk() {
  return fabricate(({ box, beam, lathe }) => {
    box('dark', [6, 0.68, 58], [3, 0, 0]);
    box('steel', [0.62, 1.3, 58], [0.23, -0.25, 0]);
    box('amber', [0.38, 0.36, 58], [0.14, 0.38, 0]);
    for (const y of [1.32, 2.25]) box('amber', [0.18, 0.18, 58], [0.16, y, 0]);
    for (let z = -28.8; z <= 29; z += 3.6)
      box('steel', [0.19, 2, 0.2], [0.16, 1.3, z]);
    for (const [r, h] of [
      [0.61, -1.8],
      [0.35, -3.18],
    ]) {
      lathe('steel', [1.6, h, 0], r, 57, 10, 'z');
      for (const z of [-28.3, -16, 16, 28.3])
        lathe('dark', [1.6, h, z], r + 0.23, 0.76, 12, 'z');
      for (const z of [-28.5, 28.5])
        lathe('cast', [1.6, h, z], r + 0.11, 0.45, 10, 'z');
    }
    for (const z of [-24, -12, 0, 12, 24]) {
      box('steel', [12, 1, 1.56], [6, -0.81, z]);
      beam('dark', [0.3, -0.88, z], [8, -7, z], 0.78, 1.05);
      box('dark', [0.45, 2.7, 0.68], [0.33, -2.03, z]);
      box('steel', [4, 0.54, 0.71], [2, -3.8, z]);
    }
    for (const z of [-22, 0, 22]) {
      box('dark', [1.42, 4.32, 1.48], [0.65, 2.22, z]);
      box('steel', [1.68, 0.34, 1.69], [0.62, 4.42, z]);
      box('fixture', [1.39, 1.92, 1.4], [0.44, 3.27, z]);
      box('fixture', [0.48, 0.5, 5.2], [-0.06, -0.36, z]);
    }
  });
}

// Bolt-on gear for a forging receiver and the 154 m gantry. Front is -Z.
// Both fit outside the load opening. The lifting ropes follow the payload
// and are routed separately by the scene.
export function createTransferRigging() {
  const clamp = fabricate(({ box, beam, lathe }) => {
    box('dark', [286, 4, 11], [0, 139, -109]);
    for (const y of [141.9, 144]) box('amber', [285, 0.65, 0.65], [0, y, -114]);
    for (let x = -140; x <= 140; x += 10)
      box('steel', [0.64, 4, 0.7], [x, 142, -114]);
    for (const s of [-1, 1]) {
      for (const x of [101, 150]) {
        for (const y of [24, 112]) {
          lathe('dark', [s * x, y, -114.2], 6.5, 2, 16, 'z');
          lathe('steel', [s * x, y, -116], 4.6, 2.5, 8, 'z');
          lathe('cast', [s * x, y, -117.5], 2.8, 1.5, 6, 'z');
        }
      }
      const axis = s * 126;
      box('dark', [22, 80, 5], [axis, 68, -115], 1.2);
      lathe('steel', [axis, 67, -122], 4.4, 60, 24);
      lathe('amber', [axis, 86, -122], 6.5, 30, 20);
      for (const y of [33, 71, 98]) {
        box('dark', [22, 8, 18], [axis, y, -120], 1);
        box('shell', [16, 5.4, 4], [axis, y, -129], 0.55);
        for (const dx of [-6, 6])
          lathe('cast', [axis + dx, y, -131], 1, 1.25, 6, 'z');
      }
      for (const x of [143, 149]) {
        lathe('dark', [s * x, 64, -116], 2, 68, 12);
        for (const y of [31, 64, 97])
          lathe('steel', [s * x, y, -116], 2.6, 3, 12);
      }
      for (const x of [39, 81, 106, 138]) {
        box('dark', [14, 6, 12], [s * x, 137, -109]);
        box('fixture', [10, 2, 3], [s * x, 135, -114]);
        beam('steel', [s * x, 143, -106], [s * x, 153, -111], 2, 3);
      }
      for (const y of [15, 109]) {
        box('dark', [4, 16, 7], [s * 88, y, -114]);
        box('fixture', [2, 13, 2], [s * 88, y, -118]);
      }
    }
  });
  const crane = fabricate(({ box, beam, lathe }) => {
    for (const s of [-1, 1]) {
      const x = 77 * s,
        drum = 38 * s;
      for (const y of [33, 114, 176]) {
        box('dark', [22, 9, 26], [x, y, 0], 0.9);
        box('amber', [21, 3, 3], [x, y, -14]);
        box('fixture', [9, 1.9, 2], [x, y - 2.8, -13]);
      }
      box('dark', [5, 158, 5], [s * 82, 104, -13]);
      for (let y = 40; y < 177; y += 22)
        box('steel', [7, 2, 8], [s * 82, y, -13]);
      box('steel', [32, 3, 24], [x, 119, -9]);
      for (const dx of [-12, 12])
        beam('dark', [x + dx, 118, -19], [x + dx * 0.45, 103, -7], 2.5);
      for (const dx of [-15, -5, 5, 15])
        box('steel', [0.7, 5, 0.7], [x + dx, 123, -21]);
      box('amber', [32, 0.8, 0.8], [x, 125, -21]);
      for (const dx of [-15, 15]) {
        box('steel', [5, 17, 22], [drum + dx, 215, -20], 1);
        lathe('amber', [drum + dx, 218, -25], 10, 3.7, 20, 'x');
      }
      lathe('dark', [drum, 218, -25], 7.75, 28, 24, 'x');
      for (let dx = -12; dx <= 12; dx += 2)
        lathe('steel', [drum + dx, 218, -25], 8.1, 1.24, 20, 'x');
      box('dark', [12, 6, 15], [drum, 207, -21]);
      box('fixture', [8, 2, 2], [drum, 206, -29]);
      for (let i = 0; i < 3; i++)
        beam(
          'steel',
          [s * i * 24, 211, -12],
          [s * (i + 1) * 24, 232, -12],
          2.7,
        );
    }
  });
  const marker = fabricate(({ box }) => {
    box('dark', [4.6, 6.8, 9], [0, -1.2, 0], 0.32);
    box('amber', [3.5, 4.9, 8], [0, 4.2, 0], 0.35);
    box('steel', [3.8, 1.4, 8.3], [0, 5.24, 0]);
    box('fixture', [2.4, 1.2, 8.6], [0, 5.24, 0]);
    box('dark', [2.9, 1.4, 8.18], [0, 3.2, 0]);
  });
  return { clamp, crane, marker };
}

// Split crown gear and bearing pedestal for the main shaft. The ring
// profile runs continuously around the wheel, with bevels on the flanks.
export function createWorksFlywheel() {
  const rotor = fabricate(({ lathe, part }) => {
    const axle = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      Math.PI / 2,
    );
    function ring(kind, x, inner, outer, depth, teeth = 0) {
      const section = new T.Shape();
      const n = teeth || 96;
      const profile = teeth
        ? [
            [0, outer - 5],
            [0.23, outer - 5],
            [0.36, outer],
            [0.65, outer],
            [0.78, outer - 5],
          ]
        : [[0, outer]];
      for (let i = 0; i < n; i++)
        for (const [tick, r] of profile) {
          const a = ((i + tick) * 2 * Math.PI) / n;
          const method = i === 0 && tick === 0 ? 'moveTo' : 'lineTo';
          section[method](r * Math.cos(a), r * Math.sin(a));
        }
      section.closePath();
      const hole = new T.Path();
      hole.absarc(0, 0, inner, 0, 2 * Math.PI, true);
      section.holes.push(hole);
      part(
        kind,
        new T.ExtrudeGeometry(section, {
          depth,
          curveSegments: 48,
          bevelThickness: 0.38,
          bevelSize: 0.32,
          bevelSegments: 1,
        }),
        [x - depth / 2, 0, 0],
        axle,
      );
    }
    ring('cast', 0, 76, 99, 23, 56);
    ring('steel', 12, 81, 92, 2.2);
    ring('dark', 13.6, 85, 88, 1.9);
    ring('amber', 13, 77.5, 80, 2.5);
    lathe('dark', [0, 0, 0], 32, 32, 48, 'x');
    lathe('steel', [0, 0, 0], 16, 156, 48, 'x');
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        dy = Math.cos(a),
        dz = Math.sin(a);
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a);
      const web = (kind, x, y, w, h, d) =>
        part(kind, new T.BoxGeometry(w, h, d), [x, y * dy, y * dz], q);
      web('dark', 0, 53, 14, 51, 12);
      for (const sign of [-1, 1]) web('steel', sign * 7.4, 54, 2.1, 52, 15);
      web('cast', 9, 54, 2.4, 51, 9);
      web('shell', 11.6, 75, 5.8, 9, 18);
      for (const sign of [-1, 1]) {
        lathe(
          'dark',
          [14.7, 75 * dy - sign * 5 * dz, 75 * dz + sign * 5 * dy],
          1.9,
          2,
          6,
          'x',
        );
        const angle = a + sign * 0.13;
        lathe(
          'steel',
          [14.9, 86.5 * Math.cos(angle), 86.5 * Math.sin(angle)],
          1.25,
          2.3,
          6,
          'x',
        );
      }
    }
  });
  const pedestal = fabricate(({ box, lathe, beam }) => {
    box('dark', [54, 18, 106], [65, -90, 0], 1.5);
    box('cast', [47, 68, 63], [65, -48, 0], 2.8);
    box('steel', [49, 6, 86], [65, -6, 0], 1.3);
    lathe('dark', [65, 0, 0], 37, 49, 48, 'x');
    lathe('shell', [87, 0, 0], 34, 11, 48, 'x');
    lathe('steel', [93, 0, 0], 29, 3.5, 48, 'x');
    lathe('dark', [95, 0, 0], 24, 4, 48, 'x');
    lathe('amber', [97, 0, 0], 18, 3, 48, 'x');
    lathe('cast', [99, 0, 0], 15, 5, 36, 'x');
    lathe('steel', [102, 0, 0], 9, 3, 12, 'x');
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      lathe(
        'dark',
        [94, 31.2 * Math.cos(a), 31.2 * Math.sin(a)],
        1.38,
        4,
        6,
        'x',
      );
    }
    for (const s of [-1, 1]) {
      for (const z of [37, 41]) lathe('dark', [72, 0, s * z], 1.8, 18, 8);
      box('dark', [116, 10, 35], [0, 4, s * 119], 1);
      box('amber', [114, 4, 36], [0, -6, s * 119]);
      box('steel', [8, 122, 26], [58, -56, s * 119], 1);
      for (const y of [-12, -62, -112]) {
        box('dark', [9, 10, 32], [62, y, s * 119], 1);
        box('fixture', [2, 2.4, 17], [66, y, s * 119]);
      }
      beam('steel', [90, -87, s * 44], [84, -12, s * 25], 6, 9);
    }
    box('steel', [100, 14, 194], [42, -105, 0], 2);
  });
  return { rotor, pedestal };
}

// A replaceable slide with recessed signal grilles inside the collision box.
export function createSlideTool({ width, height, depth }) {
  return fabricate(({ box, lathe }) => {
    const x = width / 2,
      y = height / 2,
      z = depth / 2;
    box('cast', [width - 1.8, height - 0.8, depth - 1], [0, 0, 0], 0.64);
    for (const s of [-1, 1]) {
      box('steel', [1.3, height - 2, depth - 2], [s * (x - 0.79), 0, 0], 0.28);
      box('caution', [width, 3, depth], [0, s * (y - 1.5), 0], 0.24);
      box('dark', [width - 1.2, height - 6, 1.4], [0, 0, s * (z - 0.8)], 0.4);
      box('signal', [2.6, height - 8, 0.38], [0, 0, s * (z - 0.19)], 0.14);
      for (const dx of [-3.5, 3.5]) {
        box('shell', [3.3, height - 6.5, 1], [dx, 0, s * (z - 0.5)], 0.28);
        for (const dy of [-4, 4])
          lathe('dark', [dx, dy, s * (z - 0.04)], 0.55, 0.08, 6, 'z');
      }
      for (let i = -2; i <= 2; i++)
        box('steel', [0.7, 9, 2.4], [s * (x - 0.35), 0, i * 5.7], 0.2);
    }
  });
}

// Cradle mounted below a cooling bank, with a grated service edge and
// diagonal ties running to the transverse girder under the bearing.
export function createCoolingCradle() {
  return fabricate(({ box, beam, lathe }) => {
    box('dark', [60, 38, 32], [0, -62, 0]);
    for (const s of [-1, 1]) {
      const face = s * 79;
      box('cast', [86, 6, 11], [0, -46, s * 69]);
      box('steel', [88, 2.3, 12], [0, -21, face]);
      box('amber', [88, 1, 1], [0, -21, s * 85]);
      for (const y of [-18, -16.5])
        box('steel', [88, 0.46, 0.42], [0, y, s * 84]);
      for (let x = -42; x <= 42; x += 7)
        box('steel', [0.43, 4, 0.44], [x, -18.36, s * 84]);
      for (const x of [-32, -14, 14, 32]) {
        box('dark', [6, 5, 16], [x, -25, s * 77]);
        beam('steel', [x, -26, face], [x, -38, s * 72], 2.8);
        box('fixture', [7, 1.3, 2], [x, -24, s * 85]);
      }
      for (const x of [-25, 25]) {
        beam('cast', [x, -46, s * 69], [x, -74, s * 11], 7.2, 9);
        beam('steel', [x, -60, s * 39], [x, -45, s * 39], 4);
        box('steel', [11, 9, 10], [x, -46, s * 68]);
        lathe('dark', [x, -46, s * 73], 3.9, 2, 12, 'z');
        lathe('amber', [x, -46, s * 74], 2.1, 1.8, 6, 'z');
      }
      for (let i = 0; i <= 12; i++) {
        const a = (i * Math.PI) / 12;
        lathe(
          'dark',
          [34 * Math.cos(a), 31 + 34 * Math.sin(a), s * 68.8],
          1.12,
          1.5,
          6,
          'z',
        );
      }
    }
  });
}

// Guide cheeks stay on the frame. The gland travels up the slot with
// the return stroke and surrounds the independently telescoping shaft.
export function createSlideGuide() {
  const guide = fabricate(({ box, lathe }) => {
    box('dark', [1.8, 38, 25], [23, 12.4, 0]);
    for (const z of [-12.5, 12.5]) {
      box('steel', [3.4, 39, 4], [24, 12.4, z], 0.48);
      box('amber', [0.9, 34, 1.5], [25.4, 12.4, z]);
      for (const y of [-4, 6, 19, 29])
        lathe('dark', [25.9, y, z], 0.93, 0.63, 6, 'x');
    }
  });
  const gland = fabricate(({ box, lathe }) => {
    box('cast', [2.4, 16, 20], [0, 0, 0], 0.35);
    lathe('dark', [1.4, 0, 0], 7.4, 1.7, 24, 'x');
    lathe('steel', [2.6, 0, 0], 6.1, 1.6, 24, 'x');
    lathe('dark', [3.4, 0, 0], 4.6, 0.68, 24, 'x');
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      lathe(
        'cast',
        [3.45, Math.cos(a) * 5.34, Math.sin(a) * 5.34],
        0.41,
        0.46,
        6,
        'x',
      );
    }
  });
  return { guide, gland };
}

// Inset rail signal. Origin on the wall, local +X outboard, +Z along
// the line. The lens is held by two oversized insulating end cheeks.
export function createWorksRailLamp() {
  return fabricate(({ box }) => {
    box('dark', [0.31, 0.88, 4.46], [-0.055, 0.81, 0]);
    box('fixture', [0.155, 0.41, 3.38], [-0.239, 0.815, 0]);
    for (const sign of [-1, 1]) {
      box('steel', [0.44, 1.03, 0.26], [-0.085, 0.81, sign * 1.92]);
    }
  });
}

// Grounded on +Y. Keep the return header datum at 121 m as the chimney
// changes height. A turned lip and a recessed floor expose the flue bore
// when the line passes above the plant.
export function createHeatRecoveryStack({ radius, height }) {
  return fabricate(({ box, part }) => {
    const ring = (kind, y, h, top, bottom = top, open = false) =>
      part(kind, new T.CylinderGeometry(top, bottom, h, 36, 1, open), [
        0,
        y + h / 2,
        0,
      ]);
    const throat = radius * 0.54;
    box('cast', [radius * 2.6, 16, radius * 2.6], [0, 8, 0], 1.92);
    ring('dark', 15, 14, radius, radius * 1.22);
    ring('shell', 28, 48, radius);
    ring('copper', 75, 48, radius * 0.91);
    for (const y of [32, 72, 120]) ring('steel', y, 5, radius * 1.08);
    const up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < 28; i++) {
      const a = (i * Math.PI) / 14;
      part(
        i % 4 ? 'dark' : 'shell',
        new T.BoxGeometry(i % 4 ? 1.8 : 3.8, 44, radius * 0.18),
        [radius * 0.96 * Math.sin(a), 98, radius * 0.96 * Math.cos(a)],
        new T.Quaternion().setFromAxisAngle(up, a),
      );
    }
    ring('shell', 124, 22, throat, radius);
    ring('dark', 145, height - 145, throat, throat, true);
    ring('amber', height - 32, 8, throat + 0.6, throat + 0.6, true);
    ring('steel', height - 12, 4, throat + 2, throat + 2, true);
    part(
      'cast',
      new T.LatheGeometry(
        [
          [throat + 1, height - 10],
          [throat + 1, height - 1],
          [throat, height],
          [throat - 2, height],
          [throat - 3, height - 1],
          [throat - 3, height - 46],
        ].map(([r, y]) => new T.Vector2(r, y)),
        36,
      ),
      [0, 0, 0],
    );
    ring('cavity', height - 48, 3, throat - 2);
  });
}

// Bolts to a 200 m drum at y=0. The exposed cartridges between the two
// compression rings feed a pair of high return elbows above the collector.
export function createExchangerCrown() {
  return fabricate(({ lathe, part }) => {
    lathe('shell', [0, 7, 0], 98, 10, 64, 'y', 101);
    lathe('steel', [0, 14, 0], 99, 4, 64);
    lathe('cavity', [0, 37, 0], 85, 43, 64);
    lathe('steel', [0, 60, 0], 98, 5, 64);
    lathe('shell', [0, 68, 0], 88, 11, 64, 'y', 98);
    lathe('dark', [0, 76, 0], 78, 6, 48);
    lathe('cast', [0, 88, 0], 41, 20, 40, 'y', 53);
    lathe('steel', [0, 100, 0], 44, 5, 40);

    const up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < 48; i++) {
      const angle = (Math.PI * i) / 24;
      const at = (r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];
      const rotation = new T.Quaternion().setFromAxisAngle(up, angle);
      const plate = (kind, size, r, y) =>
        part(kind, new T.BoxGeometry(...size), at(r, y), rotation);
      if (i % 6) {
        lathe('copper', at(90, 37), 4.5, 44, 10);
      } else {
        plate('cast', [13, 72, 14], 98, 35);
        plate('steel', [16, 10, 16], 99, 11);
        plate('steel', [16, 10, 16], 99, 59);
        plate('dark', [9, 23, 2], 105, 35);
        plate('fixture', [3, 18, 1], 106, 35);
      }
    }

    for (const z of [-18, 18]) {
      const path = new T.CatmullRomCurve3(
        [
          [-64, 77],
          [-64, 108],
          [-58, 121],
          [-41, 125],
          [36, 125],
          [50, 119],
          [55, 106],
          [55, 77],
        ].map(([x, y]) => new T.Vector3(x, y, z)),
      );
      part('copper', new T.TubeGeometry(path, 30, 9, 12), [0, 0, 0]);
      for (const x of [-64, 55]) lathe('dark', [x, 84, z], 12, 11, 16);
      for (const x of [-32, 0, 30]) lathe('steel', [x, 125, z], 11, 5, 16, 'x');
    }
  });
}

// Two supply lines on the front (-Z) face of a cast pier, between foot
// and bearing. The collars key back into the column through the baseplate.
export function createBearingFeed({ height }) {
  return fabricate(({ lathe, box }) => {
    const half = height / 2;
    box('dark', [15, height, 2], [0, 0, 0]);
    for (const x of [-3.5, 3.5])
      lathe('copper', [x, 0, -3.25], 2.65, height - 2, 10);
    for (const y of [4 - half, 0, half - 4]) {
      box('steel', [17, 8, 9], [0, y, -2.6]);
      box('dark', [12, 4, 1], [0, y, -7.5]);
      box('fixture', [8, 1.8, 0.7], [0, y, -8.25]);
    }
  });
}

// A suspended pair of bus bars and work lights. Mount the hangers on the
// underside of the girder with the run parallel to local X.
export function createWorksBusway({ span }) {
  return fabricate(({ box, lathe }) => {
    for (const z of [-3.5, 3.5]) lathe('steel', [0, -5, z], 2.8, span, 10, 'x');
    for (let i = -3; i <= 3; i++) {
      const x = (i * (span - 9)) / 6;
      box('cast', [9, 10, 15], [x, -4.5, 0]);
      box('dark', [12, 3, 17], [x, -10, 0]);
      box('fixture', [8, 1.4, 12], [x, -11.9, 0]);
    }
  });
}

// A shielded inspection lantern. Origin at the middle of the existing
// post cap. The rain lip projects over the lens on both approaches.
export function createStormLantern() {
  return fabricate(({ box, beam }) => {
    box('steel', [1.23, 1.43, 1.36], [0, -7.48, 0]);
    box('paint', [1.02, 3.02, 1.03], [0, -5.35, 0]);
    box('steel', [0.96, 1.35, 1.05], [0, -1.02, 0]);
    box('dark', [3.95, 0.24, 3.18], [0, 0.43, 0]);
    for (const sign of [-1, 1]) {
      beam('paint', [0, -2.35, 0], [sign * 1.44, -0.47, 0], 0.29, 0.57);
      box('fixture', [2.65, 0.54, 0.18], [0, -0.065, sign * 1.275]);
      box('fixture', [0.115, 0.46, 1.89], [sign * 1.715, -0.085, 0]);
      box('steel', [0.24, 0.91, 2.85], [sign * 1.46, -0.06, 0]);
    }
  });
}

// A terraced strip of housing above a service cut, downhill towards -Z.
// The deep plinth beds into the ridge instead of resting on four corners.
export function createTerracedWard(variant = 0, { serviceWalk = false } = {}) {
  return fabricate(({ box }) => {
    const count = 3 + (variant % 2);
    const high = variant % 3 === 0;
    box('wall', [154, 201, 76], [0, -100.5, 0]);
    box('iron', [155, 3, 78], [0, -1, 0]);
    for (let x = -68; x <= 68; x += 34) {
      box('wall', [5, 175, 11], [x, -87, -41]);
      box('pipe', [3.2, 152, 3.6], [x, -78, -47]);
    }
    if (serviceWalk) {
      // The inspection floor crosses the buttress heads and returns along
      // one flank. Leave the weight of the foundation visible underneath.
      const y = -14 - (variant % 3) * 9;
      box('iron', [156, 3.2, 15], [0, y, -43]);
      box('wall', [156, 3.5, 16], [0, y + 6, -42]);
      box('gallery', [153, 4.7, 8], [0, y + 3, -44]);
      for (let x = -68; x <= 68; x += 34)
        box('iron', [5.8, 8.5, 5], [x, y + 3, -48]);
      box('wall', [10, 4, 81], [76, y + 0.5, -7]);
    }
    const pitch = 148 / count;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * pitch;
      const h =
        30 + ((variant * 13 + i * 5) % 9) * 9 + (high && i === 1 ? 62 : 0);
      const front = -29 + ((variant + i) % 4) * 7;
      const depth = 34 - front;
      box('gallery', [pitch - 2, h, depth], [x, h / 2, 34 - depth * 0.5]);
      box('roof', [pitch + 1, 2.8, depth + 3], [x, h + 0.65, 34 - depth * 0.5]);
      for (let y = 12; y < h - 6; y += 20) {
        box('wall', [pitch, 2.1, 7], [x, y, front - 2.5]);
        if ((i + variant) % 3 === 0)
          box('strip', [pitch * 0.53, 0.78, 1], [x, y - 1.45, front - 3]);
      }
      box('iron', [pitch * 0.48, 5, 16], [x, h + 3.5, 14]);
      if (h > 80) box('gallery', [pitch * 0.64, 16, 31], [x, h + 10, 3]);
    }
  });
}
