import * as T from 'three';
import { groundFrame } from '../../../environment/placement.js';
import { nacreSeabedHeight } from './seabed.js';

// Paired buttresses have a buried foot, exposed joint, broken lip and an
// irregular upper surface that we can hit-test to root the living colonies.
export function createTrenchWall() {
  const points = [],
    colors = [],
    sides = 11;
  function point(row, i) {
    const a = (2 * Math.PI * (i % sides)) / sides;
    const [height, width] = [
      [-0.5, 1.06],
      [0.19, 0.93],
      [0.25, 0.66],
      [0.31, 0.86],
      [0.44, 0.65],
    ][row];
    const r =
      width *
      (0.91 + 0.13 * Math.sin(5 * a + row * 0.59) + 0.12 * Math.cos(3 * a));
    const fissure =
      Math.sin(a * 2 + 1) * 0.046 +
      Math.cos(a * 4 + row * 0.34) * 0.032 +
      0.042 * Math.sin(a - 1.3);
    return [
      Math.cos(a) * r + height * 0.21,
      height + fissure,
      Math.sin(a) * r + height * 0.31,
    ];
  }
  function face(a, b, c, tone) {
    points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(tone * 0.9, tone, tone * 1.07);
  }
  for (let i = 0; i < sides; i++) {
    for (let row = 0; row < 4; row++) {
      const a = point(row, i),
        b = point(row, i + 1),
        c = point(row + 1, i),
        d = point(row + 1, i + 1);
      const tint =
        [0.63, 0.76, 0.32, 0.87][row] * (0.93 + 0.09 * Math.sin(i * 7));
      face(a, c, b, tint);
      face(b, c, d, tint * 0.91);
    }
    face(point(4, i), [0, 0.49, 0], point(4, i + 1), 1);
    face(point(0, i + 1), [0, -0.5, 0], point(0, i), 0.48);
  }
  return geometry(points, colors);
}

function geometry(points, colors) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// The two halves of each frond fold around a curved spine. Local coordinates
// follow its sweep so the tiny cross-branches stay attached as the bank turns.
export function createGorgonian(canopy = false) {
  const points = [],
    colors = [],
    uv = [];
  function triangle(...vertices) {
    for (const { p, tone, x = 0, t = -1 } of vertices) {
      points.push(...p);
      colors.push(tone, tone ** 1.8, tone ** 2);
      uv.push(x, t);
    }
  }
  // A flared, buried foot with a pale apical growth point.
  function foot(i, y) {
    const a = i * Math.PI * 0.4,
      r = y < 0 ? 0.115 : 0.047;
    return {
      p: [r * Math.cos(a), y, r * Math.sin(a)],
      tone: y < 0 ? 0.1 : 0.43,
    };
  }
  for (let i = 0; i < 5; i++) {
    const a = foot(i, -0.09),
      b = foot(i + 1, -0.09),
      c = foot(i, 0.085),
      d = foot(i + 1, 0.085);
    triangle(a, b, c);
    triangle(b, d, c);
    triangle(c, d, { p: [0, 0.16, 0], tone: 0.61 });
  }
  for (let i = -5; i <= 5; i++) {
    const low = Math.abs(i) === 5,
      seed = i * 13.7 + (canopy ? 3 : 6);
    const angle = i * (low ? 0.226 : 0.296) + 0.08 * Math.sin(seed);
    const reach = low
      ? 0.53
      : 1 - 0.06 * Math.abs(i) + 0.075 * Math.cos(seed * 2);
    const bow = Math.sin(seed * 2.3);
    const depth = low ? Math.sign(i) * 0.38 : 0.24 * Math.cos(seed * 3.2);
    const segments = low ? 3 : Math.abs(i) === 4 ? 4 : 5;
    let prev;
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        wave = Math.sin(t * Math.PI);
      const a = angle * (1.13 - 0.24 * t) + 0.13 * wave * bow;
      const width =
        (0.027 * (1 - t) + 0.018 * t + 0.163 * wave * Math.sqrt(t)) *
        (low ? 0.83 : 1);
      const radius = reach * t;
      const row = [-1, 0, 1].map((x) => {
        const edge = x * width * (1 + 0.2 * Math.cos(seed + j * 5 + x));
        const tone = 0.24 + 0.93 * t + 0.12 * Math.sin(seed + x) + 0.07 * x * x;
        return {
          p: [
            radius * Math.sin(a) + edge * Math.cos(a),
            0.043 + radius * Math.cos(a) - edge * Math.sin(a),
            depth * t +
              0.079 * wave * bow +
              edge * Math.sin(seed + t * 3) -
              0.42 * Math.abs(edge),
          ],
          tone,
          x,
          t,
        };
      });
      if (prev)
        for (let k = 0; k < 2; k++) {
          triangle(prev[k], prev[k + 1], row[k]);
          triangle(prev[k + 1], row[k + 1], row[k]);
        }
      prev = row;
    }
  }
  const g = geometry(points, colors);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}

