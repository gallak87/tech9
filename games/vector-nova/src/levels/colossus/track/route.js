import { Vector3, MathUtils, Matrix4, Quaternion } from 'three';

const { lerp, smoothstep, degToRad, euclideanModulo } = MathUtils;
// Survey keys count supported metres. Across each missing sheet the plan
// distance is fixed, and the measured 3D guide length advances the station.
const end = 9900;
const bearings = [
  [0, 0.0],
  [100, 0.0],
  [360, -40.9233843],
  [920, 94.265097],
  [1390, 37.753282],
  [1740, 115.4848357],
  [2050, 74.0187092],
  [2845, 74.0187092],
  [3300, 179.1525449],
  [3590, 142.5081042],
  [3850, 168.9332067],
  [4140, 138.4562618],
  [4400, 167.5066556],
  [4760, 116.9109915],
  [5180, 223.4000061],
  [5330, 223.4000061],
  [5520, 257.5643322],
  [6030, 181.4723538],
  [6390, 253.8807873],
  [7645, 253.8807873],
  [8100, 356.9719048],
  [8540, 305.3712706],
  [8770, 305.3712706],
  [9090, 389.2077359],
  [9310, 355.281201],
  [9430, 346.3199563],
  [9640, 312.2753643],
  [9800, 360.0],
  [9900, 360.0],
];
const heights = [
  [0, 0],
  [105, 0],
  [640, 140],
  [1320, 30],
  [1510, 55],
  [1810, -3],
  [2050, 54],
  [2200, 54],
  [2405, 20],
  [2845, 20],
  [3545, -380],
  [3800, -380],
  [4040, -358],
  [4300, -380],
  [4700, -290],
  [5090, -370],
  [5340, -370],
  [5640, -390],
  [6060, -250],
  [6390, -305],
  [6550, -305],
  [6915, -400],
  [7645, -400],
  [8110, -177],
  [8310, -135],
  [8640, -126],
  [8730, -126],
  [9100, 22],
  [9340, -17],
  [9530, 14],
  [9800, 0],
  [9900, 0],
];
// Opposed screw flights unwind through level before the next turn.
// The short constant sections under the shoes and rams are tooling beds.
const rolls = [
  [0, 0],
  [105, 0],
  [245, -16],
  [375, 0],
  [770, 105],
  [840, 105],
  [1180, -40],
  [1220, -40],
  [1420, 0],
  [1580, 32],
  [1660, 32],
  [1880, -27],
  [1950, -27],
  [2050, 0],
  [2845, 0],
  [3035, 40],
  [3200, 33],
  [3470, -16],
  [3550, -5],
  [3640, -5],
  [3750, 8],
  [3870, -6],
  [3950, -6],
  [4030, -13],
  [4180, 8],
  [4260, 8],
  [4350, 18],
  [4580, -31],
  [4660, -31],
  [4940, 52],
  [5040, 52],
  [5190, 0],
  [5320, 0],
  [5430, 13],
  [5540, 0],
  [5825, -110],
  [5860, -110],
  [6190, 45],
  [6210, 45],
  [6390, 0],
  [7645, 0],
  [7860, 37],
  [8010, 33],
  [8280, -28],
  [8440, -28],
  [8580, 0],
  [8750, 0],
  [8930, 41],
  [9000, 37],
  [9210, -38],
  [9370, -21],
  [9510, -35],
  [9560, -35],
  [9740, 17],
  [9840, 0],
  [end, 0],
];
const gaps = [
  {
    id: 'die-transfer',
    label: 'Stamping Pit',
    lip: 2200,
    edge: 2405,
    runout: 2845,
    gap: 200,
    drop: 34,
  },
  {
    id: 'gantry-flight',
    label: 'The Great Lift',
    lip: 6550,
    edge: 6915,
    runout: 7645,
    gap: 350,
    drop: 95,
  },
];
function axis(keys, s, ease) {
  const i = keys.findIndex(([key]) => key >= s);
  if (!i) return keys[0][1];
  const [a, u] = keys[i - 1],
    [b, v] = keys[i];
  return lerp(u, v, ease((s - a) / (b - a)));
}
function sweep(t) {
  const e = 0.23;
  return (
    (t < e
      ? (t * t) / (2 * e)
      : t > 1 - e
        ? 1 - e - (1 - t) ** 2 / (2 * e)
        : t - e / 2) /
    (1 - e)
  );
}
const smooth = (t) => t * t * (3 - 2 * t);
function grade(s) {
  if (s >= 2845 && s <= 3545) {
    // Two eased pitch transitions around a constant 60-degree fall.
    const t = Math.min(1, (s - 2845) / diveRamp, (3545 - s) / diveRamp);
    return -Math.sin(degToRad(60) * smooth(t));
  }
  const i = heights.findIndex(([key]) => key >= s);
  const [a, u] = heights[i - 1],
    [b, v] = heights[i],
    t = (s - a) / (b - a);
  return ((v - u) * 6 * t * (1 - t)) / (b - a);
}
const peak = Math.sin(degToRad(60));
// Account for the vertical travel on the two eased ramps when solving
// the duration of the constant-grade segment for the 400 m middle drop.
let average = 0;
for (let i = 0; i < 1000; i++)
  average += Math.sin(degToRad(60) * smooth((i + 0.5) / 1000)) / 1000;
