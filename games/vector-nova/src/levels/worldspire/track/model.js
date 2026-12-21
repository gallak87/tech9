import { Box3, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const WIDTH = 54;
const finishDistance = 25600;
const length = finishDistance + 900;
const radians = MathUtils.degToRad;
export const WORLDSPIRE_PACE = Object.freeze({
  cruiseScale: 2,
  boostScale: 2,
  aerodynamicDragScale: 0.65,
  overspeedDeceleration: 0.6,
});

// Physical stations, angles in degrees. Positive bearing turns driver-left.
// The crown runs south past the spire, then the ribs turn north across it.
// Inside the fault the road turns back under the bridge on its ceiling.
const bearings = [
  [0, 30],
  [155, 30],
  [630, 94],
  [1220, 52],
  [4200, 52],
  [4950, -61],
  [5430, -22],
  [6040, -122],
  [6430, -93],
  [6860, -180],
  [10130, -180],
  [10840, -78],
  [11400, -138],
  [12100, -44],
  [12600, 19],
  [13150, -36],
  [13800, 64],
  [14490, -16],
  [15020, 45],
  [17630, 45],
  [18140, -50],
  [18670, 9],
  [19380, -148],
  [19790, -117],
  [20080, -166],
  [23650, -166],
  [24250, -81],
  [24720, -148],
  [25300, -62],
  [length, -62],
];
const banks = [
  [0, 0],
  [160, 0],
  [380, -38],
  [640, 0],
  [910, 44],
  [1190, 0],
  [4200, 0],
  [4540, 65],
  [4950, 0],
  [5160, -42],
  [5430, 0],
  [5720, 72],
  [6040, 0],
  [6240, -35],
  [6430, 0],
  [6630, 52],
  [6860, 0],
  [10130, 0],
  [10500, -59],
  [10840, 0],
  [11120, 41],
  [11400, 0],
  [12150, 180],
  [12600, 180],
  [12860, 155],
  [13150, 180],
  [13820, 360],
  [14160, 414],
  [14490, 360],
  [14750, 321],
  [15020, 360],
  [17630, 360],
  [17890, 416],
  [18140, 360],
  [18400, 305],
  [18670, 360],
  [18980, 465],
  [19150, 454],
  [19380, 360],
  [19580, 322],
  [19790, 360],
  [19920, 387],
  [20080, 360],
  [23650, 360],
  [23970, 312],
  [24250, 360],
  [24460, 400],
  [24720, 360],
  [24990, 325],
  [25300, 360],
  [length, 360],
];
// The lips, landing shelves and 82° plunge keep their authored grades.
// Vary the depth of the connecting gullies to fit the 11,200 m descent.
const grades = [
  [0, 12],
  [155, 12],
  [490, 31, 1],
  [930, 21, 1],
  [1200, 8],
  [1551, 8],
  [4200, 3],
  [4620, 24, 1],
  [5110, 33, 1],
  [5540, 46, 1],
  [6040, 26, 1],
  [6490, 40, 1],
  [6860, 21],
  [7201, 21],
  [10130, 5],
  [10580, 38, 1],
  [10970, 24, 1],
  [11580, 72, 0.4],
  [11900, 82],
  [12300, 82],
  [12870, 51, 1],
  [13480, 36, 1],
  [13980, 18, 1],
  [14520, 46, 1],
  [15000, 28],
  [15351, 28],
  [17630, 8],
  [18070, 34, 1],
  [18670, 18, 1],
  [19180, 42, 1],
  [19610, 31, 1],
  [20060, 17],
  [20401, 17],
  [23650, 5],
  [24070, 26, 1],
  [24540, 18, 1],
  [24930, 27, 1],
  [25340, 0],
  [length, 0],
];
// Lip, horizontal gap, edge-to-edge drop, departure and arrival pitch,
// end of safe landing road, signed lateral sweep, alignment, rival pace.
const profiles = [
  ['crown-break', 'Crown Flight', 1550, 760, 533, 8, 3, 4200, 0, 320, 225],
  ['heart-chasm', 'Heart Chasm', 7200, 860, 993, 21, 5, 10130, 1, 340, 230],
  ['echo-chasm', 'Echo', 15350, 660, 836, 28, 8, 17630, 0, 330, 225],
  ['root-gate', 'Root Gate', 20400, 1000, 1017, 17, 5, 23650, -1, 320, 235],
];
const districts = [
  ['crown', 'Sun Crown', 0, 300],
  ['crown-break', 'Crown Flight', 1220, 1470],
  ['balcony', 'The Upper Balcony', 2520, 3200],
  ['ribs', 'The Hanging Ribs', 4200, 4850],
  ['fault', 'The Great Fracture', 6020, 6500],
  ['heart', 'Heart Chasm', 6860, 7110],
  ['gallery', 'The Mineral Gallery', 8560, 9410],
  ['shaft', 'The Hollow Mountain', 10130, 11050],
  ['coil', 'The Inverted Plunge', 11400, 12100],
  ['daybreak', 'Daybreak', 13600, 14100],
  ['vault', 'Echo', 14800, 15200],
  ['shelf', 'Echo Shelf', 16490, 17000],
  ['stair', 'The Broken Stair', 17630, 18170],
  ['wall', 'Buried Meridian', 18670, 19020],
  ['gate', 'Root Gate Flight', 20080, 20320],
  ['roots', 'The Three Roots', 21900, 22800],
  ['weave', 'Root Weave', 23650, 24300],
  ['finish', 'The Salt Flat', 25300, 25500],
];
const smooth = (t) => MathUtils.smoothstep(t, 0, 1);
function valueAt(keys, s, shape = smooth, field = 1) {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < s) i++;
  const a = keys[i - 1],
    b = keys[i];
  return MathUtils.lerp(
    a[field] ?? 0,
    b[field] ?? 0,
    shape((s - a[0]) / (b[0] - a[0])),
  );
}
function bearing(t) {
  const u = Math.min(t, 1 - t);
  const a = (u < 0.2 ? (u * u) / 0.4 : u - 0.1) / 0.8;
  return t < 0.5 ? a : 1 - a;
}
// Cubic gap interpolation supplies continuous metre stations and lip tangents
// for cameras and standings only. Free flight never samples it for support.
function transfer([
  id,
  label,
  takeoff,
  gap,
  drop,
  launch,
  catchAngle,
  landingEnd,
  diagonal,
  launchAlignment,
  targetSpeed,
]) {
  const slope = Math.tan(radians(launch)),
    endSlope = Math.tan(radians(catchAngle));
  const path = [];
  let previous = 0,
    s = takeoff;
  for (let x = 1; x <= gap; x++) {
    const u = x / gap;
    const y = drop * smooth(u) + x * (1 - u) * ((1 - u) * slope - u * endSlope);
    s += Math.hypot(1, y - previous);
    path.push({ s, x, y });
    previous = y;
  }
  return {
    path,
    catchAngle,
    diagonal,
    jump: {
      id,
      label,
      hero: true,
      takeoff,
      gap,
      drop,
      landingStart: s,
      landingEnd,
      recovery: landingEnd - 110,
      halfWidth: WIDTH / 2,
      launchAlignment,
      targetSpeed,
    },
  };
}

