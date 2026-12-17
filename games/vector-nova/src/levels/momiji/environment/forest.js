import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';
import { landscape, extent } from './land.js';
import { villageLots } from './village.js';
import { canopyAtlas, nursery } from './canopy.js';
import { shadeMap, rockGardens } from './gardens.js';
import { createLeafDrift } from './leaves.js';

const { floor, sin, cos, abs, hypot, min } = Math;
const tones = [
  '#d72212',
  '#ae1114',
  '#ea501d',
  '#fb8f14',
  '#f8bd31',
  '#9a220a',
  '#661323',
  '#27513d',
  '#1f342c',
  '#556d2b',
].map((hex) => new T.Color(hex));
const bark = new T.Color('#452930'),
  cane = new T.Color('#7c8541');
const joint = new T.Color('#a4a760');
const ginkgo = ['#b05808', '#e9880a', '#f8bd31', '#ffd646', '#be6810'].map(
  (hex) => new T.Color(hex),
);
const field = (x, z) =>
  sin(0.017 * x + 0.009 * z) + cos(z * 0.031) + sin(z * 0.018 - x * 0.025);

export function createForest({ track }, valley) {
  const group = new T.Group(),
    land = landscape(track),
    atlas = canopyAtlas();
  const random = seededRandom(1731934);
  const mat = new T.MeshBasicMaterial({
    map: atlas,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.36,
  });
  const lots = villageLots(track).map((l) => ({
    ...l,
    s: sin(l.yaw),
    c: cos(l.yaw),
  }));
  const bins = new Map();
  const shadow = shadeMap(valley.shade);
  const { bamboo, ridge, cedars, cascade } = track.landmarks;

  function plot(x, z, near) {
    const w = near ? 300 : 750;
    const key = (near ? 'road' : 'slope') + floor(x / w) + '/' + floor(z / w);
    if (!bins.has(key)) bins.set(key, { bed: nursery(), near });
    return bins.get(key).bed;
  }
  function seed(x, z, edge) {
    const y = land.height(x, z) - 0.8;
    if (y < 0.4) return;
    const road = land.nearest(x, z);
    const d = road.distance,
      s = road.station;
    if (d < 27 || (!edge && d < 51)) return;
    // Leave a clear wedge from each torii opening to the bronze drum.
    // The clipping extends along the entry, where the first capture is made.
    for (const { center, side } of track.bells) {
      const dx = x - center.x;
      const along = side * (z - center.z);
      if (
        hypot(dx, along) < 89 ||
        (dx > -16 &&
          dx < 86 &&
          along > 0 &&
          along < 170 &&
          dx > along * 0.4 - 24)
      )
        return;
    }
    const near = d < 69;
    const grove = field(x, z);
    const groveType = s >= bamboo && s < ridge - 94 && d < 67;
    const golden = s >= ridge;
    const cedar =
      !groveType &&
      !golden &&
      (grove > 1.4 || random() < (s >= cedars && s < cascade ? 0.69 : 0.12));
    const height = groveType
      ? 27 + random() * 18
      : (14 + random() * 17) * (cedar ? 1.42 : 1);
    const radius = min(d - 19.5, height * (cedar ? 0.24 : 0.52));
    // Keep the sightline from the torii across the rim of the first bend.
    if (z > 82 && z < 306 && x > -180 && x < 200 && y + height > 133) return;
    if (
      lots.some(
        (l) =>
          abs(l.c * (x - l.x) - l.s * (z - l.z)) <
            l.width * 0.5 + radius * 0.68 &&
          abs(l.s * (x - l.x) + l.c * (z - l.z)) <
            l.depth * 0.5 + radius * 0.68,
      )
    )
      return;
    const angle = random() * 6.28;
    const id = cedar
      ? 7 + floor(2 * random())
      : golden
        ? 3 + floor(2 * random())
        : grove < -0.9
          ? 3 + floor(2 * random())
          : [0, 0, 1, 1, 2, 5, 6][floor(random() * 7)];
    // Break the long ridge into sunlit fans and pockets of deep amber.
    const color = golden
      ? ginkgo[floor(2.5 + 2.4 * sin(0.023 * x + 0.041 * z + 0.43 * grove))]
      : tones[id];
    const { spray, stem, bough } = plot(x, z, near);
    shadow(x, z, radius);
    const light =
      (0.71 + 0.2 * random() + 0.08 * grove) *
      (golden ? 0.68 + 0.23 * sin(0.1 * z) : 1);
    if (near) {
      const shrub = tones[random() < 0.7 ? 9 : id];
      for (let i = 0; i < 3; i++)
        spray(0, x, y + 2, z, 12, 6, i * 1.1, 0.23, shrub, 0.58);
    }
    if (groveType) {
      for (let j = 0; j < 8; j++) {
        const ax = x + random() * 6 - 3,
          az = z + random() * 6 - 3;
        const bend = 5 * random() - 2.5,
          h = height * (0.72 + 0.35 * random());
        const by = land.height(ax, az) - 1.6;
        const lean = 1.85 * sin(j * 2.4 + angle);
        stem(ax, by, az, bend, h, lean, 0.29, 0.09, cane, 4);
        // Scatter nodes and fronds along the leaning culm.
        for (let i = 1; i <= 5; i++) {
          const t = 0.112 * i,
            r = 0.32 - 0.21 * t;
          if (d < 40)
            stem(
              ax + bend * t,
              by + h * t,
              az + lean * t,
              0,
              0.15,
              0,
              r,
              r,
              joint,
              4,
            );
          const f = 0.45 + i * 0.104 + 0.054 * cos(angle + j);
          spray(
            2,
            ax + bend * f,
            by + h * f,
            az + lean * f,
            7.5,
            8,
            angle + 2 * i + j,
            0.72,
            tones[9],
            light * (0.37 + 0.14 * i + 0.29 * cos(j)),
          );
        }
      }
      return;
    }
    if (!near && !cedar && d < 135) {
      // Smaller, offset crowns keep the near hills from reading as
      // a single line of identical discs from the opposite bank.
      for (let j = 0; j < 3; j++) {
        const a = angle + 2.4 * j;
        spray(
          0,
          x + cos(a) * radius * 0.41,
          y + height * (0.36 + 0.21 * j),
          z + sin(a) * radius * 0.41,
          radius * 1.98,
          height * 0.79,
          a,
          0.3 * sin(a),
          color,
          light * (0.49 + j * 0.29),
        );
      }
      return;
    }
    if (!near || cedar) {
      for (let j = 0; j < 2; j++)
        spray(
          cedar ? 1 : 0,
          x,
          y + height * 0.48,
          z,
          radius * (cedar ? 2.5 : 2.58),
          height * 1.18,
          angle + (j * Math.PI) / 2,
          cedar ? 0 : 0.075,
          color,
          light * (cedar ? 1.19 : 0.87),
        );
      if (!near) return;
      stem(x, y, z, 0, 0.81 * height, 0, 0.72, 0.19, bark);
      for (let j = 0; j < 19; j++) {
        const t = j / 19,
          a = angle + 2.4 * j;
        const r = radius * (1 - t * 0.87) * (0.98 + 0.13 * sin(j * 4));
        bough(
          x + cos(a) * r * 0.61,
          y + height * (0.23 + 0.78 * t),
          z + sin(a) * r * 0.61,
          r * 1.2,
          r * 1.78,
          a,
          -0.49,
          color,
          light * (1 + t + 0.38 * cos(a)),
        );
      }
      return;
    }
    // Fork the trunk and wind boughs upward around it. The lower, longer
    // limbs carry wide flattened clusters, catching light on their ridges.
    const leanX = cos(angle) * radius * 0.12,
      leanZ = sin(angle) * radius * 0.12;
    stem(
      x,
      y - 2,
      z,
      leanX,
      height * 0.47 + 2,
      leanZ,
      height * 0.046,
      height * 0.025,
      bark,
    );
    stem(
      x + leanX,
      y + height * 0.47,
      z + leanZ,
      0,
      height * 0.32,
      0,
      height * 0.026,
      height * 0.007,
      bark,
    );
    const gap = golden && sin(x * 0.19 + z * 0.12) > 0.27;
    for (let j = 0; j < 9; j++) {
      const a = angle + 2.4 * j,
        t = j / 9;
      const r = radius * (0.64 - 0.48 * t) * (golden ? 0.77 : 1);
      const dx = cos(a) * r,
        dz = sin(a) * r;
      const cy = y + height * (0.52 + t * 0.48 + (gap ? 0.14 * (1 - t) : 0)),
        cx = x + leanX + dx,
        cz = z + leanZ + dz;
      stem(
        x + leanX,
        y + height * 0.43,
        z + leanZ,
        dx,
        cy - (y + height * 0.43),
        dz,
        height * 0.016,
        0.09,
        bark,
        3,
      );
      const sun = light * (0.67 + t * 0.75 + 0.24 * cos(a));
      const size = radius * (gap ? 0.52 : golden ? 0.76 : 0.96);
      bough(
        cx,
        cy + 0.056 * height,
        cz,
        size * (1.1 + random() * 0.37),
        size * 1.18,
        a,
        0.53,
        color,
        sun * 0.98,
      );
      spray(
        0,
        cx,
        cy,
        cz,
        size * 1.29,
        height * (gap ? 0.27 : 0.36),
        a,
        0.28,
        color,
        sun,
      );
      spray(
        0,
        cx,
        cy,
        cz,
        size * 1.13,
        height * 0.29,
        a + 1.45,
        -0.53,
        color,
        sun * 0.87,
      );
    }
  }
  for (let s = 0; s < track.length; s += 8 + random() * 6) {
    const f = track.sample(s);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    for (const side of [-1, 1]) {
      const u = (28 + random() * 19) * side;
      seed(f.position.x + u * cos(yaw), f.position.z - u * sin(yaw), true);
    }
  }
  for (let z = 20 - extent; z < extent - 22; z += 15)
    for (let x = 20 - extent; x < extent - 22; x += 15)
      seed(x + random() * 16, z + random() * 16, false);

  rockGardens(track, land, plot, shadow);
  valley.shade.needsUpdate = true;
  const blocks = [];
  for (const [name, { bed, near }] of bins) {
    const mesh = new T.Mesh(bed.finish(), mat);
    mesh.name = 'Momiji / ' + name;
    group.add(mesh);
    blocks.push({ mesh, near });
  }
  const drift = createLeafDrift(track);
  group.add(drift.group);
  return {
    group,
    update(frame, time) {
      const eye = frame.camera?.position;
      if (eye)
        for (const { mesh, near } of blocks) {
          const d = mesh.geometry.boundingBox.distanceToPoint(eye);
          mesh.visible = d < (near ? 1350 : 2590);
          mesh.castShadow = near && d < 245;
        }
      drift.update(frame, time);
    },
    dispose() {
      drift.dispose();
      for (const { mesh } of blocks) mesh.geometry.dispose();
      atlas.dispose();
      mat.dispose();
      group.clear();
    },
  };
}
