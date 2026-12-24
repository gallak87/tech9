import * as T from 'three';
import { getShip } from '../catalog.js';
import { fitHelmet } from './helmet.js';
import { fitJacket } from './jacket.js';
import { createArmRig } from './arm-rig.js';
import { createSuitDye, createSuitMaterial } from './fabric.js';

// Millimetres from the spindle, +Z toward the pilot. Tilt is the inward
// slope of the grip. Pad depths run from index to little finger, measured
// forward from the grip center. The first paddleCount fingers rest on
// the shifter, the rest follow the curved rubber.
const fittings = {
  kestrel: {
    center: [181, 54, 5],
    tilt: 0,
    padDepth: [46, 42, 37, 31],
    paddleCount: 0,
    thumb: [134, 60, 37],
    cloth: 0x961521,
  },
  shrike: {
    center: [181, 29, -3],
    tilt: 0.03,
    padDepth: [36, 35, 33, 36],
    paddleCount: 0,
    thumb: [134, 39, 70],
    cloth: 0x00777a,
  },
  bastion: {
    center: [134, 12, -6],
    tilt: -0.04,
    padDepth: [51, 51, 51, 49],
    paddleCount: 4,
    thumb: [101, -4, 66],
    cloth: 0xc6500e,
  },
  needle: {
    center: [188, 23, 1],
    tilt: 0.18,
    padDepth: [56, 54, 36, 37],
    paddleCount: 2,
    thumb: [136, 17, 71],
    cloth: 0x7539ab,
  },
};

const { sin, cos, exp, PI } = Math;
const { smoothstep } = T.MathUtils;
const tau = PI * 2;
const V = T.Vector3;
const black = new T.Color(0x39363b);
const hide = new T.Color(0x484045);
const seam = new T.Color(0x100e14);
const ivory = new T.Color(0xf5eee1);
const graphite = new T.Color(0x444854);

function tailor(gloves, sleeves) {
  const positions = [],
    colors = [],
    uv = [],
    indices = [],
    joints = [],
    weights = [];
  let side = 1,
    first = 0;
  // Mirror the right arm and reverse its winding for the left. All
  // panels share one draw and blend at most two neighbouring bones.
  function grid(rows, cols, point) {
    const start = positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const [p, c, light, u, v, bone = 0, mix = 0] = point(i, j);
        positions.push(side * p.x * 0.001, p.y * 0.001, p.z * 0.001);
        if (c === gloves.color) gloves.mark(colors.length / 3, light);
        if (c === sleeves.color) sleeves.mark(colors.length / 3, light);
        colors.push(c.r * light, c.g * light, c.b * light);
        uv.push(u, v);
        joints.push(first + bone, first + bone + (mix > 0 ? 1 : 0), 0, 0);
        weights.push(1 - mix, mix, 0, 0);
        if (i && j) {
          const d = start + i * (cols + 1) + j,
            a = d - cols - 2,
            b = a + 1,
            e = d - 1;
          if (side === 1) indices.push(a, b, e, b, d, e);
          else indices.push(a, e, b, b, e, d);
        }
      }
    }
  }
  return {
    grid,
    arm(i) {
      side = i ? 1 : -1;
      first = i * 3;
    },
    finish() {
      const g = new T.BufferGeometry();
      g.setIndex(indices);
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
      g.computeVertexNormals();
      return g;
    },
  };
}

// Sweep the sections along a curled finger. Transport the cross section
// through each bend to keep the cloth grain continuous over the joints.
function finger(cut, origin, path, axis, finish) {
  const points = path.map(([x, y, z]) => new V(x, y, z).add(origin));
  let along = 0;
  const rows = points.map((point, i) => {
    const direction = points[Math.min(i + 1, path.length - 1)]
      .clone()
      .sub(points[Math.max(0, i - 1)])
      .normalize();
    axis = axis.clone().projectOnPlane(direction).normalize();
    if (i) along += point.distanceTo(points[i - 1]);
    return { point, axis, cross: direction.cross(axis), along };
  });
  cut.grid(path.length - 1, 14, (i, j) => {
    const { point, axis, cross, along } = rows[i];
    const [, , , r, h, shade = 1] = path[i];
    const t = (tau * j) / 14;
    const p = point
      .clone()
      .addScaledVector(axis, cos(t) * r)
      .addScaledVector(cross, sin(t) * h);
    return [
      p,
      finish(i, j),
      shade * (0.48 + 0.52 * sin(t) ** 2),
      j / 7,
      along / 36,
    ];
  });
}