// Staggered plates grow from one buried core into scalloped, upturned lips.
export function createPlateCoral() {
  const points = [],
    colors = [];
  for (let plate = 0; plate < 3; plate++) {
    const yaw = plate * 2.4;
    const center = [0, -0.26, 0];
    function vertex(i, outer) {
      const a = i * Math.PI * 0.25 + yaw;
      const r = (outer ? 0.59 : 0.49) * (1 + 0.23 * Math.cos(a * 4 + yaw));
      return [
        0.4 * Math.cos(yaw) + Math.cos(a) * r,
        0.18 + plate * 0.28 + (outer ? 0.12 : 0) + 0.23 * Math.cos(3 * a + yaw),
        0.4 * Math.sin(yaw) + Math.sin(a) * r,
      ];
    }
    for (let i = 0; i < 8; i++) {
      const a = vertex(i, false),
        b = vertex(i + 1, false),
        c = vertex(i, true),
        d = vertex(i + 1, true);
      points.push(...center, ...b, ...a, ...a, ...b, ...c, ...b, ...d, ...c);
      for (const tone of [0.08, 0.32, 0.32, 0.32, 0.32, 0.86, 0.32, 0.86, 0.86])
        colors.push(tone, tone ** 2, tone ** 2);
    }
  }
  const g = geometry(points, colors);
  const uv = new Float32Array(g.attributes.position.count * 2);
  uv.fill(-1);
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  return g;
}

