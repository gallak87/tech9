import { MathUtils, Vector3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';

export const LAP = 8500;
export const LIP = 5550;
export const RECEIVER = 5812;

// Physical metres, yaw from +Z towards driver-left. Fitted bearings
// keep the launch and receiver fixed and close the lap after projecting
// each metre onto the horizontal plane.
const headings = [
  [0, 0],
  [145, 0],
  [380, 40.3],
  [615, -20.3],
  [795, 6],
  [1115, -58.5],
  // Tighten twice around the island, then reverse into the spill.
  [1250, -61],
  [1470, -35.9],
  [1740, -1.7],
  [1980, 72.5],
  [2170, 86.8],
  [2440, 151.1],
  [2690, 209],
  [2840, 192.8],
  [3000, 224.8],
  [3270, 150.8],
  [3525, 211.92065222],
  [3700, 241.9],
  // Change direction before inversion and unwind into the flat launch.
  [3930, 324.8],
  [4180, 241],
  [4390, 274.74397856],
  [4760, 209.6],
  [4940, 228.5],
  [5300, 162.27751142],
  // The receiver stays straight through the boosted touchdown envelope.
  [6310, 162.27751142],
  [6520, 179.2],
  [6855, 52.7],
  [7070, 22.6],
  [7290, 5.3],
  [7480, 30.57621303],
  [7630, 21],
  [7920, 69.5],
  [8190, 20.9],
  [8390, 0],
  [LAP, 0],
];
const elevations = [
  [0, 0],
  [150, 0],
  [456, 17],
  [755, -34],
  [1130, -5],
  [1280, -31],
  [1450, -45],
  [1880, -201],
  [2100, -171],
  [2450, -301],
  [2570, -292],
  [2870, -360],
  [3110, -308],
  [3340, -349],
  [3600, -315],
  [3750, -329],
  [3950, -305],
  [4310, -198],
  [4540, -206],
  [4820, -110],
  [5040, -137],
  [5300, -65],
  [LIP, -65],
  [RECEIVER, -97],
  [6310, -97],
  [6560, -142],
  [7025, -6],
  [7190, -7],
  [7480, 40],
  [7770, -19],
  [8000, 21],
  [8320, 0],
  [LAP, 0],
];
const banks = [
  [0, 0],
  [145, 0],
  [288, -14],
  [380, 0],
  [512, 24],
  [615, 0],
  [702, -18],
  [795, 0],
  [959, 32],
  [1115, 0],
  [1230, -23],
  [1490, -65],
  [1660, -76],
  [1860, -18],
  [1980, 0],
  [2075, 24],
  [2170, 0],
  [2280, -22],
  [2580, -32],
  [2690, 0],
  [2770, 24],
  [2850, 0],
  [2920, -21],
  [3000, 0],
  [3130, 23],
  [3270, 0],
  [3430, -15],
  [3570, -19],
  [3800, -25],
  [3950, 0],
  [5300, 360],
  [6310, 360],
  [6410, 343],
  [6510, 360],
  [6650, 382],
  [6905, 388],
  [7180, 385],
  [7290, 360],
  [7400, 336],
  [7490, 360],
  [7570, 370],
  [7640, 360],
  [7770, 324],
  [7900, 360],
  [8020, 389],
  [8220, 369],
  [8390, 360],
  [LAP, 360],
];

function evaluate(keys, s, fn) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, x] = keys[i - 1],
    [b, y] = keys[i];
  return fn((s - a) / (b - a), x, y, b - a);
}
// Rise to steady turn rate on the first fifth, release on the last fifth.
function bearing(t, a, b) {
  const f =
    t < 0.2 ? t * t * 2.5 : t > 0.8 ? 0.8 - (1 - t) ** 2 * 2.5 : t - 0.1;
  return MathUtils.degToRad(MathUtils.lerp(a, b, f / 0.8));
}
const slope = (t, a, b, span) =>
  ((b - a) * Math.min(1, t * 5, (1 - t) * 5)) / (0.8 * span);
const roll = (t, a, b) =>
  MathUtils.degToRad(MathUtils.lerp(a, b, MathUtils.smoothstep(t, 0, 1)));

export function calderaRoute(width) {
  const points = [];
  const position = new Vector3();
  for (let s = 0; s < LAP; s++) {
    points.push({
      distance: s,
      position: position.clone(),
      roll: evaluate(banks, s, s >= 3950 && s <= 5300 ? bearing : roll),
    });
    const yaw = evaluate(headings, s + 0.5, bearing);
    const dy = evaluate(elevations, s + 0.5, slope);
    const ground = Math.sqrt(1 - dy * dy);
    position.x += Math.sin(yaw) * ground;
    position.y += dy;
    position.z += Math.cos(yaw) * ground;
  }
  if (position.length() > 0.001) throw Error('Unclosed Cindercoil route');
  points.push({ distance: LAP, position: new Vector3(), roll: 2 * Math.PI });
  return bankedCircuit({ points, length: LAP }, width, () => true);
}
