import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { assembly, contour, ring, surface } from './pilot-geometry.js';
import { createSuitDye } from './fabric.js';
import { createWebbing } from './webbing.js';

const { PI, sin, cos, abs, exp, sqrt } = Math;
const { lerp, smoothstep } = T.MathUtils;

// Form the side cheeks and roller of a load-bearing slotted adjuster.
// The rolled lip is cut with the same radius on the inside of each slot.
function hardware(width, height, radius, depth, bevel, slots = []) {
  function rounded(path, w, h, r, y) {
    const x = w / 2 - r;
    const top = y + h / 2 - r;
    const bottom = y - h / 2 + r;
    path.absarc(x, top, r, 0, PI / 2);
    path.absarc(-x, top, r, PI / 2, PI);
    path.absarc(-x, bottom, r, PI, PI * 1.5);
    path.absarc(x, bottom, r, PI * 1.5, PI * 2);
    path.closePath();
    return path;
  }
  const outline = rounded(new T.Shape(), width, height, radius, 0);
  for (const [y, w, h] of slots)
    outline.holes.push(rounded(new T.Path(), w, h, 2, y));
  const blank = new T.ExtrudeGeometry(outline, {
    curveSegments: 2,
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  });
  const frame = mergeVertices(blank);
  blank.dispose();
  return frame;
}

