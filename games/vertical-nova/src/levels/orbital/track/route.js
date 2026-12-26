import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export const LAP = 8880;
// Bearing from +Z towards driver left. Each short gap has a level catch,
// then a descending S that rejoins the original climb or docking turn.
// Symmetric heading changes bring each descent back onto its runway axis.
const compass = [
  [0, 0],
  [225, 0],
  [940, 113],
  [1300, 56],
  [1820, 93],
  [2460, 213],
  [3200, 348.856665],
  [4000, 348.856665],
  [4210, 364.824672],
  [4630, 332.888658],
  [4840, 348.856665],
  [5700, 178],
  [6120, 201.907179],
  [6920, 201.907179],
  [7125, 218.090789],
  [7535, 185.723569],
  [7740, 201.907179],
  [8220, 103],
  [8780, 0],
  [LAP, 0],
];
const elevations = [
  [0, 0],
  [250, 0],
  [820, 140],
  [1300, 200],
  [1820, -160],
  [2000, -143],
  [2500, 32],
  [3200, 342],
  [3400, 342],
  [3600, 304],
  [4105, 304],
  [4735, 37],
  [4840, 37],
  [5660, 296],
  [5970, 240],
  [6220, 310],
  [6300, 310],
  [6516, 266],
  [7025, 266],
  [7635, 0],
  [7740, 0],
  [8270, -123],
  [8760, 0],
  [LAP, 0],
];
const banks = [
  [0, 0],
  [225, 0],
  [520, -26],
  [790, -26],
  [955, 0],
  [1110, 20],
  [1180, 20],
  [1330, 0],
  [1760, 0],
  [2020, -31],
  [2310, -31],
  [2470, -15],
  [2790, -45],
  [2960, -45],
  [3200, 0],
  [4000, 0],
  [4100, -8],
  [4350, 10],
  [4490, 10],
  [4740, -8],
  [4840, 0],
  [5050, 36],
  [5230, 98],
  [5370, 98],
  [5660, 0],
  [5840, -21],
  [5950, -21],
  [6120, 0],
  [6920, 0],
  [7020, -8],
  [7260, 10],
  [7400, 10],
  [7640, -8],
  [7740, 0],
  [7920, 36],
  [8090, 36],
  [8220, 19],
  [8410, 33],
  [8570, 33],
  [8780, 0],
  [LAP, 0],
];

function ease(t) {
  const e = 0.22;
  return (
    (t < e
      ? (t * t) / (2 * e)
      : t > 1 - e
        ? 1 - e - (1 - t) ** 2 / (2 * e)
        : t - e / 2) /
    (1 - e)
  );
}
function interpolate(keys, s, easing) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, x] = keys[i - 1],
    [b, y] = keys[i];
  return easing((s - a) / (b - a), x, y, b - a);
}
const bankAt = (s) =>
  interpolate(banks, s, (t, x, y) =>
    MathUtils.degToRad(MathUtils.lerp(x, y, MathUtils.smoothstep(t, 0, 1))),
  );
function grade(s) {
  // Ease the pitch itself through the 360 m plunge. This keeps the radius
  // through the knees finite as the sightline swings down towards the ocean.
  if (s >= 1300 && s <= 1820) {
    const t = Math.min(1, Math.min(s - 1300, 1820 - s) / 174.027);
    return -Math.sin(MathUtils.degToRad(76) * ease(t));
  }
  return interpolate(
    elevations,
    s,
    (t, x, y, span) => (6 * t * (1 - t) * (y - x)) / span,
  );
}
export function orbitalRoute() {
  // Integrate unit steps in physical metres, including the two unsupported
  // guide curves. Only the solver determines the actual path in free flight.
  const points = [new Vector3()];
  for (let i = 0; i < LAP; i++) {
    const s = i + 0.5,
      dy = grade(s),
      flat = Math.sqrt(1 - dy * dy);
    const yaw = interpolate(compass, s, (t, x, y) =>
      MathUtils.degToRad(MathUtils.lerp(x, y, ease(t))),
    );
    points.push(
      points[i]
        .clone()
        .add(new Vector3(Math.sin(yaw) * flat, dy, Math.cos(yaw) * flat)),
    );
  }
  const residual = points.pop();
  for (let i = 0; i < LAP; i++)
    points[i].addScaledVector(residual, -MathUtils.smoothstep(i, 300, 800));
  const tangents = points.map((_, i) =>
    points[(i + 1) % LAP]
      .clone()
      .sub(points[(i + LAP - 1) % LAP])
      .normalize(),
  );
  const basis = new Matrix4();
  return function sample(distance) {
    const s = MathUtils.euclideanModulo(distance, LAP),
      i = Math.floor(s),
      next = (i + 1) % LAP;
    const position = points[i].clone().lerp(points[next], s - i);
    const tangent = tangents[i]
      .clone()
      .lerp(tangents[next], s - i)
      .normalize();
    const bank = bankAt(s);
    const right = new Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .applyAxisAngle(tangent, bank);
    const up = tangent.clone().cross(right);
    const quaternion = new Quaternion().setFromRotationMatrix(
      basis.makeBasis(right, up, tangent),
    );
    const curvature = tangents[next].clone().sub(tangents[i]).dot(right);
    return {
      position,
      tangent,
      right,
      up,
      quaternion,
      curvature,
      bank,
      roll: bank,
    };
  };
}
