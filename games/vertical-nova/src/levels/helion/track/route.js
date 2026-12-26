import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export const LAP = 11800;
export const WIDTH = 56;
export const RIM = [3720, 5060];
export const VAULTS = [
  ['radiator', 1710, 1895, 2320, 2250],
  ['prominence', 8580, 8854, 9420, 9360],
];

// Integrated metre steps. Bearings specify the horizontal axis of the deck
// even at the pole. After the half loop, forward travels against the bearing.
const headings = [
  [0, 0],
  [140, 0],
  [510, 33.53820786],
  [870, 68.64853161],
  [1340, -33.84492795],
  [1500, -19.84492795],
  [2320, -19.84492795],
  [2910, 102.68863436],
  [3300, 28.87007307],
  [3720, 120.51093555],
  [4390, 60.51093555],
  [5060, 0.51093555],
  [5460, -65.76560702],
  [6060, 56.31992991],
  [6600, -70.385557],
  [7140, -150.98003726],
  [7430, -91.81151623],
  [7990, 50.4466646],
  [8360, 38.47321763],
  [9420, 38.47321763],
  [10020, 130.08322258],
  [10570, 10.44799679],
  [11040, 98.10338027],
  [11460, 166.21605514],
  [11680, 180],
  [LAP, 180],
];
const heights = [
  [0, 0],
  [145, 0],
  [500, 100],
  [980, -130],
  [1500, 95],
  [1715, 95],
  [1890, 63],
  [2320, 63],
  [2900, 353],
  [3290, 233],
  [3720, 400],
  [5060, 400 - 2680 / Math.PI],
  [5490, -560],
  [6050, -381],
  [6500, -488],
  [7100, -165],
  [7430, -222],
  [8070, 188],
  [8360, 254],
  [8585, 254],
  [8849, 198],
  [9420, 198],
  [10055, -152],
  [10580, 103],
  [11040, -127],
  [11462, 78],
  [11695, 0],
  [LAP, 0],
];
// Cant around the pitch-following axis. The last half turn puts the ship
// upright through the shutter roots. Opposite shoulders trade height first.
const cant = [
  [0, 0],
  [145, 0],
  [390, -36],
  [585, -20],
  [800, -58],
  [1130, 57],
  [1220, 49],
  [1420, -14],
  [1500, 0],
  [2320, 0],
  [2590, -71],
  [2740, -48],
  [3090, 52],
  [3490, -55],
  [3700, 0],
  [4000, 32],
  [4250, 19],
  [4520, -24],
  [4750, -39],
  [5030, 0],
  [5240, 39],
  [5480, 0],
  [5680, -31],
  [5860, -16],
  [6000, 0],
  [6300, 46],
  [6550, 15],
  [6860, 48],
  [7130, 77],
  [7350, 77],
  [7660, 123],
  [7960, 191],
  [8160, 166],
  [8360, 180],
  [9420, 180],
  [9770, 240],
  [9910, 219],
  [10240, 116],
  [10390, 132],
  [10750, 235],
  [10930, 217],
  [11140, 193],
  [11350, 247],
  [11570, 163],
  [11685, 180],
  [LAP, 180],
];
function span(keys, s) {
  let j = 1;
  while (keys[j][0] < s) j++;
  const [a, from] = keys[j - 1],
    [b, to] = keys[j];
  return { a, b, from, to, t: (s - a) / (b - a) };
}
function yaw(s) {
  const { from, to, t } = span(headings, s);
  const u =
    t < 0.2
      ? 3.125 * t * t
      : t > 0.8
        ? 1 - 3.125 * (1 - t) ** 2
        : (t - 0.1) / 0.8;
  const { a, t: v } = span(heights, s);
  // Supported detours peel right under the flight, then return tangent
  // to the receiving deck. Keep the last five metres of each lip level.
  const hook =
    a === 1715 || a === 8585 ? -7 * Math.sin(2 * Math.PI * v) ** 3 : 0;
  return MathUtils.degToRad(MathUtils.lerp(from, to, u) + hook);
}
function advance(s) {
  const { a, b, from, to, t } = span(heights, s);
  const bearing = yaw(s);
  const grade = (to - from) / (b - a);
  // Ease into constant pitch through the steepest part of the exit climb.
  const dy =
    a === RIM[0]
      ? -Math.sin(Math.PI * t)
      : a === 7430
        ? (grade * (1 - Math.cos(Math.PI * Math.min(1, 4 * t, 4 * (1 - t))))) /
          1.5
        : 6 * t * (1 - t) * grade;
  const horizontal = Math.sqrt(1 - dy * dy) * (s > 4390 ? -1 : 1);
  return new Vector3(
    horizontal * Math.sin(bearing),
    dy,
    horizontal * Math.cos(bearing),
  );
}

