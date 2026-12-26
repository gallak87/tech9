import { MathUtils, Vector3 } from 'three';
import { rotationProgress } from './weave-axis.js';

const { clamp, lerp, degToRad } = MathUtils;
// Each district keeps a stable address for the scenery kit. The second
// column is distance in plan since the previous station, followed by
// compass, downward grade and cant in degrees. Yaw is deliberately unwrapped.
const survey = [
  [0, 0, 0, 6, 0],
  [80, 125, 0, 8, 0],
  [134, 330, 32, 39, -38],
  [186, 289, 5, 55, 18],
  [230, 292, -39, 26, 48],
  [270, 260, -18, 12, 0],
  [450, 225, -18, 7, 0],
  [540, 118, -18, 9, 0, 36],
  [830, 350, -18, 9, 0],
  [870, 261, 22, 22, -36],
  [920, 295, 45, 13, 0],
  [1050, 199, 45, 5.4, 0],
  [1140, 148, 45, 7, 0, 42],
  [1430, 449, 45, 7, 0],
  [1500, 324, 19, 43, 39],
  [1550, 236, -10, 12, 0],
  [1750, 378, -10, 3.2, 0],
  [2220, 755, -10, 7, 0, 470],
  [2800, 1300, -10, 7, 0],
  [2810, 82, -10, 8, 0],
  [2835, 445, -62, 41, 0],
  [2866, 550, 18, 23, 0],
  [2890, 460, 54, 49, 0],
  [2916, 410, -9, 33, 0],
  [2940, 423, -32, 11, 0],
  [3100, 227, -32, 9, 0],
  [3190, 131, -32, 11, 0, 43],
  [3480, 360, -32, 11, 0],
  [3530, 295, -52, 28, 28],
  [3610, 434, 4, 14, 0],
  [3750, 202, 4, 5, 0],
  [3840, 120, 4, 6, 0, 32],
  [4130, 345, 4, 6, 0],
  [4175, 422, -75, 23, 54],
  [4210, 460, 18, 31, -57],
  [4230, 320, 43, 9, 0],
  [4400, 380, 43, 4, 0],
  [4870, 794, 43, 6, 0, 527],
  [5450, 1410, 43, 6, 0],
  [5480, 130, 43, 8, 0],
  [5501, 390, 66, 24, 0],
  [5534, 795, -34, 19, 0],
  [5558, 459, -51, 46, 0],
  [5578, 406, -34, 24, 0],
  [5612, 795, 35, 19, 0],
  [5630, 371, 9, 9, 0],
  [5780, 209, 9, 7, 0],
  [5870, 125, 9, 9, 0, 35],
  [6160, 353, 9, 9, 0],
  [6220, 405, 63, 24, -49],
  [6280, 337, 87, 14, 0],
  [6410, 205, 87, 9.25, 0],
  [6500, 133, 87, 11, 0, 43],
  [6790, 469, 87, 11, 0],
  [6840, 355, 136, 29, -46],
  [6910, 403, 101, 12, 0],
  [7040, 194, 101, 5, 0],
  [7130, 122, 101, 6, 0, 34],
  [7420, 355, 101, 6, 0],
  [7476, 562, 30, 37, 50],
  [7540, 528, -32, 13, 0],
  [7670, 210, -32, 7, 0],
  [7760, 150, -32, 11, 0, 41],
  [8050, 542, -32, 11, 0],
  [8075, 412, 45, 17, -58],
  [8100, 375, 115, 9, -90],
  [8125, 428, 195, 12, -90],
  [8145, 321, 255, 10, -80],
  [8170, 545, 255, 12, 0],
  [8300, 195, 255, 6, 0],
  [8470, 333, 255, 9, 0, 129],
  [8750, 655, 255, 9, 0],
  [8771, 330, 232, 20, 26],
  [8790, 502, 309, 31, -48],
  [8830, 351, 384, 32, -57],
  [8850, 320, 360, 12, 0],
  [9050, 1000, 360, 4.7, 0],
  [9520, 851, 360, 7, 0, 603],
  [10420, 1510, 360, 7, 0],
  [11050, 1220, 360, 4, 0],
];

