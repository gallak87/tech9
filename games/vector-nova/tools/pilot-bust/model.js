import * as T from 'three';
import { createLifetime } from '../../src/core/lifecycle.js';
import { createSuitMaterial } from '../../src/ships/cockpit/fabric.js';
import { jacketShoulders } from '../../src/ships/cockpit/driver.js';
import { assembly, contour, ring, surface } from './geometry.js';

const { PI, sin, cos, abs, exp, sqrt } = Math;
const sides = [-1, 1];

// Detached study for future pilot work. No menu, save or race state.
export function createPilotBust({
  model = 'aero',
  suit: clothColor = '#252527',
  trim = '#eb262f',
} = {}) {
  const rally = model === 'rally';
  const life = createLifetime();
  const body = new T.Group();
  const material = (color, roughness, metalness) =>
    life.own(
      new T.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        side: T.DoubleSide,
      }),
    );
  const ink = material('#232732', 0.41, 0.33);
  const seal = material('#101116', 0.65, 0.12);
  const steel = material('#8b96a3', 0.3, 0.83);
  const { add, tube, finish } = assembly(body, life);
  const cloth = createSuitMaterial(life);
  const suit = new T.Color(clothColor);
  const webbing = new T.Color('#262830');
  const accent = new T.Color(trim);

  // Cut each piece with the same 36 mm weave as the cockpit sleeves.
  function fabric(cols, rows, point, width, length, tint) {
    const panel = surface(cols, rows, point);
    const { uv } = panel.attributes;
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      const [color, shade] = tint(u, v);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
      uv.setXY(i, (u * width) / 36, (v * length) / 36);
    }
    panel.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    add(panel, cloth);
  }
  function seam(material, path, radius) {
    tube(
      material,
      Array.from({ length: 29 }, (_, i) => path(i / 28)),
      radius,
    );
  }

  // The chest, shoulder caps and yoke share an ellipsoid above the armpits.
  const width = rally ? 228 : 218;
  const depth = rally ? 124 : 119;
  const height = 82;
  const slope = (y) => sqrt(1 - (Math.max(y - 16, 0) / height) ** 2);
  const zipX = (y) => (rally ? 0 : 28 + 32 * Math.tanh((y - 13) / 52));
  function relief(x, y) {
    const folds =
      1.25 * sin(x * 0.063 + y * 0.076) + sin(x * 0.035 - y * 0.151);
    if (!rally) return folds + 2 * sin(x * 0.016 + y * 0.202) * sin(x * 0.01);
    const diamond = sin(((x + y) * PI) / 59) * sin(((x - y) * PI) / 59);
    return 0.65 * folds + 4.5 * sqrt(abs(diamond));
  }
  function front(x, y, lift = 0) {
    return [
      x,
      y,
      depth * sqrt(slope(y) ** 2 - (x / width) ** 2) + relief(x, y) + lift,
    ];
  }
  const torso = (u, v) => {
    const y = v * 235 - 138;
    // Concentrate the samples on the visible quilting.
    const t = 2 * u - 1;
    const a = 2 * t + (PI - 2) * t ** 3;
    const w = width * slope(y),
      d = depth * slope(y);
    return ring([y, w, d + relief(w * sin(a), y), 0], a);
  };
  fabric(rally ? 144 : 88, rally ? 72 : 42, torso, 798, 235, (u, v) => {
    const [x, y] = torso(u, v);
    const collarShadow =
      1 - 0.95 * exp(-((x / 107) ** 2 + ((y - 78) / 57) ** 2));
    const zipShadow = 1 - 0.8 * exp(-(((x - zipX(y)) / 12) ** 2));
    const seamShadow = 1 - 0.8 * exp(-(((abs(x) - 172) / 24) ** 2));
    return [
      suit,
      collarShadow * zipShadow * seamShadow * (0.69 + 0.066 * relief(x, y)),
    ];
  });

  // Use the cockpit's tailored sleeve pattern. Slight compression and folds
  // at the armhole seat the heads of the sleeves beneath the shoulder seam.
  const sleeves = jacketShoulders({ suit: clothColor, trim })
    .scale(980, 910, 1180)
    .translate(0, -12, 2);
  const { position, color } = sleeves.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const crown = T.MathUtils.smoothstep(y, -48, 42);
    const roll = T.MathUtils.smoothstep(abs(x), 146, 186);
    const fold = sin(x * 0.124 + y * 0.19) + 0.72 * cos(x * 0.05 - y * 0.24);
    const shade =
      (0.74 + 0.095 * fold) * (1 - 0.86 * exp(-(((abs(x) - 179) / 21) ** 2)));
    color.setXYZ(
      i,
      color.getX(i) * shade,
      color.getY(i) * shade,
      color.getZ(i) * shade,
    );
    position.setXYZ(
      i,
      x * 0.97,
      y + crown * (13 - 0.5 * Math.max(0, abs(x) - 186)),
      z + roll * (8 + 15 * crown) + 2.9 * fold,
    );
  }
  sleeves.computeVertexNormals();
  add(sleeves, cloth);

  // A gathered fireproof underlayer sits inside a separate
  // folded collar. The front closure meets the corresponding zipper.
  function neck(u, v) {
    const a = (u - 0.5) * 2 * PI;
    const r = 81 + 4 * cos(v * 11 + a * 3) + 1.6 * sin(a * 22 - v * 6);
    return ring([75 + v * 98, r, r + 6, -3], a);
  }
  fabric(88, 28, neck, 520, 98, (_, v) => [webbing, 0.09 + 0.26 * sin(v * PI)]);
  const collar = [
    [61, 95, 94],
    [70, 99, 104],
    [79, 98, 100],
    [93, 93, 95],
    [108, 91, 92],
    [112, 88, 91],
    [110, 81, 84],
  ];
  function cuff(u, v) {
    const a = (u - 0.5) * 2 * PI;
    const [y, w, d] = contour(collar, v * 6);
    const fold = 1.45 * sin(10 * a + v * 14) + 0.72 * sin(21 * a + v * 7);
    return ring([y - 5 * cos(a) + 1.6 * sin(5 * a), w + fold, d + fold, 0], a);
  }
  fabric(112, 28, cuff, 603, 55, (u, v) => [
    suit,
    (0.65 - 0.5 * v ** 2) * (0.82 + 0.15 * sin(u * PI * 20 + 14 * v)),
  ]);
  for (const edge of [0.22, 0.79]) seam(seal, (t) => cuff(t, edge), 1.5);
  seam(seal, (t) => cuff(rally ? 0.5 : 0.604, 0.17 + t * 0.64), 1.25);

  // Sample the armhole and epaulettes along arcs perpendicular to the chest.
  function shoulder(x, a, lift = 0) {
    const r = sqrt(1 - (x / width) ** 2);
    return [x, 16 + (r * height + lift) * sin(a), (r * depth + lift) * cos(a)];
  }
  for (const side of sides) {
    seam(
      seal,
      (t) => {
        const a = t * 3.95 - 1.05;
        if (a >= 0) return shoulder(side * 174, a, 3);
        return front(side * 174, 16 + 100 * a, 3);
      },
      2.1,
    );
    if (!rally) {
      const pad = (u, v) => {
        const t = side > 0 ? u : 1 - u;
        return shoulder(
          side * (78 + t * 96),
          0.6 - 0.34 * t + v * 1.97,
          4 + 1.3 * sin(t * 9 + v * 7),
        );
      };
      fabric(22, 42, pad, 96, 166, (_, v) => [
        v > 0.095 && v < 0.135 ? accent : webbing,
        0.8,
      ]);
      seam(seal, (t) => pad(t, 0), 1.7);
      seam(seal, (t) => pad(side > 0 ? 0 : 1, t), 1.7);
    }
  }

  const top = rally ? 67 : 72;
  const zip = (u, v, lift = 0) => {
    const y = -132 + (top + 132) * v;
    return front(zipX(y) + (u - 0.5) * 14, y, 3 + lift);
  };
  add(surface(4, 54, zip), seal);
  for (const edge of [0, 1]) seam(ink, (t) => zip(edge, t), 1.8);
  for (let y = -90; y < top; y += 2.4) {
    const tooth = new T.BoxGeometry(5, 1.4, 1.5);
    add(
      tooth.rotateZ(rally ? 0 : -0.33).translate(...front(zipX(y), y, 4)),
      steel,
    );
  }
  if (!rally) {
    seam(seal, (t) => front(-169 + 207 * t, -113 + 144 * t ** 0.6, 1.2), 1.3);
    seam(seal, (t) => front(55 + 120 * t, -83 + 81 * t, 1.2), 1.3);
  }
  seam(steel, (t) => zip(0.5, 0.98 - t * 0.093, 6), 4.5);
  seam(seal, (t) => zip(0.5, 0.953 - t * 0.056, 10), 2.6);
  finish();
  return { group: body, dispose: () => life.dispose() };
}
