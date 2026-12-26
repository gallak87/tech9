import { Box3, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const WIDTH = 50;
const finishDistance = 21500;
const length = finishDistance + 650;
export const NIGHTWEIR_PACE = Object.freeze({
  cruiseScale: 1.9,
  boostScale: 1.9,
  aerodynamicDragScale: 0.65,
  overspeedDeceleration: 0.6,
});

// Metres of actual ribbon, bearing towards driver-left. The three long
// crossings run down the valley. At the port the road turns back upstream.
const bearings = [
  [0, 8],
  [145, 8],
  [470, -39],
  [860, 21],
  [1760, 21],
  [2170, -32],
  [2420, 0],
  [5400, 0],
  [5770, -31],
  [5890, -35],
  [6320, -91],
  [7100, 27],
  [7510, -15],
  [8020, 53],
  [8540, -9],
  [9150, 38],
  [9600, -37],
  [9950, 0],
  [12410, 0],
  [12710, 56],
  [13370, -74],
  [13800, 8],
  [14960, 8],
  [15570, 99],
  [16220, -56],
  [16500, 0],
  [19700, 0],
  [20220, 65],
  [20800, 157],
  [21270, 186],
  [length, 186],
];
const banks = [
  [0, 0],
  [145, 0],
  [305, 32],
  [470, 0],
  [640, -43],
  [845, 0],
  [1760, 0],
  [1950, 43],
  [2170, 0],
  [2290, -24],
  [2420, 0],
  [5400, 0],
  [5650, 24],
  [5860, 12],
  [6100, 48],
  [6320, 0],
  [6720, -44],
  [7100, 0],
  [7290, 35],
  [7510, 0],
  [7780, -54],
  [8020, 0],
  [8230, 29],
  [8390, 0],
  [9110, 0],
  [9380, 30],
  [9600, 0],
  [9780, -31],
  [9950, 0],
  [12410, 0],
  [12560, -48],
  [12710, 0],
  [13010, 65],
  [13370, 0],
  [13580, -51],
  [13800, 0],
  [14960, 0],
  [15250, -55],
  [15570, 0],
  [15860, 105],
  [16020, 87],
  [16220, 0],
  [16360, -43],
  [16500, 0],
  [19700, 0],
  [20040, -30],
  [20380, -47],
  [20590, -46],
  [20800, 0],
  [21000, -19],
  [21270, 0],
  [length, 0],
];
const chutes = [
  [150, 850, 0.8],
  [1760, 2480, 1],
  [5380, 6330, 0.66],
  [6340, 7510, 0.5],
  [7510, 8310, 1],
  [8310, 9460, 0.75],
  [9460, 9980, 0.6],
  [12400, 13360, 1.15],
  [13360, 13850, 0.95],
  [14950, 15600, 1.1],
  [15600, 16550, 1.05],
];
const districts = [
  ['reservoir', 'Reservoir Crown', 0, 325],
  ['upper-lock', 'Upper Lock', 890, 990],
  ['terraces', 'Upper Terraces', 1760, 2020],
  ['spillway', 'Great Spillway', 2430, 2710],
  ['station', 'Central Station', 4820, 5060],
  ['market', 'Exchange Boulevard', 6320, 6890],
  ['turbine', 'Pressure Works', 8100, 8830],
  ['pumphouse', 'Turbine Leap', 9950, 10210],
  ['canals', 'The Waterstairs', 12410, 12970],
  ['canal-shear', 'Canal Shear', 13800, 14030],
  ['low-weir', 'The Lower Weirs', 14960, 15860],
  ['harbor', 'Harbor Leap', 16500, 16720],
  ['quay', 'Homeward Quay', 19500, 20400],
  ['finish', 'Receiving Quay', 21270, 21420],
];

// Parallel downhill launch and catch. Drop is the offset below the launch
// tangent, not the total change in altitude. The unsupported spline is used
// only to assign metre stations, never to prescribe a ship's trajectory.
const slope = 0.11;
// Give rivals a slower entry on the short lock and canal shelves.
// Turbine and Harbor have room to carry speed after the catch.
// id, name, takeoff, horizontal gap, drop, end of shelf, alignment, m/s
const profiles = [
  ['upper-lock', 'Upper Lock', 1070, 185, 42, 1750, 200, 215],
  ['spillway-leap', 'Great Spillway', 2800, 730, 352, 5270, 295, 215],
  ['turbine-leap', 'Turbine Leap', 10300, 540, 208, 12350, 300, 220],
  ['canal-shear', 'Canal Shear', 14100, 240, 63, 14940, 270, 205],
  ['harbor-leap', 'Harbor Leap', 16800, 800, 408, 19660, 280, 225],
];
const smooth = (t) => MathUtils.smoothstep(t, 0, 1);
function valueAt(keys, s, ease = smooth) {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < s) i++;
  const [a, x] = keys[i - 1],
    [b, y] = keys[i];
  return MathUtils.lerp(x, y, ease((s - a) / (b - a)));
}
function bearing(t) {
  const u = Math.min(t, 1 - t);
  const x = (u < 0.18 ? (u * u) / 0.36 : u - 0.09) / 0.82;
  return t < 0.5 ? x : 1 - x;
}
function transfer([
  id,
  label,
  takeoff,
  gap,
  drop,
  landingEnd,
  launchAlignment,
  targetSpeed,
]) {
  const path = [0];
  let dy = 0;
  for (let i = 1; i <= gap; i++) {
    const next = slope * i + drop * smooth(i / gap);
    path.push(path.at(-1) + Math.hypot(1, next - dy));
    dy = next;
  }
  return {
    path,
    jump: {
      id,
      label,
      hero: gap >= 500,
      takeoff,
      gap,
      drop,
      landingStart: takeoff + path.at(-1),
      landingEnd,
      recovery: landingEnd - 100,
      halfWidth: WIDTH / 2,
      targetSpeed,
      launchAlignment,
    },
  };
}
const radians = MathUtils.degToRad;
export function createNightweirTrack() {
  const transfers = profiles.map(transfer);
  const jumps = transfers.map((t) => t.jump);
  const isGap = (s) => jumps.some((j) => s > j.takeoff && s < j.landingStart);
  const inversion = { id: 'turbine', start: 8310, end: 9470, turns: -1 };
  const base = new Float64Array(length);
  const weight = new Float64Array(length);
  let descent = 0,
    units = 0;
  for (let i = 0; i < length; i++) {
    const s = i + 0.5;
    // Ease out onto a flat quay. Keep the landing plane unchanged through
    // even a boosted crossing, and the start grid constant under the pack.
    base[i] = (slope / Math.hypot(1, slope)) * (1 - smooth((s - 19200) / 1550));
    for (const [a, b, n] of chutes) {
      if (s > a && s < b)
        weight[i] = n * smooth((s - a) / 165) * smooth((b - s) / 165);
    }
    units += weight[i];
    descent += base[i];
  }
  for (const j of jumps)
    descent +=
      j.gap * slope + j.drop - (j.landingStart - j.takeoff) * base[j.takeoff];
  const steepness = (4850 - descent) / units;
  const points = [];
  const p = new Vector3(0, 4882, 0);
  const bounds = new Box3();
  function point(distance) {
    const roll =
      radians(valueAt(banks, distance)) -
      2 *
        Math.PI *
        smooth(
          (distance - inversion.start) / (inversion.end - inversion.start),
        );
    points.push({ distance, position: p.clone(), roll });
    bounds.expandByPoint(p);
  }
  point(0);
  for (let i = 0; i < length; i++) {
    const flight = transfers.find((t) => t.jump.takeoff === i);
    if (flight) {
      const { jump: j, path } = flight;
      const origin = p.clone();
      const angle = radians(valueAt(bearings, i, bearing));
      for (let x = 1; x <= j.gap; x++) {
        p.set(
          origin.x + x * Math.sin(angle),
          origin.y - slope * x - j.drop * smooth(x / j.gap),
          origin.z + x * Math.cos(angle),
        );
        point(i + path[x]);
      }
      i = Math.floor(j.landingStart);
    }
    const step = i + 1 - points.at(-1).distance;
    const a = radians(valueAt(bearings, i + 0.5, bearing)),
      dy = base[i] + weight[i] * steepness;
    const flat = Math.sqrt(1 - dy * dy) * step;
    p.x += flat * Math.sin(a);
    p.z += flat * Math.cos(a);
    p.y -= dy * step;
    point(i + 1);
  }
  bounds.expandByScalar(WIDTH / 2 + 5);
  // Tangents never go vertical. Reference the upright city throughout the
  // roll so alternating pitched banks cannot accumulate unwanted twist.
  const basis = new Matrix4();
  for (let i = 0; i < points.length; i++) {
    const f = points[i],
      a = points[Math.max(0, i - 1)],
      b = points[Math.min(i + 1, points.length - 1)];
    const t = b.position.clone().sub(a.position).normalize();
    const right = new Vector3(t.z, 0, -t.x)
      .normalize()
      .applyAxisAngle(t, f.roll);
    f.tangent = t;
    f.q = new Quaternion().setFromRotationMatrix(
      basis.makeBasis(right, t.clone().cross(right), t),
    );
  }
  function sample(distance) {
    const s = MathUtils.clamp(distance, 0, length);
    let i = 0,
      hi = points.length - 1;
    while (i + 1 < hi) {
      const m = (i + hi) >> 1;
      if (points[m].distance <= s) i = m;
      else hi = m;
    }
    const a = points[i],
      b = points[hi],
      ds = b.distance - a.distance,
      t = (s - a.distance) / ds;
    const quaternion = a.q.clone().slerp(b.q, t);
    const right = new Vector3(1, 0, 0).applyQuaternion(quaternion);
    const up = new Vector3(0, 1, 0).applyQuaternion(quaternion);
    const tangent = new Vector3(0, 0, 1).applyQuaternion(quaternion);
    const position = a.position.clone().lerp(b.position, t);
    if (distance < 0) position.addScaledVector(tangent, distance);
    const roll = MathUtils.lerp(a.roll, b.roll, t);
    const curvature = b.tangent.clone().sub(a.tangent).dot(right) / ds;
    return {
      position,
      tangent,
      right,
      up,
      quaternion,
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      curvature,
    };
  }
  const sections = districts.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    showcase,
    end: districts[i + 1]?.[2] ?? length,
    representative: true,
  }));
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 25, speed: 0 },
    'coil-approach': { distance: 8050, speed: 210 },
    'station-approach': { distance: 4750, speed: 215 },
    'finish-approach': { distance: 21180, speed: 220 },
  };
  for (const j of jumps) {
    scenarios[j.id + '-approach'] = {
      distance: j.takeoff - j.launchAlignment,
      speed: j.targetSpeed,
    };
    scenarios[j.id + '-launch'] = {
      distance: j.takeoff - 0.5,
      speed: j.targetSpeed,
    };
  }
  for (const sec of sections)
    scenarios[sec.id + '-showcase'] = { distance: sec.showcase, speed: 0 };
  const checkpoints = [
    0,
    ...jumps.map((j) => j.landingStart),
    finishDistance,
  ].map((distance, index) => ({
    distance,
    s: distance,
    index,
    position: sample(distance).position,
    quaternion: sample(distance).quaternion,
  }));
  return {
    id: 'nightweir-sprint',
    name: 'Nightweir',
    geometryVersion: 'nightweir-blackstart-v6',
    closed: false,
    pace: NIGHTWEIR_PACE,
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 34, medium: 52 },
    deviceProjection: 'rendered-surface',
    width: WIDTH,
    length,
    finishDistance,
    sample,
    jumps,
    sections,
    scenarios,
    checkpoints,
    bounds,
    groundY: 0,
    isGap,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    interiors: [],
    curtains: [640, 2320, 7580, 9780, 13660, 16400].map((s, i) => ({
      s,
      id: 'curtain-' + i,
    })),
    inversion,
    inversions: [inversion],
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'Blackstart · 21.5 km · Five flights from reservoir to harbor.',
    },
  };
}