// Measure the supplied launch chord separately from the road. A cubic
// virtual centre underneath the flight carries the reference distance and
// tangent, never a magnetic surface or a force on a ship.
export function surveyMountain() {
  const source = [],
    plan = [],
    arc = [],
    head = [],
    bank = [],
    points = [];
  const p = new Vector3();
  const add = (h, u, d, a, b) => {
    const k = source.length;
    if (k) {
      const dl = u - plan[k - 1],
        azimuth = 0.5 * (a + head[k - 1]);
      p.x += dl * Math.sin(azimuth);
      p.z += dl * Math.cos(azimuth);
      p.y -= d;
    }
    points.push(p.clone());
    source.push(h);
    plan.push(u);
    head.push(a);
    bank.push(b);
    arc.push(k ? arc[k - 1] + Math.hypot(u - plan[k - 1], d) : 0);
  };
  add(0, 0, 0, 0, 0);
  let cursor = 0;
  for (let i = 1; i < survey.length; i++) {
    const [h, span, yaw, slope, roll, flight] = survey[i];
    const [prev, , az, pitch, cant] = survey[i - 1];
    const count = Math.ceil(span * 3);
    const m0 = Math.tan(degToRad(pitch)),
      m1 = Math.tan(degToRad(slope));
    const height = (t) =>
      flight * (3 - 2 * t) * t * t +
      span * t * (1 - t) * (m0 * (1 - t) - m1 * t);
    // The scissor crossing needs nearly constant radius through all
    // four quadrants. Only its entrance and exit ease into the curve.
    const scissor = prev >= 8050 && h <= 8145;
    for (let j = 1; j <= count; j++) {
      const t = j / count,
        k = t - 0.5 / count;
      const q = scissor ? t : rotationProgress(t, 0.24);
      const d = flight
        ? height(t) - height((j - 1) / count)
        : (span / count) *
          Math.tan(degToRad(lerp(pitch, slope, k * k * (3 - 2 * k))));
      add(
        lerp(prev, h, t),
        cursor + t * span,
        d,
        degToRad(lerp(az, yaw, q)),
        degToRad(lerp(cant, roll, t * t * (3 - 2 * t))),
      );
    }
    cursor += span;
  }
  const value = (xs, x) => {
    let lo = 0,
      hi = xs.length - 1;
    x = clamp(x, 0, xs[hi]);
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }
    return [lo, (x - xs[lo]) / (xs[hi] - xs[lo])];
  };
  const interpolate = (xs, ys, x) => {
    const [i, t] = value(xs, x);
    return lerp(ys[i], ys[i + 1], t);
  };
  const datum = 275 - points[source.indexOf(10420)].y;
  for (const point of points) point.y += datum;
  const length = arc.at(-1);
  const distanceAt = (h) => interpolate(source, arc, h);
  const sourceAt = (s) => interpolate(arc, source, s);
  const positionAt = (s) => {
    const [i, t] = value(arc, s);
    return points[i].clone().lerp(points[i + 1], t);
  };
  const rawPoint = (h) => positionAt(distanceAt(h));
  const cantAt = (s) => interpolate(arc, bank, s);
  const tangentAt = (s) => {
    const a = interpolate(arc, head, s);
    const incline = positionAt(s + 0.36)
      .sub(positionAt(s - 0.36))
      .normalize();
    const c = Math.sqrt(1 - incline.y * incline.y);
    return new Vector3(Math.sin(a) * c, incline.y, Math.cos(a) * c);
  };
  // The monotonic scenery spine tracks real downrange advance above the
  // folded avalanche district. Spread the fold over the remaining valley.
  const floor = distanceAt(6160),
    ceiling = distanceAt(8850);
  const z0 = positionAt(floor).z,
    z1 = positionAt(ceiling).z;
  const spineZAt = (h) => {
    const s = distanceAt(h);
    if (s < floor || s > ceiling) return positionAt(s).z;
    return lerp(z0, z1, (s - floor) / (ceiling - floor));
  };
  const sourceAtSpineZ = (z) => {
    let lo = 0,
      hi = 11050;
    for (let i = 0; i < 41; i++) {
      const m = (lo + hi) / 2;
      if (spineZAt(m) < z) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  return {
    length,
    positionAt,
    rawPoint,
    distanceAt,
    sourceAt,
    cantAt,
    tangentAt,
    spineZAt,
    sourceAtSpineZ,
  };
}