// More closely spaced vertices at the seams and edges of the inlay
// let the panels follow the curvature of the glove without decals.
function panelAngle(j, inner, edge, end) {
  if (j < 7) return T.MathUtils.lerp(-PI, inner - 0.1, j / 7);
  if (j <= 13)
    return inner + [-0.1, -0.07, -0.035, 0, 0.034, 0.062, 0.1][j - 7];
  if (j <= 19) return T.MathUtils.lerp(inner + 0.1, edge, (j - 13) / 6);
  if (j <= 22) return [edge + 0.012, end - 0.012, end][j - 20];
  if (j <= 31) return T.MathUtils.lerp(end, -0.17, (j - 22) / 9);
  if (j <= 37) return -0.17 + (j - 31) * 0.036;
  return T.MathUtils.lerp(0.046, PI, (j - 37) / 11);
}

function fitFingers(cut, fit, grip, cloth) {
  // Let each finger rise out of its knuckle, then lay the pads across
  // the far face. The little finger stops short of the longer fingers.
  const fingers = [
    // Radius, length reduction, fingertip rise, knuckle inset.
    [11.2, 3, 6, 4],
    [11.6, 0, 3, 0],
    [11.1, 3, 1, 1],
    [10, 10, -1, 3],
  ];
  for (let k = 0; k < fingers.length; k++) {
    const y = 36 - k * 22;
    const base = grip.clone().add(new V(-fit.tilt * y, y, 0));
    const [r, shorter, rise, inset] = fingers[k];
    const tip = k === 0 ? 5 : 0;
    // A paddle occupies the space behind the grip. Carry the proximal
    // joint past its outer edge and lay the pad flat across its face.
    const paddle = k < fit.paddleCount;
    const z = -fit.padDepth[k];
    const d = paddle ? 0 : z + 35;
    const path = paddle
      ? [
          [35 - inset, -8],
          [35 - inset, -14],
          [34 - inset * 0.5, z + 28],
          [32 - inset * 0.5, z + 19],
          [28, z + 12],
          [22, z + 6],
          [14, z + 2],
          [5, z],
          [-3 + shorter * 0.25, z],
          [-10 + shorter * 0.5, z],
          [-14 + shorter * 0.6, z],
          [-15 + shorter * 0.6, z],
        ]
      : [
          [35 - inset, -7 + d * 0.4],
          [34 - inset, -11 + d * 0.5],
          [30 - inset, -20 + d * 0.75],
          [24 - inset, z + 8],
          [16 - inset * 0.5, z + 4],
          [9, z + 2],
          [shorter * 0.15, z - tip * 0.3],
          [-8 + shorter * 0.4, z + 1 - tip * 0.7],
          [-14 + shorter * 0.65, z + 3 - tip],
          [-19 + shorter, z + 5 - tip],
          [-22 + shorter, z + 7 - tip],
          [-23 + shorter, z + 8 - tip],
        ];
    // Keep the panel seams and joint padding at the same stations on both paths.
    const sections = [
      [0, r * 0.94, 11, 0.8],
      [1, r * 0.9, 9.7, 0.45],
      [2, r * 0.93, 10.7, 0.93],
      [3, r, 11.7, 1],
      [3, r * 0.94, 10.1, 0.87],
      [2 + rise * 0.5, r * 0.87, 9.2, 0.46],
      [1 + rise, r * 0.9, 10, 1],
      [rise, r * 0.88, 9.8, 0.9],
      [rise - 1, r * 0.8, 9, 0.76],
      [rise - 2, 7, 7, 0.55],
      [rise - 2, 4, 4, 0.4],
      [rise - 2, 0, 0, 0.3],
    ];
    finger(
      cut,
      base,
      [
        [27 - inset, -12 + k, 22, r * 0.6, 6, 0.55],
        [30 - inset, -8 + k, 13, r * 0.83, 10, 0.85],
        [33 - inset, -5 + k, 6, r, 12, 1],
        [35 - inset, -2 + k, -2 + d * 0.25, r, 12.5, 1],
        ...path.map(([x, depth], i) => {
          const [lift, width, height, shade] = sections[i];
          return [x, lift, depth, width, height, shade];
        }),
      ],
      new V(0, 1, 0),
      (i, j) => {
        if (j === 2 || j === 5 || i === 5 || i === 9) return seam;
        if (j === 3 || j === 4) {
          if (i < 5) return k < 2 ? cloth : hide;
          return i < 9 ? graphite : hide;
        }
        return black;
      },
    );
  }
}

