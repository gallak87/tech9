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

// Tapering bifurcations with a central keel on the thicker stems. Branches
// twist out of plane so a bank reveals the thickness of the whole colony.
export function createGorgonian(canopy = false) {
  const points = [],
    colors = [];
  function stem(base, angle, depth, seed) {
    const phase = Math.sin(seed * 34.37);
    const radius = 0.064 * 0.66 ** depth;
    const reach =
      [0.083, 0.227, 0.24, 0.196, 0.17, 0.135][depth] * (1 + phase * 0.3);
    const axis = new T.Vector3(
      Math.sin(angle),
      Math.cos(angle),
      Math.sin(seed * 14.64) * 0.51,
    );
    const side = new T.Vector3(axis.y, -axis.x, phase * 0.3);
    const tip = base.clone().addScaledVector(axis, reach);
    const a = base.clone().addScaledVector(axis, -radius * 0.7);
    const b = tip.clone().addScaledVector(axis, radius * 0.38);
    const tone = 0.09 + depth * 0.19;
    function append(p, offset, r, light) {
      points.push(p.x + offset.x * r, p.y + offset.y * r, p.z + offset.z * r);
      colors.push(light, light * light, 0.8 * light * light);
    }
    function strip(v) {
      const endRadius = radius * (depth === 5 ? 0.26 : 0.7);
      const bend = base
        .clone()
        .lerp(tip, 0.47)
        .addScaledVector(v, phase * radius * 0.6);
      function quad(start, end, startRadius, tipRadius, shade) {
        append(start, v, -startRadius, shade);
        append(start, v, startRadius, shade);
        append(end, v, tipRadius, shade + 0.14);
        append(start, v, -startRadius, shade);
        append(end, v, tipRadius, shade + 0.14);
        append(end, v, -tipRadius, shade + 0.14);
      }
      if (depth < 4) {
        quad(a, bend, radius, 0.81 * radius, tone);
        quad(bend, b, 0.81 * radius, endRadius, tone + 0.12);
      } else {
        quad(a, b, radius, endRadius, tone);
        if (depth === 4) {
          // Short pale buds interrupt the outline of the outer forks.
          append(a, v, -radius, tone);
          append(bend, v, 0, tone + 0.12);
          append(
            bend.clone().addScaledVector(axis, reach * 0.39),
            v,
            -radius * 4,
            1.34,
          );
        }
      }
    }
    strip(side);
    if (depth < 2) strip(axis.clone().cross(side).normalize());
    if (depth === 5) return;
    const fork = [0.7, 0.5, 0.36, 0.37, 0.52][depth];
    for (const sign of [-1, 1])
      stem(
        tip,
        angle * 0.86 + sign * fork + phase * 0.12,
        depth + 1,
        seed * 2 + (sign + 1) / 2,
      );
  }
  stem(new T.Vector3(), 0.04, 0, canopy ? 7 : 1);
  // Low fans share a buried holdfast with the main stem.
  for (const side of [-1, 1])
    stem(new T.Vector3(), side * 1.1, 3, canopy ? side * 4 + 6 : side * 5 + 13);
  return geometry(points, colors);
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
  const pigments = ['#fc903c', '#ec5031', '#ffe6bb', '#f6be68', '#aadecc'];
  const seaLevel = track.waterY ?? 0;
  for (const side of [-1, 1]) {
    let i = 0;
    for (let s = 1800 + (side + 1) * 14; s < 4220; s += 51 + random() * 21) {
      const frame = groundFrame(track, s);
      const deck = frame.position.y;
      if (deck > seaLevel - 29) continue;
      // Leave two sightlines across the trough and a low shelf beneath
      // the return swim. Clearance also reserves both flight corridors.
      const crossing = s > 2070 && s < 2620;
      const top = Math.min(
        seaLevel - (crossing ? 63 : 13),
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
          root.y = y - 0.39;
          const height = j ? 5 + random() * 7 : 13 + random() * 5;
          const rotationY = yaw + side * (0.2 + random() * 0.99);
          const coral = pigments[(pigment + j) % pigments.length];
          batches.add(
            'fan',
            materials.fan,
            root.toArray(),
            [
              height * (species === 0 ? 0.57 : 0.95),
              height,
              height * (species === 0 ? 1.08 : 0.63),
            ],
            [0.08, rotationY, side * (0.12 + random() * 0.36)],
            coral,
          );
          if (species === 2 || j === 1) {
            batches.add(
              'reefRockB',
              materials.coral,
              root.toArray(),
              [5.8, 1.9, 4.5],
              [0, yaw + 1.1, 0.22],
              coral,
            );
          }
        }
      }
    }
  }
}