export function plantTrench({
  track,
  batches,
  materials,
  place,
  placements,
  seabedY,
  random,
}) {
  const colonies = [];
  function colony(shape, root, size, rotation, tint, depth = 0.69) {
    colonies.push({ shape, root, size, rotation, tint, depth });
  }
  const pigments = ['#fc903c', '#ec5031', '#ffe6bb', '#f6be68', '#aadecc'];
  const seaLevel = track.waterY ?? 0;
  for (const side of [-1, 1]) {
    let i = 0;
    for (
      let s = track.surfaceCrossings[0] + 65 + (side + 1) * 14;
      s < track.surfaceCrossings[1];
      s += 51 + random() * 21
    ) {
      const frame = groundFrame(track, s);
      const deck = frame.position.y;
      if (deck > seaLevel - 29) continue;
      // Leave two sightlines across the trough and a low shelf beneath
      // the return swim. Clearance also reserves both flight corridors.
      const crossing = s > 4830 && s < 5630;
      const top = Math.min(
        crossing ? deck - 5 : seaLevel - 13,
        deck + 33 + side * 26 * Math.cos(s / 154) + random() * 25,
      );
      const far = Math.sin(s / 126 + side) > 0.76;
      const p = place(
        s,
        side,
        (far ? 132 : 82) + random() * 13,
        40,
        seabedY - 38,
        top,
        'reef-colony',
      );
      if (!p) continue;
      const site = placements.at(-1);
      const species = i++ % 3;
      site.species = ['branching-antler', 'sea-fan', 'encrusting-boulder'][
        species
      ];
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      const pigment = Math.floor(random() * pigments.length);
      // Fallen blocks on the inboard side of the reservation. Vary sizes and
      // spacing without consuming any of the living colony random stream.
      for (let j = 0; j < 2; j++) {
        const phase = s * 0.16 + side * 3 + j * 1.68;
        const foot = p
          .clone()
          .addScaledVector(frame.right, -side * (35 + Math.sin(phase) * 4))
          .addScaledVector(
            frame.tangent,
            (j - 0.5) * 24 + Math.cos(phase * 2) * 6,
          );
        const r = 6 + 3 * Math.cos(phase * 0.52);
        batches.add(
          'talus',
          materials.basalt,
          [foot.x, nacreSeabedHeight(track, foot.x, foot.z), foot.z],
          [r * 0.86, r * (0.54 + 0.29 * Math.sin(phase)), r],
          [0.25 * Math.cos(phase), yaw + phase, 0.28 * Math.sin(phase)],
          j === 1 ? '#7e909a' : '#93a2a7',
        );
      }
      for (let level = 0; level < 2; level++) {
        const q = p
          .clone()
          .addScaledVector(frame.right, side * (level ? -15 : 5))
          .addScaledVector(frame.tangent, level ? (random() - 0.5) * 24 : 0);
        const floor = nacreSeabedHeight(track, q.x, q.z) - 22;
        const peak = top - 12 - level * (11 + random() * 26);
        const pos = [q.x, (peak + floor) / 2, q.z];
        const size = [level ? 19 : 29, peak - floor, level ? 27 : 36];
        const rotation = [0, yaw + random() * 1.65 - 0.825, 0];
        batches.add(
          'trenchWall',
          materials.basalt,
          pos,
          size,
          rotation,
          level ? '#b5c4c2' : '#92a0b6',
        );
        // Skip some crests entirely, then cluster several heights on the
        // more sheltered lip, instead of evenly spacing a tree on each rock.
        const count = (i + level) % 4 === 0 ? 0 : level ? 3 : 1;
        for (let j = 0; j < count; j++) {
          const root = q
            .clone()
            .addScaledVector(frame.tangent, (random() - 0.5) * 10 + j * 4)
            .addScaledVector(frame.right, -side * (level ? 4 : 9));
          const y = batches.surface(
            'trenchWall',
            pos,
            size,
            rotation,
            root.x,
            root.z,
          );
          if (y === null) continue;
          // Shelter smaller colonies below the crest on the exposed rock
          // face. Their feet must hit a real triangle, including on overhangs.
          if (j) {
            const shelf = root
              .clone()
              .addScaledVector(frame.right, -side * (5 + j * 2))
              .addScaledVector(frame.tangent, j === 1 ? -8 : 2);
            const lower = batches.surface(
              'trenchWall',
              pos,
              size,
              rotation,
              shelf.x,
              shelf.z,
            );
            if (lower !== null && lower > deck - 28 && lower < y)
              root.copy(shelf);
          }
          const height = j ? 4 + random() * 7 : 10 + random() * 9;
          const rotationY = yaw + side * (0.2 + random() * 0.99);
          const coral = pigments[(pigment + j) % pigments.length];
          colony(
            'fan',
            root,
            [
              height * (species === 0 ? 0.57 : 0.95),
              height,
              height * (species === 0 ? 1.08 : 0.63),
            ],
            [
              0.11 * Math.sin(i + j),
              rotationY,
              side * (0.14 + random() * (j ? 0.78 : 0.52)),
            ],
            coral,
          );
          if (!level && (i % 3 === 1 || i % 5 === 3)) {
            const shoot = root
              .clone()
              .addScaledVector(frame.tangent, -4)
              .addScaledVector(frame.right, -side * 3);
            const ledge = batches.surface(
              'trenchWall',
              pos,
              size,
              rotation,
              shoot.x,
              shoot.z,
            );
            if (ledge !== null) {
              colony(
                'fan',
                shoot,
                [height * 0.62, height * 0.38, height * 0.45],
                [0, rotationY + 0.7, -side * 0.67],
                pigments[(pigment + 1) % pigments.length],
                0.42,
              );
            }
          }
          if (species === 2 || j === 1) {
            colony(
              'plateCoral',
              root,
              [5.9, 2.1, 4.9],
              [0, yaw + i * 1.6, 0.12],
              coral,
            );
          }
        }
      }
    }
  }
  // Tide-facing steps. Stagger the two sides so the eye follows the
  // outside of each bend. The last stand sits below the return sightline.
  const terraces = [
    [3420, 1, -22],
    [3510, 1, -8],
    [3580, -1, -16],
    [3670, 1, 5],
    [3750, -1, 1],
    [3820, -1, -15],
    [3955, 1, 11],
    [4010, 1, -5],
    [4180, -1, 3],
    [4270, -1, -13],
    [4370, -1, 6],
    [4435, 1, 9],
    [4520, 1, -3],
    [4600, 1, -23],
    [4710, -1, -9],
    [4850, -1, -25],
    [4960, 1, -26],
    [5165, 1, -22],
    [5230, -1, -26],
    [5420, -1, -22],
    [5500, 1, -14],
    [5590, 1, 8],
    [5640, -1, 3],
    [5700, 1, 4],
    [5790, -1, -10],
  ];
  for (const [index, [s, side, rise]] of terraces.entries()) {
    const { position, tangent, right } = groundFrame(track, s);
    const crown = Math.min(seaLevel - 46, position.y + rise);
    const p = place(s, side, 76, 26, seabedY - 40, crown + 44, 'reef-terrace');
    if (!p) continue;
    const yaw = Math.atan2(tangent.x, tangent.z);
    const base = nacreSeabedHeight(track, p.x, p.z) - 15;
    for (let tier = 0; tier < 2; tier++) {
      const lip = p.clone().addScaledVector(tangent, tier ? -11 : 4);
      const peak = crown - tier * 17;
      batches.add(
        'trenchWall',
        materials.basalt,
        [lip.x, (peak + base) / 2, lip.z],
        [tier ? 11 : 18, peak - base, tier ? 11 : 19],
        [0, yaw + Math.sin(index) * 0.4, 0],
        tier ? '#89c1c3' : '#a6c8cb',
      );
      for (let i = 0; i < 3; i++) {
        const root = lip
          .clone()
          .addScaledVector(right, (i - 1) * 5)
          .addScaledVector(tangent, i * 3 - 4);
        const height =
          (i === 1 ? 32 : 16) * (tier ? 0.53 : 1) + Math.sin(index * 9 + i) * 4;
        const tint = ['#ff9a43', '#ff5125', '#ffe19d', '#fa7947'][
          (index + i + tier) % 4
        ];
        colony(
          'fan',
          root,
          [height * 0.82, height, height * 0.62],
          [0.1, yaw + side * 0.45 + i * 0.3, (1 - i) * 0.54 + side * 0.19],
          tint,
        );
        if (tier)
          colony('plateCoral', root, [5, 3.8, 6], [0, yaw + i, 0], '#ffc469');
      }
    }
  }
  // Neighbouring ledges can cover an earlier wall. Wait until the last
  // wall is in place to seat each colony on the uppermost actual triangle.
  return () => {
    for (const { shape, root, size, rotation, tint, depth } of colonies) {
      const y = batches.reefSurface(root.x, root.z);
      if (y === null) throw new Error('The trench colony missed its shelf');
      batches.add(
        shape,
        materials.fan,
        [root.x, y - depth, root.z],
        size.map((v) => Math.min(v, seaLevel - y - 3)),
        rotation,
        tint,
      );
    }
  };
}
