import * as T from 'three';
import { leaders } from './oak-shell.js';
import { crownShore, lakeTreeSites } from './lake.js';

const UP = new T.Vector3(0, 1, 0);

// Grow a blade of wood up from a curving bank. Much taller than it is
// wide, a buttress continues below grade rather than balancing on one tip.
function plate(path, girth) {
  const spine = new T.CatmullRomCurve3(path);
  const position = [],
    color = [],
    uv = [],
    index = [];
  const steps = 30;
  const sides = 18;
  const length = spine.getLength();
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const p = spine.getPointAt(t);
    const right = spine.getTangentAt(t).cross(UP).normalize();
    const width = girth * (0.04 + 0.96 * Math.pow(t, 0.68));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const rib = Math.sin(a * 5 + t * 6);
      const h = (Math.cos(a) + 1) / 2;
      const q = p
        .clone()
        .addScaledVector(
          right,
          width * Math.sin(a) * (1.49 - h * 0.85 + 0.14 * rib),
        );
      q.y = T.MathUtils.lerp(-175, p.y, h);
      const light = (0.59 + 0.23 * rib) * (0.56 + h);
      position.push(q.x, q.y, q.z);
      color.push(light * 0.9, light, light * 0.84);
      uv.push((t * length) / 6.5, (k / sides) * 72);
      if (j < steps && k < sides) {
        const i = j * (sides + 1) + k;
        const b = i + sides + 1;
        index.push(i, i + 1, b, b, i + 1, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function addButtresses({ track, radial, add, branch, grow, random }) {
  // Two shoulders start beside the river. Their ridges continue up and
  // across the cut so pilots see the opening even when hugging either rail.
  for (const side of [-1, 1]) {
    const bank = (s, offset, y) => {
      const f = track.sample(s);
      return f.position
        .clone()
        .addScaledVector(f.right, side * offset)
        .setY(y);
    };
    const path = [
      bank(side < 0 ? 290 : 375, 99, -48),
      bank(490, 84, 46),
      bank(612, 101, side < 0 ? 85 : 65),
      bank(719, 138, 143),
      bank(780, 176, side < 0 ? 246 : 196),
    ];
    if (add('bark', plate(path, 58))) {
      branch('bark', path, [3, 11, 18, 24, 29], 26, 15);
      grow(path[2], side < 0 ? 3.45 : 0.3, 96, 0.38);
    }
    const heel = bank(1160, 104, -65);
    const inlet = [
      heel,
      bank(1130, 118, 53),
      bank(1030, 133, 141),
      bank(888, 148, 201),
      bank(787, 108, 233),
    ];
    branch('bark', inlet, [35, 41, 21, 38, 12], 33, 20);
    branch(
      'bark',
      [bank(1240, 83, -65), bank(1190, 72, 37), inlet[2], inlet[3]],
      [16, 13, 24, 6],
      22,
      13,
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + random() * 0.19;
    if (a > 4.5 && a < 5.6) continue;
    const path = [
      radial(a + 0.17, 802 + random() * 130, -77),
      radial(a + 0.12, 723 + random() * 55, 36),
      radial(a + 0.03, 664, 96 + random() * 95),
      radial(a, 593, 245 + random() * 102),
      radial(a - 0.04, 533, 320 + random() * 50),
    ];
    if (add('bark', plate(path, 56 + random() * 28)))
      branch('bark', path, [7, 18, 29, 26, 14], 20, 12);
  }
}

// A fixed bearing and reach for each major fork breaks up the silhouette
// at all distances. The smaller crowns are the same four grown oak forms
// seen along the river, here leaned into the mass of their parent limb.
export function addCrown({ radial, branch, grow, shell, random }) {
  for (const [a, rise, span, drift] of leaders) {
    const top = shell.edges(a).top;
    const path = [
      radial(a, 536, top - 243),
      radial(a - drift * 0.13, 537, top - 104),
      radial(a, 544, top - 19),
      radial(a + drift * 0.34, 548 + span * 0.3, top + rise * 0.43),
      radial(a + drift, 540 + span * 0.75, top + rise * 0.74),
      radial(a + drift * 1.1, 540 + span, top + rise),
    ];
    if (!branch('bark', path, [9, 67, 79, 63, 43, 13], 31, 22)) continue;
    grow(path[5], a + drift, 247 + random() * 110, 0.51);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const yaw = a + drift * 0.54 + side * (0.21 + 0.19 * random());
      const spread = 610 + (i < 2 ? 75 : 148) + random() * 108;
      const knee = radial(yaw, spread, top + rise * i * 0.18);
      const collar = path[1 + i].clone().lerp(knee, 0.56);
      collar.y -= 15;
      const tip = radial(yaw + 0.05 * side, spread + 59, knee.y + 70);
      if (
        branch(
          'bark',
          [path[1 + i], collar, knee, tip],
          [25, 37, 23, 6],
          21,
          15,
        )
      )
        grow(tip, yaw + side * 0.76, 181 + random() * 118, 0.77);
    }
  }
  // The spring is seated at the end of a rising limb in the hollow.
  // Leave the line between its tip and the open fork over the lake clear.
  const source = radial(0, 0, 505);
  const feeder = [
    radial(3.89, 545, 425),
    radial(4.01, 389, 462),
    radial(4.16, 247, 499),
    radial(4.1, 130, 485),
    source,
  ];
  if (!branch('bark', feeder, [64, 55, 42, 34, 22], 31, 19))
    throw new Error('Spring bough crosses the ascent');
  grow(feeder[2], 1.4, 146, 0.4);
  grow(feeder[3], 0.18, 75, 0.6);
}

// Frame the far end of the jump with two uneven shoulders. Keep open water
// directly under the flight and a slot between the trunks for the road.
export function addLakeGroves({ branch, grow, random, metrics }) {
  const rim = crownShore();
  for (const [i, height] of lakeTreeSites) {
    const p = rim[i].clone().addScaledVector(UP, -3);
    const a = i < 50 ? 1.3 : i < 80 ? 2.66 : 0.64;
    if (!grow(p, a, height, 0.1 + random() * 0.34)) continue;
    metrics.shoreTrees++;
    for (const side of [-1, 1]) {
      const shoulder = p.clone().addScaledVector(UP, height * 0.15);
      const foot = rim[i + side * 4].clone();
      const knee = rim[i + side * 2].clone().addScaledVector(UP, 20);
      branch('bark', [shoulder, knee, foot], [height * 0.046, 10, 2], 9, 9);
    }
  }
}