export function helionRoute() {
  const points = [new Vector3()];
  for (let i = 0; i < LAP; i++)
    points.push(points[i].clone().add(advance(i + 0.5)));
  if (points[LAP].length() > 0.001) throw Error('Unclosed sunshield course');
  points[LAP].set(0, 0, 0);
  const steps = points.map((_, i) =>
    points[(i + 1) % LAP]
      .clone()
      .sub(points[(i + LAP - 1) % LAP])
      .normalize(),
  );
  const axes = steps.map((tangent, i) => {
    const angle = yaw(i);
    const { from, to, t } = span(cant, i);
    const axis = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
    return axis
      .addScaledVector(tangent, -axis.dot(tangent))
      .normalize()
      .applyAxisAngle(
        tangent,
        MathUtils.degToRad(
          MathUtils.lerp(from, to, MathUtils.smoothstep(t, 0, 1)),
        ),
      );
  });
  const rates = axes.map((_, i) =>
    axes[(i + 1) % LAP]
      .clone()
      .sub(axes[(i + LAP - 1) % LAP])
      .multiplyScalar(0.5),
  );
  const matrix = new Matrix4();
  const wrap = (s) =>
    s >= 0 && s < LAP ? s : MathUtils.euclideanModulo(s, LAP);
  const gapAt = (s) => VAULTS.some(([, start, end]) => s > start && s < end);
  function frame(distance, lateral) {
    const s = wrap(distance),
      i = Math.floor(s),
      t = s - i;
    const position = points[i].clone().lerp(points[i + 1], t);
    const tangent = steps[i]
      .clone()
      .lerp(steps[i + 1], t)
      .normalize();
    const right = axes[i].clone().lerp(axes[i + 1], t);
    right.addScaledVector(tangent, -right.dot(tangent)).normalize();
    const derivative = rates[i].clone().lerp(rates[i + 1], t);
    derivative.addScaledVector(right, -derivative.dot(right));
    if (lateral) {
      position.addScaledVector(right, lateral);
      tangent.addScaledVector(derivative, lateral);
    }
    const longitudinalMetric = tangent.length();
    tangent.normalize();
    const up = tangent.clone().cross(right);
    const bank = Math.atan2(right.y, up.y);
    const value = {
      position,
      tangent,
      right,
      up,
      bank,
      roll: bank,
      quaternion: new Quaternion().setFromRotationMatrix(
        matrix.makeBasis(right, up, tangent),
      ),
      curvature: -tangent.dot(derivative) / longitudinalMetric,
    };
    if (lateral === undefined) return value;
    return {
      ...value,
      longitudinalMetric,
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      bounds: {
        min: -WIDTH / 2,
        max: gapAt(s) ? 0 : WIDTH / 2,
        minDerivative: 0,
        maxDerivative: 0,
      },
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
    };
  }
  return {
    sample: (s) => frame(s),
    // There is no sheet on the flight side. A hull crossing the lip must
    // reach the optional launch solver before any right-only bounds apply.
    sampleSurface: (s, lateral = 0) =>
      lateral > 0 && gapAt(wrap(s)) ? null : frame(s, lateral),
    wrap,
  };
}
