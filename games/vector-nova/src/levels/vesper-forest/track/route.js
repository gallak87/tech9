import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export const LAP = 8400;
// Headings from +Z towards the pilot's left. The two solved headings
// (crown and spill) close the river S after integrating the climb and dive.
const headings = [
  [0, 0],
  [160, 0],
  [450, 38.1071055],
  [845, -10.7939661],
  [1200, 27],
  [1850, -76.92155789],
  [2570, -195.01859508],
  [2800, -204],
  [3550, -345],
  [4000, -260.24677785],
  [5020, -260.24677785],
  [6000, -112.09533712],
  [6620, -167.09533712],
  [7070, -137.09533712],
  [7620, -65],
  [7940, -90],
  [8350, 0],
  [LAP, 0],
];
const elevations = [
  [0, 7],
  [370, 44],
  [735, 11],
  [1200, 40],
  [1800, 150],
  [2130, 126],
  [3550, 470],
  [4000, 524],
  [4200, 524],
  [4447, 472],
  [5020, 472],
  [5950, 465],
  [7050, 9],
  [7360, 6],
  [7620, 14],
  [7950, 13],
  [8200, 16],
  [LAP, 7],
];
const banks = [
  [0, 0],
  [160, 0],
  [325, -42],
  [450, 0],
  [620, 26],
  [735, 16],
  [845, 0],
  [1020, -18],
  [1200, 0],
  // Turn over under the spring, hold the ceiling across the dip, then
  // unwind in the opposite direction before the two dry channels divide.
  [1470, 32],
  [1920, 180],
  [2210, 180],
  [2710, 12],
  [2820, 28],
  [3040, 58],
  [3210, 50],
  [3400, 34],
  [3550, 0],
  [3740, -32],
  [4000, 0],
  [5020, 0],
  // A continuous left-hand corkscrew over the crown. Retain the winding
  // angle through the pullout so the last quarter never reverses direction.
  [5930, -360],
  [6000, -360],
  [6290, -323],
  [6420, -329],
  [6620, -360],
  [6840, -381],
  [7070, -371],
  [7280, -370],
  [7460, -379],
  [7620, -360],
  [7790, -344],
  [7940, -360],
  [8150, -386],
  [8350, -360],
  [LAP, -360],
];

// Near-constant turn rate through each apex, with progressively eased entry
// and release. Stations are metres of ribbon, including the gap guide.
function evaluate(keys, s, fn) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, x] = keys[i - 1],
    [b, y] = keys[i];
  return fn((s - a) / (b - a), x, y, b - a);
}
function bearing(t, a, b) {
  const f =
    t < 0.2 ? t * t * 2.5 : t > 0.8 ? 0.8 - (1 - t) ** 2 * 2.5 : t - 0.1;
  return MathUtils.degToRad(MathUtils.lerp(a, b, f / 0.8));
}
const slope = (t, a, b, span) => ((b - a) * 6 * t * (1 - t)) / span;
const roll = (t, a, b) =>
  MathUtils.degToRad(MathUtils.lerp(a, b, MathUtils.smoothstep(t, 0, 1)));

export function vesperRoute() {
  const points = [new Vector3(0, 7, 0)];
  for (let i = 0; i < LAP; i++) {
    const yaw = evaluate(headings, i + 0.5, bearing);
    const dy = evaluate(elevations, i + 0.5, slope);
    const ground = Math.sqrt(1 - dy * dy);
    points.push(
      points[i]
        .clone()
        .add(new Vector3(Math.sin(yaw) * ground, dy, Math.cos(yaw) * ground)),
    );
  }
  if (points.pop().distanceTo(points[0]) > 0.001)
    throw Error('Unclosed Vesper route');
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
    // Ease into a steady roll rate through the big moves. Smoothstep
    // would concentrate the entire crest rotation near the middle.
    const twist = (s >= 1470 && s <= 2710) || (s >= 5020 && s <= 5930);
    const winding = evaluate(banks, s, twist ? bearing : roll);
    const bank = Math.atan2(Math.sin(winding), Math.cos(winding));
    const right = new Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .applyAxisAngle(tangent, bank);
    const up = tangent.clone().cross(right);
    const quaternion = new Quaternion().setFromRotationMatrix(
      basis.makeBasis(right, up, tangent),
    );
    return {
      position,
      tangent,
      right,
      up,
      quaternion,
      bank,
      roll: winding,
      curvature: tangents[next].clone().sub(tangents[i]).dot(right),
    };
  };
}