function glove(cut, fit, grip, wrist, lower, cloth) {
  // Back of the hand, from the ribbed cuff to the knuckles. Cut each
  // section across the forearm at the wrist and across the grip at the
  // fingers so the glove rolls smoothly onto the handle.
  const knuckleCenter = grip.clone().add(new V(34, 3, 0));
  const palm = [
    // Depth, inset, half thickness, half span, contact darkening.
    [98, 0, 27, 35, 0.4],
    [94, 0, 30, 37, 0.6],
    [91, 0, 31, 38, 0.97],
    [89, 0, 30, 38, 0.5],
    [87, 0, 31, 38, 0.95],
    [84, 0, 31, 38, 1],
    [80, 0, 30, 37, 0.84],
    [77, 0, 30, 38, 1],
    [73, 1, 31, 39, 1],
    [69, 2, 31.5, 40, 1],
    [66, 3, 32, 41, 0.95],
    [62, 4, 32, 41, 1],
    [58, 5, 32, 42, 1],
    [54, 6, 32, 43, 1],
    [50, 7, 32, 44, 1],
    [45, 7, 31, 44, 1],
    [40, 7, 29, 45, 1],
    [34, 6, 26, 45, 1],
    [28, 5, 23, 45, 0.98],
    [22, 3, 20, 46, 1],
    [16, 1, 17, 46, 1],
    [10, 0, 15, 46, 1],
    [5, 0, 14, 45, 0.92],
    [0, 0, 13, 44, 0.85],
    [-5, 1, 11, 42, 0.65],
    [-11, 3, 7, 39, 0.32],
    [-14, 4, 0, 0, 0.16],
  ].map(([z, inset, rx, ry, shade]) => {
    const center = knuckleCenter.clone().lerp(wrist, z / 91);
    center.x -= inset;
    const normal = new V(0, 0, 1).lerp(lower, smoothstep(z, 0, 85)).normalize();
    const axis = new V(1, 0, 0).projectOnPlane(normal).normalize();
    return { z, center, axis, cross: normal.cross(axis), rx, ry, shade };
  });
  // Back panels follow the knuckles. A tapered ivory inlay lies in
  // the fabric between two cuts, with a rolled seam on either edge.
  cut.grid(palm.length - 1, 48, (i, j) => {
    const { z, center, axis, cross, rx, ry, shade } = palm[i];
    const f = T.MathUtils.smoothstep(z, 32, 94);
    const inner = -1.36 - 1.46 * T.MathUtils.smoothstep(z, 15, 67);
    const mark = -1.63 + 0.82 * f,
      width = 0.04 + 0.33 * f;
    const edge = Math.max(inner + 0.12, mark - width);
    const stripeEnd = Math.max(mark, edge + 0.04);
    const angle = panelAngle(j, inner, edge, stripeEnd);
    const c = cos(angle),
      s = sin(angle);
    const welt = j === 10 || j === 34;
    const stitch = j === 12 || j === 32;
    const fold =
      sin(z * 0.55 + 6 * s + 3 * c) *
        T.MathUtils.smoothstep(z, 48, 79) *
        (0.55 + 0.35 * cos(angle * 3)) +
      0.47 * sin(z * 0.35 + 9 * s + 4 * c);
    const knuckles = smoothstep(35 - z, 5, 29) * cos((ry * s * tau) / 22 + PI);
    const puff =
      1.4 * fold + 2.3 * knuckles + (welt ? -1.25 : stitch ? 0.35 : 0);
    const web = Math.max(0, -c) ** 2 * Math.exp(-(((z - 56) / 19) ** 2));
    const p = center
      .clone()
      .addScaledVector(axis, (rx + puff) * c + 3 * s * (1 - f) - 12 * web)
      .addScaledVector(cross, -(ry + puff) * s);
    p.x -= fit.tilt * (p.y - grip.y) * (1 - f);
    p.z += 1.3 * sin(3 * angle + z * 0.061);
    const panel = j > 10 && j < 34;
    let color = cloth;
    if (i < 2 || z < 6) color = black;
    else if (welt) color = seam;
    else if (!panel) color = hide;
    else if ((j === 20 || j === 21) && z >= 45) color = ivory;
    return [
      p,
      color,
      shade *
        (0.8 + 0.2 * c + 0.225 * fold + 0.11 * knuckles) *
        (stitch ? 1.34 : 1),
      angle * 0.93,
      z / 36,
    ];
  });

  fitFingers(cut, fit, grip, cloth);

  // A shallow arch from the web to each wheel's actual thumb rest.
  // Continue past the contact point to round off the tip.
  const root = new V(17, -28, 58);
  const pad = new V(...fit.thumb).sub(grip);
  const thumb = [
    [0, 18, 13, 0.75],
    [0.14, 22, 16, 0.95],
    [0.28, 24, 17, 0.94],
    [0.4, 23, 17, 1],
    [0.49, 20, 17, 0.86],
    [0.56, 18, 16, 0.75],
    [0.64, 17, 15, 0.97],
    [0.72, 16, 14.8, 0.87],
    [0.78, 15.5, 14, 0.54],
    [0.86, 15.4, 13, 0.92],
    [0.95, 14, 12.8, 1],
    [1.04, 12, 11.3, 0.85],
    [1.12, 9.4, 9, 0.65],
    [1.17, 5, 5, 0.5],
    [1.19, 0, 0, 0.4],
  ].map(([t, r, h, shade]) => {
    const p = root.clone().lerp(pad, t);
    p.y += 8 * t * (1 - t);
    p.z += 32 * t * (1 - t);
    return [p.x, p.y, p.z, r, h, shade];
  });
  finger(cut, grip, thumb, new V(0, 1, 0), (i, j) =>
    i < 7 && j >= 5 ? cloth : i === 7 ? seam : hide,
  );
}