const diveRamp = (700 * peak - 400) / (2 * (peak - average));

export function worksRoute(width) {
  const origin = new Vector3(0, 600, 0);
  const points = [origin.clone()],
    arc = [0];
  for (let i = 0; i < end; i++) {
    const s = i + 0.5,
      a = degToRad(axis(bearings, s, sweep)),
      dy = grade(s);
    const jump = gaps.find((j) => s > j.lip && s < j.edge);
    const along = jump
      ? jump.gap / (jump.edge - jump.lip)
      : Math.sqrt(1 - dy * dy);
    points.push(
      points[i]
        .clone()
        .add(new Vector3(along * Math.sin(a), dy, -along * Math.cos(a))),
    );
  }
  // Distribute the survey residual across the first incline.
  const closure = points[end].clone().sub(origin);
  for (let i = 1; i <= end; i++) {
    points[i].addScaledVector(closure, -smoothstep(i, 120, 550));
    arc.push(arc[i - 1] + points[i].distanceTo(points[i - 1]));
  }
  const length = arc[end];
  const derivative = (list, i) =>
    list[(i + 1) % end]
      .clone()
      .sub(list[(i + end - 1) % end])
      .divideScalar(
        i === 0 || i === end
          ? arc[1] + length - arc[end - 1]
          : arc[i + 1] - arc[i - 1],
      );
  const tangents = points.map((_, i) => derivative(points, i).normalize());
  const rights = tangents.map((v, i) =>
    new Vector3(v.z, 0, -v.x)
      .normalize()
      .applyAxisAngle(v, degToRad(axis(rolls, i, smooth))),
  );
  const gradients = rights.map((_, i) => derivative(rights, i));
  const basis = new Matrix4();
  function frame(distance, lateral) {
    const s =
      distance >= 0 && distance < length
        ? distance
        : euclideanModulo(distance, length);
    let i = 0,
      j = end;
    while (j - i > 1) {
      const k = (i + j) >> 1;
      if (arc[k] <= s) i = k;
      else j = k;
    }
    const t = (s - arc[i]) / (arc[j] - arc[i]);
    const at = (list) => list[i].clone().lerp(list[j], t);
    const position = at(points),
      tangent = at(tangents).normalize();
    const right = at(rights);
    right.addScaledVector(tangent, -right.dot(tangent)).normalize();
    const rate = at(gradients);
    rate.addScaledVector(right, -rate.dot(right));
    if (lateral) {
      position.addScaledVector(right, lateral);
      tangent.addScaledVector(rate, lateral);
    }
    const longitudinalMetric = tangent.length();
    tangent.normalize();
    const up = tangent.clone().cross(right);
    const roll = degToRad(axis(rolls, i + t, smooth));
    const value = {
      position,
      tangent,
      right,
      up,
      quaternion: new Quaternion().setFromRotationMatrix(
        basis.makeBasis(right, up, tangent),
      ),
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      curvature: -tangent.dot(rate) / longitudinalMetric,
    };
    if (lateral === undefined) return value;
    return {
      ...value,
      longitudinalMetric,
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
      bounds: {
        min: -width / 2,
        max: width / 2,
        minDerivative: 0,
        maxDerivative: 0,
      },
    };
  }
  const jumps = gaps.map(({ id, label, lip, edge, runout, gap, drop }, i) => ({
    id,
    label,
    hero: i === 1,
    takeoff: arc[lip],
    landingStart: arc[edge],
    landingEnd: arc[runout],
    recovery: arc[runout - 40],
    halfWidth: width / 2,
    targetSpeed: i ? 210 : 202,
    launchAlignment: i ? 170 : 150,
    drop,
    gap,
  }));
  return {
    length,
    jumps,
    distanceAt: (key) => arc[key],
    sample: (s) => frame(s),
    sampleSurface: (s, lateral = 0) => frame(s, lateral),
    surfacePoint: (s, lateral = 0) => frame(s, lateral).position,
    rolls: [
      {
        id: 'screw-feed',
        start: arc[375],
        end: arc[1400],
        peak: degToRad(105),
        reverse: degToRad(-40),
      },
      {
        id: 'reverse-auger',
        start: arc[5540],
        end: arc[6390],
        peak: degToRad(-110),
        reverse: degToRad(45),
      },
    ],
  };
}
