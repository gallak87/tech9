import { Vector3, MathUtils, Matrix4, Quaternion } from 'three';

const { lerp, smoothstep, degToRad, euclideanModulo } = MathUtils;
// Keys are one-metre integration steps, then converted to surveyed arc
// length including the sideways flight segments before publication.
const end = 12550;
const heights = [
  [0, 0.0],
  [120, 0.0],
  [322, 112.0],
  [630, 198.0],
  [1030, -5.0],
  [1540, 185.0],
  [1920, 185.0],
  [2195, 146.0],
  [2620, 146.0],
  [3210, 325.0],
  [3580, 207.0],
  [4350, 545.0],
  [4750, 490.0],
  [5540, -155.0],
  [6100, -245.0],
  [6420, -335.0],
  [7040, -40.0],
  [7300, -95.0],
  [7820, 190.0],
  [7970, 190.0],
  [8430, 86.0],
  [9280, 86.0],
  [9820, -128.0],
  [10480, -55.0],
  [10820, -50.0],
  [11200, 112.0],
  [11600, -40.0],
  [11850, -10.0],
  [12050, 55.0],
  [12440, 0.0],
  [end, 0.0],
];
// Azimuth in plan. The paired jumps are translated sideways in their own
// launch axes, so a fast flight can travel further along the same receiver.
const bearings = [
  [0, -22.0],
  [120, -22.0],
  [505, 53.0],
  [950, -46.7841317],
  [1450, 36.8633289],
  [1770, 17.4701449],
  [2495, 17.4701449],
  [3010, 99.4399327],
  [3510, 56.2411091],
  [3990, 132.2011117],
  [4310, 85.6918716],
  [4700, 155.0019882],
  [5160, 177.9688891],
  [5620, 209.7837029],
  [6100, 257.310812],
  [6470, 321.6951979],
  [6880, 242.9089426],
  [7360, 279.1783234],
  [7780, 204.4879943],
  [8910, 204.4879943],
  [9540, 257.7970938],
  [10300, 480.2785767],
  [10700, 553.7082197],
  [11150, 517.619571],
  [11550, 443.6149285],
  [12000, 307.9267009],
  [12450, 338.0],
  [end, 338.0],
];
const rolls = [
  [0, 0],
  [120, 0],
  [300, 30],
  [435, 14],
  [520, 0],
  [685, -41],
  [850, -41],
  [1000, 0],
  [1220, 48],
  [1315, 48],
  [1510, -18],
  [1690, 0],
  [2495, 0],
  [2690, 37],
  [2880, 37],
  [3050, -24],
  [3360, -39],
  [3530, 0],
  [3760, 54],
  [3890, 42],
  [4090, -32],
  [4170, -32],
  [4310, 0],
  [4490, 36],
  [4900, 180],
  [5560, 180],
  [5940, 335],
  [6100, 360],
  [6280, 398],
  [6420, 390],
  [6620, 310],
  [6750, 310],
  [6990, 383],
  [7180, 390],
  [7400, 350],
  [7570, 324],
  [7760, 360],
  [8910, 360],
  [9190, 393],
  [9400, 384],
  [9590, 401],
  [9830, 465],
  [9960, 448],
  [10250, 410],
  [10510, 398],
  [10700, 360],
  [10940, 321],
  [11200, 345],
  [11420, 295],
  [11550, 316],
  [11780, 302],
  [11900, 315],
  [12140, 382],
  [12280, 378],
  [12450, 360],
  [end, 360],
];
const gaps = [
  {
    id: 'lensward-leap',
    label: 'Lensward',
    lip: 1920,
    edge: 2195,
    runout: 2655,
    gap: 265,
    drop: 39,
    shift: 32,
    pull: -19.5,
  },
  {
    id: 'knot-leap',
    label: 'The Far Image',
    lip: 7970,
    edge: 8430,
    runout: 9130,
    gap: 440,
    drop: 104,
    shift: -82,
    pull: 18.25,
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
  if (s >= 4750 && s <= 5540) {
    // Two eased pitch transitions around a constant 68-degree fall.
    const t = Math.min(1, (s - 4750) / diveRamp, (5540 - s) / diveRamp);
    return -Math.sin(degToRad(68) * smooth(t));
  }
  const i = heights.findIndex(([key]) => key >= s);
  const [a, u] = heights[i - 1],
    [b, v] = heights[i],
    t = (s - a) / (b - a);
  return ((v - u) * 6 * t * (1 - t)) / (b - a);
}
const peak = Math.sin(degToRad(68));
// Account for the vertical travel on the two eased ramps when solving
// the duration of the constant-grade segment for the 645 m middle drop.
let average = 0;
for (let i = 0; i < 1000; i++)
  average += Math.sin(degToRad(68) * smooth((i + 0.5) / 1000)) / 1000;
const diveRamp = (790 * peak - 645) / (2 * (peak - average));

export function umbraRoute(width) {
  const points = [new Vector3()],
    arc = [0];
  for (let i = 0; i < end; i++) {
    const s = i + 0.5,
      a = degToRad(axis(bearings, s, sweep));
    const dy = grade(s);
    const jump = gaps.find((j) => s > j.lip && s < j.edge);
    const t = jump ? (s - jump.lip) / (jump.edge - jump.lip) : 0;
    const along = jump
      ? jump.gap / (jump.edge - jump.lip)
      : Math.sqrt(1 - dy * dy);
    const side = jump
      ? (jump.shift * 6 * t * (1 - t)) / (jump.edge - jump.lip)
      : 0;
    points.push(
      points[i]
        .clone()
        .add(
          new Vector3(
            along * Math.sin(a) + side * Math.cos(a),
            dy,
            side * Math.sin(a) - along * Math.cos(a),
          ),
        ),
    );
  }
  // Remove sub-millimetre integration residual on the opening climb.
  const closure = points[end].clone();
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
  const jumps = gaps.map(
    ({ id, label, lip, edge, runout, gap, drop, pull }, i) => ({
      id,
      label,
      takeoff: arc[lip],
      landingStart: arc[edge],
      landingEnd: arc[runout],
      recovery: arc[runout - 12],
      halfWidth: width / 2,
      targetSpeed: i ? 210 : 202,
      launchAlignment: i ? 205 : 180,
      recoveryDelay: 1.5,
      pitch: 0,
      drop,
      gap,
      curved: true,
      airAcceleration: frame(arc[lip] - 1)
        .right.multiplyScalar(pull)
        .setY(0)
        .toArray(),
      turn: -Math.sign(pull),
    }),
  );
  return {
    length,
    jumps,
    at: (key) => arc[key],
    sample: (s) => frame(s),
    sampleSurface: (s, lateral = 0) => frame(s, lateral),
  };
}