// Jacket sections are cut perpendicular to the limb. Turn the section
// gradually around the elbow, blending skin weights across both joints.
function sleeve(cut, wrist, lower, elbow, shoulder, cloth) {
  const upper = shoulder.clone().sub(elbow).normalize();
  const sections = [];
  function station(p, n, r, h, shade, color, bone, mix, length) {
    const axis = new V(1, 0, 0).projectOnPlane(n).normalize();
    sections.push({
      p,
      axis,
      cross: n.clone().cross(axis),
      r,
      h,
      shade,
      color,
      bone,
      mix,
      length,
    });
  }
  for (const [d, r, h, shade] of [
    [-6, 26, 31, 0.36],
    [-3, 30, 37, 0.42],
    [0, 33, 40, 0.6],
    [2, 34, 41, 1],
    [4, 34, 41, 0.76],
    [6, 33, 40, 0.64],
    [9, 33, 40, 1],
    [16, 33, 40, 1],
    [24, 33, 40, 0.84],
    [26, 32, 39, 0.57],
    [29, 34, 41, 0.68],
    [32, 36, 43, 0.94],
    [35, 37, 43, 0.85],
    [41, 38, 43, 1],
    [43, 38, 43, 1],
    [48, 39, 44, 1],
    [55, 36, 42, 0.76],
    [59, 37, 42, 0.84],
    [67, 39, 44, 1],
    [83, 40, 45, 1],
    [95, 43, 46, 1],
    [106, 44, 47, 0.92],
    [119, 46, 49, 1],
    [132, 49, 50, 1],
    [146, 51, 52, 1],
    [153, 52, 53, 1],
    [156, 51, 53, 0.78],
    [166, 52, 54, 0.95],
    [177, 51, 53, 1],
  ]) {
    station(
      wrist.clone().addScaledVector(lower, d),
      lower,
      r,
      h,
      shade,
      d <= 26 ? black : graphite,
      0,
      T.MathUtils.smoothstep(d, 5, 65),
      d,
    );
  }
  // Follow the actual elbow angle with an arc tangent to both limbs.
  // A constant radius leaves room for a folded gusset on the inside.
  const lowerLength = Math.round(elbow.distanceTo(wrist));
  const reach = 86;
  const angle = lower.angleTo(upper);
  const pivot = lower.clone().cross(upper).normalize();
  const radius = reach / Math.tan(angle / 2);
  const radial = lower.clone().cross(pivot).multiplyScalar(radius);
  const center = elbow.clone().addScaledVector(lower, -reach).sub(radial);
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const joint = sin(PI * t) ** 2;
    station(
      radial
        .clone()
        .applyAxisAngle(pivot, angle * t)
        .add(center),
      lower.clone().applyAxisAngle(pivot, angle * t),
      51 - 3 * joint + 2 * t,
      53 + 5 * joint + 3 * t,
      1,
      graphite,
      1,
      smoothstep(t, 0.05, 0.95),
      lowerLength + reach * (2 * t - 1),
    );
  }
  // Round the biceps into the armpit, then lift the sleeve head
  // outwards over the deltoid, rolling under the jacket epaulette.
  for (const [d, r, h] of [
    [94, 55, 58],
    [101, 56, 59],
    [113, 57, 61],
    [121, 59, 64],
    [130, 60, 66],
    [141, 61, 67],
    [152, 61, 68],
    [163, 61, 67],
    [173, 60, 66],
    [184, 60, 64],
    [195, 61, 63],
    [204, 62, 63],
    [216, 64, 65],
    [226, 66, 67],
    [239, 68, 69],
    [251, 70, 70],
    [264, 71, 71],
    [277, 70, 70],
    [286, 68, 68],
    [296, 62, 61],
    [304, 56, 54],
    [310, 47, 46],
    [315, 39, 37],
    [320, 25, 23],
    [322, 0, 0],
  ]) {
    station(
      elbow.clone().addScaledVector(upper, d),
      upper,
      r,
      h,
      1,
      graphite,
      2,
      0,
      lowerLength + d,
    );
  }
  // Concentrate samples at the bound edges. The insert can then be
  // a few millimetres wide without increasing the cockpit skin budget.
  function panel(j) {
    if (j <= 10) return T.MathUtils.lerp(-PI, -1.05, j / 10);
    if (j <= 16) return [-0.9, -0.84, -0.8, -0.71, -0.67, -0.61][j - 11];
    if (j <= 24) return T.MathUtils.lerp(-0.61, 0.8, (j - 16) / 8);
    if (j <= 30) return [0.94, 0.98, 1.02, 1.1, 1.14, 1.18][j - 25];
    return T.MathUtils.lerp(1.18, PI, (j - 30) / 10);
  }
  // A tension fold gathers cloth on one lip and pinches it into a
  // darker valley. The runs converge at the inside of the elbow.
  function tuck(x) {
    return 0.72 * exp(-((x + 1.35) ** 2)) - exp(-(x ** 2));
  }
  cut.grid(sections.length - 1, 40, (i, j) => {
    const { p, axis, cross, r, h, shade, color, bone, mix, length } =
      sections[i];
    const d = length - lowerLength;
    const armpit = smoothstep(d, 102, 174);
    const bend = exp(-((d / 88) ** 2));
    const t = T.MathUtils.lerp(
      PI * (j / 20 - 1),
      panel(j) + 0.15 * sin(d / 57) + 0.08 * bend,
      smoothstep(length, 26, 66),
    );
    const s = sin(t),
      c = cos(t);
    const rib = length >= 6 && length <= 26 ? (j % 2 ? 1.3 : -0.7) : 0;
    const gusset = smoothstep(d, -118, -96) * (1 - smoothstep(d, 87, 115));
    const inside = Math.max(0, s) * gusset;
    const underarm = Math.max(0, -c) * armpit;
    const tension = smoothstep(length, 38, 66) * (1 - smoothstep(d, 256, 309));
    const fold =
      tension *
      (1.2 * sin(4 * t + length * 0.043) +
        0.8 * sin(7 * t - length * 0.073) +
        4.1 * tuck((length - 96 + 29 * s) / 10) +
        3.5 * tuck((length - 142 - 19 * c) / 9) +
        (0.7 + 0.54 * s) *
          (6 * tuck((d + 60 - 26 * s + 12 * c) / 10) +
            7.5 * tuck((d - 2 + 13 * c) / 9) +
            5 * tuck((d - 48 + 12 * s + 24 * c) / 10) +
            6 * tuck((d - 115 + 36 * c) / 11)) +
        5.1 * tuck((d - 188 - 28 * c - 19 * s) / 10) +
        3.8 * tuck((d - 217 - 29 * s) / 10));
    const stitch = length > 48 && (j === 12 || j === 26);
    const patch = gusset > 0 && j > 1 && j < 12;
    const band =
      (length >= 43 && length <= 48) ||
      (d >= 101 && d <= 277 && (j === 27 || j === 28));
    const piping = length > 48 && d <= 101 && (j === 13 || j === 14);
    let relief = fold + rib;
    if (stitch) relief -= 1.6;
    else if (patch) relief += 2 * gusset;
    else if (piping || band) relief += 1;
    // The extensor ridge rolls over the outside of the forearm.
    // The back of the elbow needs the full pad thickness as the
    // flexor side compresses, especially with the narrow Bastion grip.
    const ridge = exp(-(((length - 156) / 57) ** 2)) * Math.max(0, c);
    const flex = Math.max(0, s) * exp(-(((d - 145) / 58) ** 2));
    const point = p
      .clone()
      .addScaledVector(axis, (r + relief + 4 * ridge - 8 * underarm) * c)
      .addScaledVector(cross, (h + relief + 4 * flex - 20 * inside) * s);
    // Drop the sleeve head away from the collar over the outside of the
    // shoulder. Keep the seam below the sloping epaulette as the arm turns.
    const span = point.x - shoulder.x;
    point.y -=
      smoothstep(point.y - shoulder.y, -61, 44) *
      (17 + 0.304 * span + 0.0028 * span ** 2);
    let fabric = color;
    if (band) fabric = ivory;
    else if (stitch) fabric = seam;
    else if (
      (d >= 275 && j > 1 && j < 12) ||
      piping ||
      (length > 48 && length <= 153 && j > 26 && j < 36)
    )
      fabric = cloth;
    else if (patch || (length > 26 && j > 26 && j < 36)) fabric = black;
    const light =
      (0.9 + fold * 0.055 + rib * 0.31 - inside * 0.26) * (1 - 0.57 * underarm);
    return [
      point,
      fabric,
      shade * light,
      (t * 8) / tau,
      length / 36,
      bone,
      mix,
    ];
  });
}

