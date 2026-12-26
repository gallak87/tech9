import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const { degToRad, euclideanModulo, lerp, smoothstep } = MathUtils;
const LAP = 8800;
const departures = [
  {
    id: 'scar',
    label: 'Solar Scar',
    lip: 1650,
    catchAt: 2300,
    gap: 600,
    drop: 210,
  },
  {
    id: 'breakaway',
    label: 'Breakaway',
    lip: 5900,
    catchAt: 6640,
    gap: 650,
    drop: 320,
  },
];

// Compass bearings from the grid. The tail turns back under the start at
// station 7400, then coils around the spire as it gains the last 270 m.
const compass = [
  [0, 0],
  [80, 0],
  [600, 83.93949],
  [1060, 46.09575],
  [1430, 104.63744],
  [3070, 104.63744],
  [3780, 235.84937],
  [4190, 216.64638],
  [4900, 225.59585],
  [5680, 313.69637],
  [7310, 313.69637],
  [7780, 226.95538],
  [8240, 115.45529],
  [8740, 0],
  [LAP, 0],
];

// Ramp into constant angular velocity, then roll off before reversing.
function ease(t) {
  const e = 0.24;
  return (
    (t < e
      ? (t * t) / (2 * e)
      : t > 1 - e
        ? 1 - e - (1 - t) ** 2 / (2 * e)
        : t - e / 2) /
    (1 - e)
  );
}
function bearing(s) {
  let i = 1;
  while (compass[i][0] < s) i++;
  const [a, start] = compass[i - 1],
    [b, end] = compass[i];
  return degToRad(lerp(start, end, ease((s - a) / (b - a))));
}

// Work in arc metres, varying the *angle* into each steep descent so the
// magnetic skin has a finite radius even near vertical. Solve for the length
// of the constant-pitch central stretch from the required drop.
function dive(start, end, drop, degrees) {
  const angle = degToRad(degrees);
  let ramp = 0;
  for (let i = 0; i < 1000; i++)
    ramp += Math.sin(angle * ease((i + 0.5) / 1000)) / 1000;
  const peak = Math.sin(angle);
  const width = ((end - start) * peak - drop) / (2 * (peak - ramp));
  return (s) =>
    -Math.sin(angle * ease(Math.min(1, Math.min(s - start, end - s) / width)));
}
const upright = dive(600, 1040, 300, 68);
const inverted = dive(4320, 4970, 440, 75);
const launch = Math.sin(degToRad(6));
const heights = [
  [0, 480, 0],
  [600, 770, 0],
  [1040, 470, 0],
  [1480, 620 - 170 * launch, launch],
  [1650, 620, launch],
  [2300, 410, 0],
  [2620, 410, 0],
  [3770, 760, 0],
  [4320, 760, 0],
  [4970, 320, 0],
  [5470, 320, 0],
  [5670, 353, 0],
  [5820, 320, 0],
  [5900, 320, 0],
  [6640, 0, 0],
  [6880, 0, 0],
  [7840, 320, 0],
  [8170, 210, 0],
  [8740, 480, 0],
  [LAP, 480, 0],
];
function grade(s) {
  if (s >= 600 && s <= 1040) return upright(s);
  if (s >= 4320 && s <= 4970) return inverted(s);
  let i = 1;
  while (heights[i][0] < s) i++;
  const [a, y, dy] = heights[i - 1],
    [b, z, dz] = heights[i],
    t = (s - a) / (b - a);
  return (
    ((z - y) / (b - a)) * 6 * t * (1 - t) +
    dy * (3 * t * t - 4 * t + 1) +
    dz * (3 * t * t - 2 * t)
  );
}
const bankKeys = [
  [0, 0],
  [80, 0],
  [290, 24],
  [465, 24],
  [615, 0],
  [790, -12],
  [930, -12],
  [1040, 0],
  [1190, 25],
  [1290, 25],
  [1430, 0],
  [3070, 0],
  [3300, 34],
  [3570, 34],
  [3780, 0],
  [3820, 0],
  [4220, 180],
  [5070, 180],
  [5470, 360],
  [5680, 360],
  [7310, 360],
  [7530, 332],
  [7780, 342],
  [7990, 323],
  [8240, 340],
  [8510, 323],
  [8740, 360],
  [LAP, 360],
];
function rollAt(s) {
  let i = 1;
  while (bankKeys[i][0] < s) i++;
  const [a, start] = bankKeys[i - 1],
    [b, end] = bankKeys[i];
  return degToRad(lerp(start, end, smoothstep(s, a, b)));
}

