import * as T from 'three';
import { createArmRig } from './arm-rig.js';
import { createSuitMaterial } from './fabric.js';

// Millimetres from the Yoke spindle, +Z toward the pilot. The thumb
// rests on the inner lip or encoder below the main button.
const fittings = {
  kestrel: { center: [181, 54, 5], thumb: [130, 55, 44], cloth: 0x961521 },
  shrike: { center: [182, 29, -3], thumb: [136, 41, 69], cloth: 0x00777a },
  bastion: { center: [142, 12, 0], thumb: [97, 4, 71], cloth: 0xc6500e },
  needle: { center: [191, 23, 1], thumb: [143, 24, 69], cloth: 0x7539ab },
};

const wristFlare = 15;
const { sin, cos, PI } = Math;
const tau = PI * 2;
const V = T.Vector3;
const black = new T.Color(0x39363b);
const hide = new T.Color(0x484045);
const seam = new T.Color(0x100e14);
const ivory = new T.Color(0xf5eee1);
const originalJacket = new T.Color(0x464750);

function tailor() {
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
      shade * (0.85 + 0.15 * sin(t) ** 2),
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

function glove(cut, fit, grip, cloth) {
  // Palm from wrist to metacarpals: depth, offset, rise, half thickness,
  // half span, contact darkening. Vary the compression around the cuff.
  const palm = [
    [98, 0, -32, 27, 35, 0.4],
    [94, 0, -30, 30, 37, 0.6],
    [91, 0, -28, 31, 38, 0.97],
    [89, 0, -27, 30, 38, 0.5],
    [87, 0, -26, 31, 38, 0.95],
    [84, 0, -25, 31, 38, 1],
    [80, 0, -23, 30, 37, 0.84],
    [77, 0, -21, 30, 38, 1],
    [73, 1, -19, 31, 39, 1],
    [69, 2, -17, 31.5, 40, 1],
    [66, 3, -16, 32, 41, 0.95],
    [62, 4, -14, 32, 41, 1],
    [58, 5, -12, 32, 42, 1],
    [54, 6, -10, 33, 43, 1],
    [50, 8, -8, 33, 44, 1],
    [45, 11, -6, 32, 44, 1],
    [40, 15, -4, 30, 45, 1],
    [34, 21, 0, 26, 45, 1],
    [28, 25, 2, 23, 45, 0.98],
    [22, 29, 3, 20, 46, 1],
    [16, 32, 3, 17, 46, 1],
    [10, 34, 3, 15, 47, 1],
    [5, 34, 3, 14, 47, 0.92],
    [0, 34, 3, 13, 46, 0.85],
    [-5, 33, 3, 12, 45, 0.65],
    [-11, 31, 3, 8, 41, 0.32],
    [-14, 30, 3, 0, 0, 0.16],
  ];
  // Back panels follow the knuckles. A tapered ivory inlay lies in
  // the fabric between two cuts, with a rolled seam on either edge.
  cut.grid(palm.length - 1, 48, (i, j) => {
    const [z, x, y, rx, ry, shade] = palm[i];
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
    const knuckles =
      T.MathUtils.smoothstep(35 - z, 5, 29) * cos((ry * s * tau) / 22 + PI);
    const puff =
      1.4 * fold + 1.4 * knuckles + (welt ? -1.25 : stitch ? 0.35 : 0);
    // Roll over the thumb web, then flare toward the outside of the wrist.
    const web = Math.max(0, -c) ** 2 * Math.exp(-(((z - 56) / 19) ** 2));
    const p = grip
      .clone()
      .add(
        new V(
          x + wristFlare * f * f + (rx + puff) * c + 3 * s - 12 * web,
          y - (ry + puff) * s,
          z + 1.3 * sin(3 * angle + z * 0.061),
        ),
      );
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

  // Index through little finger, closing over the far side of the grip.
  for (let k = 0; k < 4; k++) {
    const y = 36 - k * 22;
    const shorter = [2, 0, 2, 7][k];
    const r = [11.4, 11.8, 11.4, 10.6][k];
    const base = grip.clone().add(new V(-shorter * 0.7, y, 2));
    finger(
      cut,
      base,
      [
        [32, 0, 16, r * 0.73, 8, 0.55],
        [35, 0, 7, r, 12.2, 0.95],
        [35, 0, 0, r, 13, 1],
        [33, 0, -8, r, 12, 0.96],
        [30, 0, -14, r * 0.95, 11, 0.8],
        [25, 0, -22, r * 0.97, 11, 1],
        [18, 0, -29, r, 11, 1],
        [12, 0, -32, r, 10.6, 0.8],
        [6, 0, -34, r * 0.92, 9.8, 0.8],
        [-5 + shorter, 0, -34, r * 0.89, 10, 0.7],
        [-13 + shorter, -1, -31, r * 0.94, 10.1, 0.62],
        [-20 + shorter, -2, -25, r * 0.8, 9, 0.46],
        [-24 + shorter, -2, -19, 7, 8, 0.35],
        [-26 + shorter, -3, -15, 4, 5, 0.3],
        [-27 + shorter, -3, -14, 0, 0, 0.2],
      ],
      new V(0, 1, 0),
      () => black,
    );
  }

  // Transfer the thumb pad from the reference grip to its control,
  // leaving the root seated in the palm.
  const reach = new V(...fit.thumb).sub(grip).sub(new V(-46, 1, 35));
  const thumb = [
    [0, -18, 65, 19, 14, 0.75],
    [-10, -14, 64, 25, 17, 0.95],
    [-18, -11, 61, 25, 17, 0.94],
    [-23, -8, 59, 23, 17, 1],
    [-27, -6, 56, 20, 17, 0.86],
    [-29, -5, 54, 18, 16, 0.75],
    [-31, -4, 51, 17, 15, 0.97],
    [-34, -3, 46, 16, 14.8, 0.87],
    [-36, -3, 44, 15.5, 14, 0.54],
    [-39, -1, 41, 15.4, 13, 0.92],
    [-44, 1, 37, 14, 12.8, 1],
    [-49, 1, 34, 12, 11.3, 0.85],
    [-54, 1, 33, 9.4, 9, 0.65],
    [-57, 1, 32, 5, 5, 0.5],
    [-58, 1, 32, 0, 0, 0.4],
  ];
  for (const [i, section] of thumb.entries()) {
    const t = T.MathUtils.smoothstep(i, 0, 10);
    section[0] += reach.x * t;
    section[1] += reach.y * t;
    section[2] += reach.z * t;
  }
  finger(cut, grip, thumb, new V(0, 1, 0), (i, j) =>
    i < 7 && j >= 5 ? cloth : i === 7 ? seam : hide,
  );
}

// Jacket sections are cut perpendicular to the limb. Turn the section
// gradually around the elbow, blending skin weights across both joints.
function sleeve(
  cut,
  wrist,
  elbow,
  shoulder,
  cloth,
  jacket = originalJacket,
  upperOnly = false,
) {
  const lower = elbow.clone().sub(wrist).normalize();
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
    [48, 39, 44, 1],
    [55, 36, 42, 0.76],
    [59, 37, 42, 0.84],
    [67, 39, 44, 1],
    [83, 40, 45, 1],
    [102, 43, 47, 0.86],
    [109, 41, 46, 0.7],
    [122, 45, 48, 1],
    [128, 45, 48, 1],
    [146, 47, 50, 1],
    [154, 47, 51, 0.97],
    [167, 49, 52, 1],
  ]) {
    // The lip of the ribbed cuff stays square to the glove. Roll into
    // the sleeve over the next 55 mm so the inside edge stays closed.
    const normal = new V(0, 0, 1)
      .lerp(lower, T.MathUtils.clamp((d - 2) / 55, 0, 1))
      .normalize();
    station(
      wrist.clone().addScaledVector(lower, d),
      normal,
      r,
      h,
      shade,
      d <= 26 ? black : jacket,
      0,
      T.MathUtils.smoothstep(d, 5, 65),
      d,
    );
  }
  // Leave room on the inside of the elbow for the fabric to compress.
  const lowerLength = Math.round(elbow.distanceTo(wrist));
  const bendRadius = 98;
  const a = elbow.clone().addScaledVector(lower, -bendRadius);
  const b = elbow.clone().addScaledVector(upper, bendRadius);
  const bend = new T.QuadraticBezierCurve3(a, elbow, b);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    station(
      bend.getPoint(t),
      bend.getTangent(t),
      49,
      52,
      1,
      jacket,
      1,
      T.MathUtils.smoothstep(t, 0.05, 0.95),
      lowerLength + bendRadius * (2 * t - 1),
    );
  }
  for (const [d, r] of [
    [106, 52],
    [119, 54],
    [123, 54],
    [134, 55],
    [142, 55],
    [159, 56],
    [188, 59],
    [194, 58],
    [199, 60],
    [218, 61],
    [254, 64],
    [280, 58],
    [297, 41],
    [302, 0],
  ]) {
    station(
      elbow.clone().addScaledVector(upper, d),
      upper,
      r,
      r,
      1,
      jacket,
      2,
      0,
      lowerLength + d,
    );
  }
  if (upperOnly)
    sections.splice(
      0,
      sections.findIndex((s) => s.bone === 2),
    );
  cut.grid(sections.length - 1, 48, (i, j) => {
    const { p, axis, cross, r, h, shade, color, bone, mix, length } =
      sections[i];
    const t = (tau * j) / 48;
    const rib = length >= 6 && length <= 26 ? (j % 2 ? 1.3 : -0.7) : 0;
    const elbowPanel =
      T.MathUtils.smoothstep(length, 160, 190) *
      (1 - T.MathUtils.smoothstep(length, 360, 383));
    const inside = Math.max(0, sin(t)) * elbowPanel;
    const crease = sin(length * 0.24 + 4 * cos(t)) * inside;
    const fold =
      length > 29
        ? sin(t * 3 + length * 0.14) +
          0.8 * sin(t * 7 + length * 0.08) +
          2.4 * crease
        : 0;
    // Double topstitch on the outer arm and a reinforced elbow patch.
    const stitch = length > 26 && (j === 6 || j === 42);
    const patch = elbowPanel > 0 && j > 24 && j < 43;
    const piping = length >= 48 && length <= 458 && (j === 43 || j === 44);
    let relief = fold + rib;
    if (stitch) relief -= 1.2;
    else if (patch) relief += 1.7 * elbowPanel;
    else if (piping) relief += 0.6;
    const point = p
      .clone()
      .addScaledVector(axis, (r + relief) * cos(t))
      .addScaledVector(cross, (h + relief - 11 * inside) * sin(t));
    let fabric = color;
    if (stitch) fabric = seam;
    else if (piping) fabric = cloth;
    else if (patch || (length > 26 && j > 6 && j < 19)) fabric = black;
    const light = 0.92 + fold * 0.055 + rib * 0.36 - inside * 0.29;
    return [point, fabric, shade * light, j / 6, length / 36, bone, mix];
  });
}

