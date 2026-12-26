import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

// Survey on the inside of the cylinder. Longitude in degrees, axial station,
// elevation above the landscape datum and additional cant. Longitudes wrap
// at the seam, but the centres of both channels follow the Z axis exactly.
const streets = [
  [-10, -1660, 51, 0, 'grid'],
  [2, -1510, 47, 0],
  [17, -1250, 50, 0, 'garden'],
  [29, -1060, 56, 0],
  [39, -807, 110, -16, 'terraces'],
  [55, -743, 188, 28],
  [74, -922, 100, 36],
  [88, -905, 97, -11],
  [98, -722, 146, 0],
  [98, -560, 152, 0],
  [98, -383, 152, 0, 'terrace-flight'],
  [98, -113, 152, 0],
  [98, 202, 152, 0],
  [98, 496, 152, 0],
  [98, 638, 152, 0, 'wall-gardens'],
  [103, 798, 161, 0, 'coil-in'],
  [119, 1054, 177, 0],
  [138, 1288, 161, 0],
  [154, 1512, 116, 0, 'coil-out'],
  [164, 1744, 82, 27],
  [185, 1880, 188, 37, 'ceiling'],
  [202, 1709, 270, 16],
  [198, 1375, 121, -29],
  [184, 1040, 59, -26],
  [190, 803, 60, 19, 'borough'],
  [201, 746, 129, 3],
  [215, 634, 107, -13],
  [227, 768, 102, 28],
  [231, 1112, 248, 23],
  [244, 1490, 358, -14, 'sunline'],
  [269, 1612, 540, -35],
  [282, 1415, 630, -28],
  [269, 1115, 652, 0],
  [269, 895, 652, 0],
  [269, 711, 652, 0, 'sunline-transfer'],
  [269, 351, 652, 0],
  [269, -25, 652, 0],
  [269, -383, 652, 0],
  [269, -536, 652, 0],
  [252, -809, 567, -34, 'orchards'],
  [244, -1132, 310, 29],
  [266, -1284, 156, 37],
  [282, -1087, 84, -18],
  [298, -1224, 126, -24],
  [304, -1454, 83, 21],
  [315, -1651, 60, 14, 'waterside'],
  [330, -1732, 49, 0],
  [341, -1727, 51, 0, 'market'],
];

const transfers = [
  {
    id: 'terrace-flight',
    drop: 33,
    pitch: 1.4,
    targetSpeed: 192,
    landingLength: 595,
    alignment: 184,
  },
  {
    id: 'sunline-transfer',
    drop: 57,
    pitch: 2.3,
    targetSpeed: 199,
    landingLength: 704,
    alignment: 198,
  },
];
const { degToRad, euclideanModulo, lerp, clamp } = MathUtils;
const tau = 2 * Math.PI;
const ease = (t) => {
  const a = clamp(t, 0, 1);
  return a * a * a * (10 + a * (-15 + 6 * a));
};
const stepAngle = degToRad(1) * 940;
const n = streets.length;
const key = (id) => streets.findIndex((k) => k[4] === id);
const chart = streets.map(([a, z, h]) => new Vector3(a * stepAngle, h, z));
function mapAt(u) {
  const k = Math.floor(u),
    t = u - k;
  const p = new Vector3();
  // Uniform cubic B-spline in the unrolled habitat chart. Include a whole
  // circumference in the longitude of neighbours beyond the grid seam.
  const weights = [
    (1 - t) ** 3,
    4 - 6 * t * t + 3 * t ** 3,
    1 + 3 * t + 3 * t * t - 3 * t ** 3,
    t ** 3,
  ];
  for (let j = 0; j < 4; j++) {
    const i = k + j - 1;
    p.addScaledVector(chart[euclideanModulo(i, n)], weights[j] / 6);
    p.x += (tau * 940 * Math.floor(i / n) * weights[j]) / 6;
  }
  return p;
}

// Build the full spatial helix in wall coordinates. The twists ride a
// climbing S, so neither the radius nor the axis is fixed in world space.
const entry = key('coil-in'),
  exit = key('coil-out');