export function glasswakeRoute(width) {
  // The unsupported guide bridges have an explicit horizontal span. Measure
  // their spatial arc separately from that span and from the flight itself.
  const steps = Array.from({ length: LAP }, (_, i) => {
    const dy = grade(i + 0.5);
    const ds = Math.sqrt(1 - dy * dy),
      angle = bearing(i + 0.5);
    return new Vector3(ds * Math.sin(angle), dy, -ds * Math.cos(angle));
  });
  for (const j of departures) {
    let sum = 0;
    for (let i = j.lip; i < j.catchAt; i++)
      sum += Math.hypot(steps[i].x, steps[i].z);
    for (let i = j.lip; i < j.catchAt; i++) {
      steps[i].x *= j.gap / sum;
      steps[i].z *= j.gap / sum;
    }
  }
  // Distribute the sub-centimetre residual from quantising compass bearings
  // on the first climb, leaving the lips, receivers and grid untouched.
  const residual = steps.reduce((a, b) => a.add(b), new Vector3());
  const points = [new Vector3(0, 480, 0)];
  const arc = [0];
  for (let i = 0; i < LAP; i++) {
    if (i >= 100 && i < 500) steps[i].addScaledVector(residual, -1 / 400);
    points.push(points[i].clone().add(steps[i]));
    arc.push(arc[i] + steps[i].length());
  }
  const length = arc[LAP];
  const tangent = points.map((_, i) =>
    points[(i + 1) % LAP]
      .clone()
      .sub(points[(i + LAP - 1) % LAP])
      .normalize(),
  );
  const rights = tangent.map((t, i) =>
    new Vector3(t.z, 0, -t.x).normalize().applyAxisAngle(t, rollAt(i)),
  );
  const rate = rights.map((_, i) =>
    rights[(i + 1) % LAP]
      .clone()
      .sub(rights[(i + LAP - 1) % LAP])
      .divideScalar(
        steps[i % LAP].length() + steps[(i + LAP - 1) % LAP].length(),
      ),
  );
  const matrix = new Matrix4();
  function frame(distance, lateral) {
    const s =
      distance >= 0 && distance < length
        ? distance
        : euclideanModulo(distance, length);
    let lo = 0,
      hi = LAP;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (arc[mid] <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - arc[lo]) / (arc[hi] - arc[lo]);
    const position = points[lo].clone().lerp(points[hi], t);
    const forward = tangent[lo].clone().lerp(tangent[hi], t).normalize();
    const roll = rollAt(lo + t);
    const right = new Vector3(forward.z, 0, -forward.x)
      .normalize()
      .applyAxisAngle(forward, roll);
    const derivative = rate[lo].clone().lerp(rate[hi], t);
    derivative.addScaledVector(right, -derivative.dot(right));
    // Each offset follows the twisting surface, including both half-rolls.
    if (lateral) {
      position.addScaledVector(right, lateral);
      forward.addScaledVector(derivative, lateral);
    }
    const longitudinalMetric = forward.length();
    forward.normalize();
    const up = forward.clone().cross(right);
    const value = {
      position,
      tangent: forward,
      right,
      up,
      quaternion: new Quaternion().setFromRotationMatrix(
        matrix.makeBasis(right, up, forward),
      ),
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      curvature: -forward.dot(derivative) / longitudinalMetric,
    };
    if (lateral === undefined) return value;
    return {
      ...value,
      longitudinalMetric,
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      bounds: {
        min: -width / 2,
        max: width / 2,
        minDerivative: 0,
        maxDerivative: 0,
      },
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
    };
  }
  const jumps = departures.map(({ id, label, lip, catchAt, gap, drop }, i) => ({
    id,
    label,
    takeoff: arc[lip],
    landingStart: arc[catchAt],
    gap,
    drop,
    landingEnd: arc[i ? 7310 : 3070],
    recovery: arc[i ? 7260 : 3020],
    halfWidth: width / 2,
    targetSpeed: 196,
    launchAlignment: 180,
  }));
  return {
    length,
    jumps,
    sample: (distance) => frame(distance),
    sampleSurface: (distance, lateral = 0) => frame(distance, lateral),
    station: (key) => arc[key],
  };
}