export function fitJacket(body, life, cloth, graphite, factory, ivory) {
  const trim = createSuitDye(factory);
  const dye = trim.color;
  let clothVertices = 0;
  const material = (color, roughness, metalness) =>
    life.own(new T.MeshStandardMaterial({ color, roughness, metalness }));
  const suit = graphite.clone().multiply(new T.Color(0xcac1b3));
  const seal = material('#23262b', 0.68, 0.04);
  const steel = material('#727784', 0.31, 0.87);
  const gunmetal = material('#34363d', 0.33, 0.81);
  const thread = material('#717174', 0.84, 0);
  thread.side = T.DoubleSide;
  const twill = createWebbing(life);
  const webbing = new T.Color('#47484d');
  const binding = new T.Color('#202126');
  const { add, tube, finish } = assembly(body, life);

  // Cut each piece with the same 36 mm weave as the cockpit sleeves.
  function fabric(cols, rows, point, width, length, tint, textile = cloth) {
    const panel = surface(cols, rows, point);
    const { uv } = panel.attributes;
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      const [color, shade] = tint(u, v);
      // Assembly concatenates each material's panels in cutting order.
      if (color === dye) trim.mark(clothVertices + i, shade);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
      const repeat = textile === twill ? 50 : 36;
      uv.setXY(i, (u * width) / repeat, (v * length) / repeat);
    }
    panel.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    if (textile === cloth) clothVertices += uv.count;
    add(panel, textile);
  }
  function seam(material, path, radius) {
    tube(
      material,
      Array.from({ length: 18 }, (_, i) => path(i / 17)),
      radius,
    );
  }
  // Short runs of contrasting thread. Each stitch follows its panel in 3D,
  // even where the cloth puckers beside a seam or turns over a rolled edge.
  function stitch(count, path) {
    const points = [];
    const indices = [];
    for (let i = 0; i < count; i++) {
      for (const end of [0, 0.66])
        for (const offset of [-0.42, 0.42])
          points.push(...path((i + end) / count, offset));
      const a = i * 4;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const run = new T.BufferGeometry();
    run.setIndex(indices);
    run.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    run.setAttribute(
      'uv',
      new T.Float32BufferAttribute(new Float32Array(count * 8), 2),
    );
    run.computeVertexNormals();
    add(run, thread);
  }

  const depth = 119;
  const height = 108;
  const waist = -334;
  // Seated ribcage, tucked waist and the flare of the suit over the hips.
  // The arm heads occupy the space below the widest part of the shoulders.
  const width = (y) =>
    152 +
    21 * (1 - smoothstep(y, waist, -218)) +
    33 * smoothstep(y, -218, -50) +
    33 * smoothstep(y, -64, 16);
  const slope = (y) => sqrt(1 - (Math.max(y - 16, 0) / height) ** 2);
  const zipX = (y) => 15 + 22 * Math.tanh((y - 13) / 62);
  const lean = (y) => 0.16 * Math.max(0, 16 - y);
  const beltX = (y) => 125 + 0.24 * Math.max(-288, Math.min(0, y - 16));
  const chevron = (x) => 0.24 * (sqrt(x * x + 256) - 16);
  const bell = (x) => exp(-(x * x));
  // The straps ride on the padded chest. Use the same form for the
  // garment, fly, embroidery and harness, then compress the cloth locally.
  function chest(x, y) {
    const d = abs(x);
    const breast = bell((d - 85) / 78) * bell((y + 8 - 0.12 * d) / 65);
    const sternum = bell(x / 31) * bell((y - 12) / 75);
    const clavicle = bell((y - 43 - 0.16 * d) / 15) * bell((d - 62) / 56);
    const rib = bell((y + 74 + d * 0.29) / 52);
    return (
      22 * breast -
      5 * sternum +
      5 * clavicle +
      6 * rib -
      8 * bell((y + 181) / 73) +
      11 * bell((y + 305) / 92)
    );
  }
  function relief(x, y) {
    const underBelt = exp(-(((abs(x) - beltX(y)) / 37) ** 4));
    const compression = 1 - 0.85 * underBelt;
    // Folds radiate from the armhole, pull towards the harness and gather
    // across the abdomen as the pilot leans into the wheel.
    const d = abs(x);
    const tuck = y + 47 - 0.54 * (d - 110) + 0.05 * x;
    const side = bell((d - 149) / 56);
    const bunch = y + 172 + 17 * sin(x * 0.023) + 0.08 * x;
    const fold =
      side *
        (7 * bell(tuck / 14) -
          6 * bell((tuck + 14) / 8) +
          5 * bell((tuck + 40) / 17) -
          4 * bell((tuck + 60) / 10)) +
      5 * bell(bunch / 52) * sin(bunch * 0.137) +
      3.2 * sin(d * 0.17 - y * 0.038) * bell((d - beltX(y) + 38) / 24) +
      2.4 * cos(y * 0.23 - d * 0.13) * bell((y - 48) / 27) +
      1.1 * sin(x * 0.057 + y * 0.083) +
      0.8 * sin(x * 0.035 - y * 0.151);
    const quilt = (y - chevron(x) + 48) / 62;
    const seam = exp(-(((quilt - Math.round(quilt)) * 15) ** 2));
    const padding = (2.2 - 5 * seam) * (1 - smoothstep(quilt, 0.1, 0.9));
    return (fold + padding) * compression - 3.6 * underBelt;
  }
  function front(x, y, lift = 0, clothRelief = true) {
    const r = sqrt(slope(y) ** 2 - (x / width(y)) ** 2);
    const d = depth + chest(x, y) + (clothRelief ? relief(x, y) : 0);
    return [x, y, d * r + lean(y) + lift];
  }
  function shoulder(x, angle, lift = 0) {
    const r = sqrt(1 - (x / width(16)) ** 2);
    const y = 16 + r * height * sin(angle);
    return [
      x,
      y + lift * sin(angle),
      (r * (depth + chest(x, y)) + lift) * cos(angle),
    ];
  }

  // Insert extra stations in the compressed seams instead of tessellating
  // the whole of the back at embroidery resolution.
  const rows = [waist, -306, -288, -266];
  for (const y of [-234, -172, -110, -48])
    for (const offset of [-14, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40])
      rows.push(y + offset);
  for (let y = -4; y < 16 + height; y += 4) rows.push(y);
  rows.push(15 + height, 16 + height);
  const torso = (u, v) => {
    const row = rows[Math.round(v * (rows.length - 1))];
    const t = 2 * u - 1;
    const a = 1.9 * t + (PI - 1.9) * t ** 3;
    const x = width(row) * sin(a);
    const y = row + chevron(x) * (1 - smoothstep(row, -51, 16));
    const r = slope(y);
    const w = width(y) * r;
    const px = w * sin(a);
    const d = depth + relief(px, y) + (cos(a) > 0 ? chest(px, y) : 0);
    return ring([y, w, d * r, lean(y)], a);
  };
  fabric(128, rows.length - 1, torso, 840, 442, (u, v) => {
    const [x, y] = torso(u, v);
    const collarShadow =
      1 - 0.85 * exp(-((x / 108) ** 2 + ((y - 74) / 45) ** 2));
    const zipShadow = 1 - 0.8 * exp(-(((x - zipX(y)) / 13) ** 2));
    const beltShadow = 1 - 0.91 * exp(-(((abs(x) - beltX(y)) / 43) ** 4));
    const seam = y - chevron(x) + 48;
    const piping = 1 - 0.55 * exp(-((seam / 3) ** 2));
    return [
      suit,
      collarShadow *
        zipShadow *
        beltShadow *
        piping *
        Math.max(0.2, 0.95 + 0.052 * relief(x, y)),
    ];
  });
  for (const y of [-172, -110, -48]) {
    stitch(53, (t, offset) => {
      const x = 224 * t - 112;
      return front(x, y + chevron(x) + 5 + offset, 0.75);
    });
  }

  // The fireproof hood sits behind a gathered, folded stand collar.
  function neck(u, v) {
    const a = (u - 0.5) * 2 * PI;
    const gather = v * 24 + 2.7 * sin(2 * a + 0.8) + 1.25 * sin(5 * a);
    const r =
      67 + 11 * (2 * v - 1) ** 2 + 4 * cos(gather) + 1.75 * sin(12 * a - v * 8);
    return ring([83 + v * 108, r, r + 6, 9 + 5 * v], a);
  }
  fabric(72, 28, neck, 450, 108, (_, v) => [
    binding,
    0.34 + 0.48 * sin(v * PI),
  ]);
  const collar = [
    [57, 99, 99],
    [64, 106, 109],
    [73, 107, 112],
    [81, 103, 108],
    [90, 99, 103],
    [102, 94, 98],
    [117, 88, 92],
    [131, 86, 90],
    [135, 83, 87],
    [136, 79, 83],
    [132, 72, 75],
    [122, 70, 73],
  ];
  function cuff(u, v, rise = 0) {
    const a = (u - 0.5) * 2 * PI;
    const [y, w, d] = contour(collar, v * (collar.length - 1));
    const fold = 1.75 * sin(9 * a + v * 11) + 0.75 * sin(19 * a + v * 9) + rise;
    const dip = -15 * cos(a) + 2.8 * sin(4 * a + 1);
    return ring([y + dip, w + fold, d + fold, 7 + 3 * v], a);
  }
  fabric(96, 33, cuff, 588, 89, (u, v) => [
    v < 0.13 || v > 0.7 ? binding : suit,
    (1 - 0.78 * v ** 2) * (0.86 + 0.14 * sin(u * PI * 18 + 11 * v)),
  ]);
  // Rolled binding and twin seams above the stand. Cut the band as one
  // continuous strip so both edges lie against the gathered collar.
  fabric(
    96,
    6,
    (u, v) => cuff(u, 0.58 + v * 0.062, 1 + sin(v * PI)),
    552,
    10,
    (_, v) => [dye, 0.4 + 0.43 * sin(v * PI)],
  );
  for (const v of [0.26, 0.54])
    stitch(98, (t, offset) => cuff(0.19 + 0.62 * t, v + offset / 115, 1.15));
  seam(seal, (t) => cuff(0.598, 0.21 + t * 0.43, 1), 1.25);

  for (const side of [-1, 1]) {
    // The epaulette rolls over the sleeve head. Blend the chest arc into
    // the raised deltoid and turn both hems back into the suit.
    const pad = (u, v, lift = 0) => {
      const t = side > 0 ? u : 1 - u;
      // A crescent cut follows the moving sleeve head. Turn the outer
      // piping up from the chest and round the corner into the arm seam.
      const edge = 0.12 + 0.29 * (1 - t) ** 2 + 0.23 * t ** 2;
      const angle = lerp(edge, 2.61 - 0.24 * t, v);
      const span = 99 + 19 * sin(angle) ** 2;
      const x = 116 + t * span;
      const hem = Math.max((1 - v) ** 64, v ** 40, t ** 43);
      const force = smoothstep(x, 128, 164);
      const folds =
        1.8 * sin(15 * t + 2 * v) * sin(4 * v) +
        1.05 * cos(24 * v + 5 * t) -
        2.8 * bell((v - 0.11 - 0.23 * t) / 0.055);
      const roll = folds + lift - hem * 17;
      const [, y, z] = shoulder(Math.min(x, 164), angle, 9 + roll);
      // The high point descends away from the neck and rolls onto the
      // outside of the arm. The fuller deltoid faces the steering grips.
      const top = 94 - 0.13 * (x - 150) - 0.0047 * (x - 150) ** 2;
      const front = 94 - 0.0082 * (x - 179) ** 2;
      const back = 79 - 0.0055 * (x - 174) ** 2;
      const crown = lerp(front, top, smoothstep(angle, 0.58, 1.59));
      const cap = lerp(crown, back, smoothstep(angle, 1.6, 2.48)) + roll;
      return [
        side * x,
        lerp(y, 16 + sin(angle) * cap, force),
        lerp(z, -8 + cos(angle) * cap, force),
      ];
    };
    fabric(38, 42, pad, 101, 184, (u, v) => [
      dye,
      (0.65 + 0.17 * sin(u * 19 + v * 9)) * (0.9 + 0.1 * cos(v * 12)),
    ]);
    // One continuous welt turns the corner. Offset the stitches along
    // the same curve to maintain their spacing through the bend.
    function welt(t, offset, lift) {
      const angle = (PI / 2) * T.MathUtils.clamp((t - 0.26) / 0.19, 0, 1);
      const u =
        Math.min(t / 0.26, 1) * 0.59 + sin(angle) * (0.33 - offset / 109);
      const v =
        0.246 -
        cos(angle) * (0.19 - offset / 191) +
        0.7 * Math.max(0, (t - 0.45) / 0.55);
      return pad(side > 0 ? u : 1 - u, v, lift);
    }
    fabric(
      64,
      4,
      (u, v) => welt(side > 0 ? u : 1 - u, v * 5 - 2.5, 1.2 + sin(PI * v)),
      257,
      5,
      () => [ivory, 0.83],
    );
    stitch(57, (t, d) => welt(t, 5.7 + d, 0.9));

    // Run the 50 mm harness over a compressible shoulder pad. The back
    // turns into the seat slot instead of ending above the shoulder.
    const buckleY = -3;
    function belt(x, along, lift) {
      const y = along - side * 0.22 * x;
      const px = side * beltX(y) + x;
      if (y <= 16) return front(px, y, lift, false);
      const arc = Math.min((y - 16) / 88, PI / 2);
      const [bx, by, bz] = shoulder(px, arc, lift);
      const back = Math.max(0, y - 16 - (88 * PI) / 2);
      return [bx, by - back * 0.12, bz - back];
    }
    function cushion(u, v) {
      const along = -62 + 306 * v;
      const edge = abs(2 * u - 1);
      const thickness = smoothstep(v, 0, 0.08) * (1 - smoothstep(v, 0.87, 1));
      return belt(31 * (2 * u - 1), along, 12.3 * thickness - 17 * edge ** 10);
    }
    fabric(18, 44, cushion, 62, 306, (u) => [
      binding,
      0.94 - 0.65 * abs(2 * u - 1) ** 8,
    ]);
    const strap = (u, v, lift = 0) => {
      const along = waist + v * (336 - waist);
      const edge = abs(2 * u - 1);
      const padding = 8.5 * smoothstep(along, -69, -31);
      const roll = exp(-(((along - buckleY) / 32) ** 2));
      return belt(
        25 * (2 * u - 1),
        along,
        6 + padding - 4.5 * edge ** 14 - 3 * roll + lift,
      );
    };
    fabric(
      20,
      76,
      strap,
      50,
      336 - waist,
      (u, v) => {
        const along = waist + v * (336 - waist);
        const falloff = exp(-(((along - buckleY) / 19) ** 4));
        return [
          webbing,
          (1 - falloff * 0.86) * (1 - 0.49 * abs(2 * u - 1) ** 12),
        ];
      },
      twill,
    );

    // Form the slotted adjuster in the belt's local tangent plane. The
    // upper webbing doubles around the cam above the lower retaining bar.
    const point = (x, y) => new T.Vector3(...belt(x, y, 12.2));
    const center = point(0, buckleY);
    const up = point(0, buckleY + 1)
      .sub(center)
      .normalize();
    const right = point(1, buckleY).sub(center).projectOnPlane(up).normalize();
    const normal = right.clone().cross(up);
    const frame = new T.Matrix4()
      .makeBasis(right, up, normal)
      .setPosition(center);
    const mount = (geometry, material) =>
      add(geometry.applyMatrix4(frame), material);
    mount(
      hardware(56, 32, 3.5, 3, 1, [
        [-7.9, 52, 10],
        [7.9, 52, 10],
      ]),
      gunmetal,
    );
    mount(
      hardware(49, 5, 1.9, 6, 0.95).rotateX(-0.15).translate(0, -14, 4),
      gunmetal,
    );
    mount(hardware(46, 1.3, 0.6, 1, 0.35).translate(0, -15.4, 10.2), steel);
    for (const edge of [-1, 1]) {
      // Turn the cheeks on edge and set a recessed pivot in each one.
      mount(
        hardware(13, 35, 4, 2.7, 0.9)
          .rotateY((edge * PI) / 2)
          .translate(25.9 * edge, 0, 4),
        gunmetal,
      );
      mount(
        new T.CylinderGeometry(5.5, 5.5, 2.4, 12)
          .rotateZ(PI / 2)
          .translate(30 * edge, 2, 4),
        gunmetal,
      );
      mount(
        new T.CylinderGeometry(3, 3, 2.3, 6)
          .rotateZ(PI / 2)
          .translate(31 * edge, 2, 4),
        steel,
      );
    }
    const loop = [
      [-9, 0],
      [-11, 5],
      [-10.5, 8],
      [-9, 10],
      [-6, 10.5],
      [0, 10.8],
      [6, 10.5],
      [12, 9.6],
      [16, 9.2],
      [19, 7],
      [23, 3],
      [28, 0],
    ];
    function fold(u, v, lift = 0) {
      const [y, z] = contour(loop, v * (loop.length - 1));
      const x = 2 * u - 1;
      return new T.Vector3(x * 25, y, z + lift - 2 * x ** 8)
        .applyMatrix4(frame)
        .toArray();
    }
    fabric(
      16,
      loop.length - 1,
      fold,
      50,
      47,
      (_, v) => [webbing, v < 0.18 ? 0.3 : 1.1],
      twill,
    );
    // Box-X tacking spreads the load at the folded end of each strap.
    for (const edge of [-1, 1]) {
      stitch(13, (t, d) =>
        fold(0.08 + t * 0.84, 0.52 + edge * 0.19 + d / 61, 0.62),
      );
      stitch(7, (t, d) =>
        fold(0.5 + edge * 0.42 + d / 50, 0.33 + t * 0.38, 0.62),
      );
      stitch(15, (t, d) =>
        fold(0.08 + t * 0.84, 0.52 + edge * 0.38 * (t - 0.5) + d / 61, 0.62),
      );
    }

    // A folded keeper retains the loose end. The dyed bar tacks stay
    // square to the webbing where it rolls over the shoulder.
    function keeper(u, v, lift = 0) {
      const edge = abs(u * 2 - 1);
      const roll = 2.3 + 1.4 * sin(PI * v) - 6 * edge ** 14;
      return strap(
        1.13 * u - 0.065,
        (46 + 19 * v - waist) / (336 - waist),
        roll + lift,
      );
    }
    fabric(24, 8, keeper, 56, 19, (_, v) => [
      binding,
      0.72 + 0.5 * sin(PI * v),
    ]);
    for (const edge of [0.19, 0.81])
      stitch(13, (t, d) => keeper(0.08 + 0.84 * t, edge + d / 19, 0.74));
    fabric(
      20,
      3,
      (u, v) => keeper(u, 0.42 + v * 0.16, 0.58),
      54,
      3,
      () => [dye, 0.87],
    );
  }

  // A gathered fly covers the zip all the way to the collar. Shape its
  // outside edges into the shell and turn a matching tab around the neck.
  function fly(u, v, lift = 0) {
    const y = waist + (66 - waist) * v;
    const edge = abs(2 * u - 1);
    const x = zipX(y) + 15 * (2 * u - 1);
    const rise = 6.2 + 1.1 * sin(y * 0.25 + 2 * u) - 9 * edge ** 12;
    return front(x, y, rise + lift);
  }
  fabric(14, 74, fly, 30, 400, (u) => [suit, 0.87 - 0.6 * abs(2 * u - 1) ** 6]);
  for (const edge of [0.115, 0.885])
    stitch(95, (t, d) => fly(edge + d / 30, 1 - t, 0.87));
  function tab(u, v, lift = 0) {
    const a = -0.04 + u * 0.68 - 0.052 * u ** 6 * (v * 2 - 1) ** 4;
    const edge = Math.max(abs(u * 2 - 1), abs(v * 2 - 1));
    const rise = 6.5 - 8 * edge ** 10 + 0.9 * sin(u * 12 - v * 8);
    return cuff(0.5 + a / (2 * PI), 0.2 + 0.38 * v, rise + lift);
  }
  fabric(22, 14, tab, 74, 36, () => [suit, 0.85]);
  for (const edge of [0.13, 0.87])
    stitch(17, (t, d) => tab(t, edge + d / 36, 0.9));
  // Low-profile press stud through the folded guard.
  const stud = new T.Vector3(...tab(0.74, 0.5));
  const axis = new T.Vector3(...tab(0.8, 0.5))
    .sub(stud)
    .cross(new T.Vector3(...tab(0.74, 0.6)).sub(stud))
    .normalize();
  const mount = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    axis,
  );
  for (const [radius, offset, finish] of [
    [8, 0, gunmetal],
    [6.6, 1.1, steel],
    [5.5, 1.9, gunmetal],
  ]) {
    const head = new T.CylinderGeometry(radius - 0.6, radius, 2.5, 20);
    const center = stud.clone().addScaledVector(axis, offset);
    add(head.applyQuaternion(mount).translate(...center.toArray()), finish);
  }

  // Embroidered V/N monogram. Each stroke is laid onto the folds of the
  // upper chest, following the same grain as its woven backing.
  function stroke(x0, x1, bottom, top, color) {
    fabric(
      5,
      8,
      (u, v) => {
        const x = x0 + (x1 - x0) * u + bottom * (1 - v) + top * v;
        return front(x, 17 + v * 19, 2.2);
      },
      x1 - x0,
      19,
      () => [color, 0.86],
    );
  }
  stroke(-74, -68, 4, 0, ivory);
  stroke(-68, -62, 0, 11, ivory);
  stroke(-54, -49, 0, 7, dye);
  stroke(-43, -38, 0, 4, ivory);
  stroke(-37, -32, 5, -2, ivory);
  stroke(-31, -26, 0, 4, ivory);
  finish();
  const jacket = body.children.find((mesh) => mesh.material === cloth);
  return trim.bind(jacket.geometry.attributes.color);
}