const axis = mapAt(exit).sub(mapAt(entry));
const phase = (u) => {
  const t = clamp((u - entry) / (exit - entry), 0, 1);
  const r = 0.24;
  const lead = (x) => 0.5 * (x - (r * Math.sin((Math.PI * x) / r)) / Math.PI);
  const progress =
    t < r ? lead(t) : t > 1 - r ? 1 - r - lead(1 - t) : t - r * 0.5;
  return (tau * progress) / (1 - r);
};
const runs = transfers.map((j) => {
  const lip = key(j.id);
  const z = mapAt(lip).z;
  const delta = mapAt(lip + 1).z - z;
  return { ...j, lip, z, sign: Math.sign(delta), span: Math.abs(delta) };
});
function point(u) {
  const p = mapAt(u);
  if (u > entry && u < exit) {
    const d = axis;
    const side = (62 * Math.sin(phase(u))) / Math.hypot(d.x, d.z);
    p.x += d.z * side;
    p.z -= d.x * side;
    p.y += 75 * (1 - Math.cos(phase(u)));
  }
  for (const run of runs) {
    if (u < run.lip - 2 || u > run.lip + 5) continue;
    const s = (p.z - run.z) * run.sign;
    const rise = Math.tan(degToRad(run.pitch));
    if (s < 0) p.y += rise * s * ease((s + 235) / 175);
    else if (s < run.span) {
      const t = s / run.span;
      p.y += rise * s * (1 - t) ** 2 - run.drop * t * t * (3 - 2 * t);
    } else p.y -= run.drop * (1 - ease(u - run.lip - 4));
  }
  const r = 1000 - p.y,
    a = p.x / 940;
  return new Vector3(r * Math.sin(a), 1000 - r * Math.cos(a), p.z);
}

export function makeCylinderRoute() {
  // Measure the actual 3D road once, including aerial reference chords.
  // Sample cached frames for the fixed-step pilot and for both shoulders.
  const count = n * 800;
  const chord = new Float64Array(count + 1);
  let prev = point(0);
  for (let i = 1; i <= count; i++) {
    const next = point(i / 800);
    chord[i] = chord[i - 1] + next.distanceTo(prev);
    prev = next;
  }
  const atKey = (k) => chord[Math.round(k * 800)];
  const at = (id) => atKey(key(id));
  const length = chord[count];
  const cells = Math.ceil(length * 2),
    step = length / cells;
  const frames = [];
  let j = 0;
  for (let i = 0; i < cells; i++) {
    const s = i * step;
    while (chord[j + 1] < s) j++;
    const u = (j + (s - chord[j]) / (chord[j + 1] - chord[j])) / 800;
    const position = point(u);
    const tangent = point(u + 0.00035)
      .sub(point(u - 0.00035))
      .normalize();
    const k = Math.floor(u);
    const cant = degToRad(
      lerp(streets[k][3], streets[(k + 1) % n][3], ease(u - k)),
    );
    const roll = cant + phase(u);
    const up = new Vector3(-position.x, 1000 - position.y, 0).normalize();
    up.addScaledVector(tangent, -up.dot(tangent))
      .normalize()
      .applyAxisAngle(tangent, roll);
    const right = new Vector3().crossVectors(up, tangent).normalize();
    const quaternion = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(right, up, tangent),
    );
    const azimuth = Math.atan2(position.x, 1000 - position.y);
    const theta =
      azimuth + tau * Math.round((mapAt(u).x / 940 - azimuth) / tau);
    frames.push({
      position,
      tangent,
      up,
      right,
      quaternion,
      bank: theta + roll,
    });
  }
  for (let i = 0; i < cells; i++) {
    const f = frames[i];
    f.curvature =
      frames[(i + 2) % cells].tangent
        .clone()
        .sub(frames[(i + cells - 2) % cells].tangent)
        .dot(f.right) /
      (4 * step);
  }
  function sample(distance) {
    const index = euclideanModulo(distance, length) / step;
    const i = Math.min(cells - 1, Math.floor(index)),
      t = index - i;
    const a = frames[i],
      b = frames[(i + 1) % cells];
    const quaternion = a.quaternion.clone().slerp(b.quaternion, t);
    const bank = lerp(a.bank, b.bank + (i === cells - 1 ? 2 * tau : 0), t);
    return {
      position: a.position.clone().lerp(b.position, t),
      tangent: new Vector3(0, 0, 1).applyQuaternion(quaternion),
      right: new Vector3(1, 0, 0).applyQuaternion(quaternion),
      up: new Vector3(0, 1, 0).applyQuaternion(quaternion),
      quaternion,
      curvature: lerp(a.curvature, b.curvature, t),
      bank,
      roll: bank,
    };
  }
  const jumps = runs.map(
    ({ id, lip, targetSpeed, landingLength, alignment }) => {
      const takeoff = atKey(lip),
        landingStart = atKey(lip + 1);
      return {
        id,
        takeoff,
        landingStart,
        landingEnd: landingStart + landingLength,
        recovery: landingStart + landingLength + 18,
        halfWidth: 20,
        recoveryDelay: 1.5,
        targetSpeed,
        launchAlignment: alignment,
      };
    },
  );
  return {
    sample,
    length,
    jumps,
    at,
    coil: {
      start: atKey(entry),
      end: atKey(exit),
      s: atKey((entry + exit) / 2),
      radius: 75,
    },
  };
}