// Each view uses the same seat, steering pose and six-bone skin. The eye
// pass omits the rigid panels that surround and would obscure its camera.
export function createPilot(
  yoke,
  ship,
  lifetime,
  { firstPerson = false, panorama } = {},
) {
  const group = new T.Group();
  group.name = 'Seated pilot';
  const trim = new T.Color(getShip(ship).liveryAccent);
  const fit = fittings[ship];
  const grip = new V(...fit.center);
  const cloth = new T.Color(fit.cloth).lerp(trim, 0.18);
  const sides = [-1, 1];
  // Center of pressure on the near face of the grip.
  const palm = grip.clone().add(new V(20, -4, 21));
  const palms = sides.map((side) =>
    new V(side * palm.x, palm.y, palm.z).multiplyScalar(0.001),
  );
  const rig = createArmRig(yoke, palms, lifetime);
  const gloves = createSuitDye(cloth);
  const sleeves = createSuitDye(cloth);
  const cut = tailor(gloves, sleeves);
  for (const [i, side] of sides.entries()) {
    cut.arm(i);
    const mm = new V(side * 1000, 1000, 1000);
    const wrist = rig.wrists[i].clone().multiply(mm);
    const elbow = rig.elbows[i].clone().multiply(mm);
    const lower = elbow.clone().sub(wrist).normalize();
    glove(cut, fit, grip, wrist, lower, gloves.color);
    sleeve(
      cut,
      wrist,
      lower,
      elbow,
      rig.shoulders[i].clone().multiply(mm),
      sleeves.color,
    );
  }
  const material = createSuitMaterial(lifetime);
  const pilot = new T.SkinnedMesh(lifetime.own(cut.finish()), material);
  pilot.name = 'Pilot';
  rig.bind(pilot);
  group.add(pilot);

  const setGloves = gloves.bind(pilot.geometry.attributes.color);
  const setSleeves = sleeves.bind(pilot.geometry.attributes.color);
  let body, setFinish, setJacket;
  if (!firstPerson) {
    // The jacket and helmet are tailored in millimetres facing +Z. Match
    // the seam at (±180, 65, −12) to the fixed shoulders in cabin space.
    body = new T.Group();
    body.name = 'Flight jacket';
    body.position.set(0, -0.245, 0.028);
    body.rotation.y = PI;
    body.scale.setScalar(0.001);
    group.add(body);
    setJacket = fitJacket(body, lifetime, material, graphite, cloth, ivory);
    setFinish = fitHelmet(body, lifetime, panorama);
  }
  function setAppearance(appearance) {
    setGloves(appearance?.gloves);
    setSleeves(appearance?.jacket);
    setJacket?.(appearance?.jacket);
  }
  return { group, body, trim, setFinish, setAppearance, update: rig.update };
}

export function fitPilot(yoke, ship, lifetime) {
  const { group, update, setAppearance } = createPilot(yoke, ship, lifetime, {
    firstPerson: true,
  });
  yoke.parent.add(group);
  return { update, setAppearance };
}