export function createWorldspireTrack() {
  const transfers = profiles.map(transfer);
  const jumps = transfers.map((t) => t.jump);
  const isGap = (s) => jumps.some((j) => s > j.takeoff && s < j.landingStart);
  const base = new Float64Array(length),
    weight = new Float64Array(length);
  // Integrate the supported ribbon only. Each gap contributes its real
  // edge drop. Its two shelves need not have parallel tangents.
  let descent = 0,
    units = 0;
  for (let i = 0; i < length; i++) {
    const s = i + 0.5;
    const flight = transfers.find(
      ({ jump: j }) => i >= j.takeoff && i < j.landingEnd,
    );
    if (flight) {
      const { jump, catchAngle } = flight;
      if (i === jump.takeoff) descent += jump.drop;
      base[i] = Math.sin(radians(catchAngle));
      descent += base[i] * MathUtils.clamp(i + 1 - jump.landingStart, 0, 1);
    } else {
      base[i] = Math.sin(radians(valueAt(grades, s)));
      weight[i] = valueAt(grades, s, smooth, 2);
      descent += base[i];
      units += weight[i];
    }
  }
  const correction = (11200 - descent) / units;
  const points = [],
    bounds = new Box3(),
    p = new Vector3(0, 11320, 0);
  function point(distance) {
    points.push({
      distance,
      position: p.clone(),
      roll: radians(valueAt(banks, distance)),
    });
  }
  point(0);
  for (let i = 0; i < length; i++) {
    const flight = transfers.find((t) => t.jump.takeoff === i);
    if (flight) {
      const origin = p.clone(),
        a = radians(valueAt(bearings, i, bearing));
      for (const { s, x, y } of flight.path) {
        p.set(
          origin.x + x * Math.sin(a),
          origin.y - y,
          origin.z + x * Math.cos(a),
        );
        point(s);
      }
      i = Math.floor(flight.jump.landingStart);
    }
    const ds = i + 1 - points.at(-1).distance;
    const s = i + 1 - ds / 2;
    const shelf = transfers.find(
      (t) => s >= t.jump.landingStart && s < t.jump.landingEnd,
    );
    const a = radians(valueAt(bearings, s, bearing));
    const dy = base[i] + weight[i] * correction;
    // A shallow oblique seam crosses the flight line. Early contact is on
    // one side of centre, powered arrivals on the other. Ease it to parallel
    // at either end to keep the slow and fully upgraded margins intact.
    const offset = (d) =>
      shelf?.diagonal
        ? shelf.diagonal * (-6 * smooth(d / 300) + 12 * smooth((d - 330) / 670))
        : 0;
    const d = i + 1 - (shelf?.jump.landingStart ?? 0);
    const side = offset(d) - offset(d - ds);
    const flat = Math.sqrt(ds * ds * (1 - dy * dy) - side * side);
    p.x += flat * Math.sin(a) + side * Math.cos(a);
    p.z += flat * Math.cos(a) - side * Math.sin(a);
    p.y -= dy * ds;
    point(i + 1);
  }
  const center = points.find((f) => f.distance === 12100).position.clone();
  center.y = 0;
  for (const f of points) {
    f.position.sub(center);
    bounds.expandByPoint(f.position);
  }
  bounds.expandByScalar(WIDTH / 2 + 5);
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
    return {
      position,
      tangent,
      right,
      up,
      quaternion,
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      curvature: b.tangent.clone().sub(a.tangent).dot(right) / ds,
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
    'heart-approach': { distance: 6380, speed: 215 },
    'shaft-approach': { distance: 10100, speed: 225 },
    'coil-approach': { distance: 11200, speed: 210 },
    'wall-approach': { distance: 18500, speed: 215 },
    'finish-approach': { distance: 25120, speed: 225 },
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
    index,
    distance,
    s: distance,
    position: sample(distance).position,
    quaternion: sample(distance).quaternion,
  }));
  const inversion = { id: 'shaft', start: 11400, end: 13820, turns: 1 };
  const interior = { id: 'heart', start: 8280, end: 13800 };
  return {
    id: 'worldspire-sprint',
    name: 'Worldspire',
    geometryVersion: 'worldspire-hollow-v1',
    closed: false,
    deviceProjection: 'rendered-surface',
    width: WIDTH,
    length,
    finishDistance,
    pace: WORLDSPIRE_PACE,
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 28, medium: 48 },
    groundY: 0,
    sample,
    jumps,
    sections,
    scenarios,
    checkpoints,
    bounds,
    isGap,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    interior,
    interiors: [interior, { id: 'vault', start: 14750, end: 16000 }],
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
        'The Hollow Mountain · Four flights and an inverted plunge from crown to root.',
    },
  };
}