// Reuse the cockpit's upper-arm pattern, folds and seam stitching on a
// stationary shoulder. The preview has no hands, elbow rig or skeleton.
export function jacketShoulders(palette) {
  const cut = tailor();
  const jacket = new T.Color(palette.suit);
  const trim = new T.Color(palette.trim);
  for (let side = 0; side < 2; side++) {
    cut.arm(side);
    sleeve(
      cut,
      new V(226, -315, 280),
      new V(228, -228, 12),
      new V(188, 65, -12),
      trim,
      jacket,
      true,
    );
  }
  const geometry = cut.finish();
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  return geometry;
}

export function fitPilot(yoke, ship, lifetime) {
  const fit = fittings[ship];
  const grip = new V(...fit.center);
  const cloth = new T.Color(fit.cloth);
  const sides = [-1, 1];
  const wrists = sides.map((side) =>
    new V(
      side * (grip.x + wristFlare),
      grip.y - 28,
      grip.z + 91,
    ).multiplyScalar(0.001),
  );
  const rig = createArmRig(yoke, wrists, lifetime);
  const cut = tailor();
  for (const [i, side] of sides.entries()) {
    cut.arm(i);
    glove(cut, fit, grip, cloth);
    const mm = new V(side * 1000, 1000, 1000);
    sleeve(
      cut,
      wrists[i].clone().multiply(mm),
      rig.elbows[i].clone().multiply(mm),
      rig.shoulders[i].clone().multiply(mm),
      cloth,
    );
  }
  const pilot = new T.SkinnedMesh(
    lifetime.own(cut.finish()),
    createSuitMaterial(lifetime),
  );
  pilot.name = 'Pilot';
  rig.bind(pilot);
  yoke.parent.add(pilot);
  return rig.update;
}
