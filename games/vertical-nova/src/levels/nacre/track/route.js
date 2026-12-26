import { MathUtils, Vector3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';

export const LAP = 8600;
export const STORM_LIP = 2200;
export const STORM_DECK = 2390;
export const CALDERA_LIP = 6700;
export const CALDERA_DECK = 6940;

// Metres of ribbon, heading in degrees towards driver-left. The Storm Leap
// and Divided Sea bearings close the two axes after integrating the grades.
const headings = [
  [0, 0],
  [135, 0],
  [440, 34],
  [1000, -34],
  [1240, -8],
  [1850, -26.67939082],
  [2940, -26.67939082],
  [3800, -146.50327897],
  [4140, -113.50327897],
  [4520, -192.50327897],
  [4860, -164],
  [5400, -164],
  [5780, -248],
  [6460, -210],
  [7580, -210],
  [7970, -298],
  [8180, -282],
  [8520, -360],
  [LAP, -360],
];
// Each leap has 40 m level at release and a long flat receiving shelf.
// The unsupported part only guides the track sampler between the two.
const elevations = [
  [0, 28],
  [160, 28],
  [435, 18],
  [1020, 72],
  [1370, 104],
  [1730, 132],
  [STORM_LIP - 40, 84],
  [STORM_LIP, 84],
  [STORM_DECK, 40],
  [2940, 40],
  [3800, -130],
  [4140, -148],
  [4470, -117],
  [4860, -160],
  [5400, -160],
  [6460, 132],
  [CALDERA_LIP - 40, 96],
  [CALDERA_LIP, 96],
  [CALDERA_DECK, 24],
  [7580, 24],
  [8040, 54],
  [8390, 28],
  [LAP, 28],
];
const banks = [
  [0, 0],
  [135, 0],
  [295, -19],
  [440, 0],
  [625, 32],
  [800, 32],
  [1000, 0],
  [1120, -21],
  [1240, 0],
  // Dip the right shoulder to frame the sea surge and the first breath.
  [1430, 38],
  [1590, 38],
  [1850, 0],
  [2940, 0],
  // Hold the tilt across the whole intersection with the water. The
  // inside shoulder goes under first and emerges last on the climb.
  [3160, 76],
  [3410, 76],
  [3630, 32],
  [3800, 0],
  [3980, -32],
  [4140, 0],
  [4330, 46],
  [4520, 0],
  [4680, -24],
  [4860, 0],
  [5400, 0],
  [5590, 43],
  [5780, 0],
  [5910, -58],
  [6110, -58],
  [6460, 0],
  [7580, 0],
  [7760, 39],
  [7970, 0],
  [8075, -17],
  [8180, 0],
  [8340, 30],
  [8520, 0],
  [LAP, 0],
];

function evaluate(keys, s, fn) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, x] = keys[i - 1],
    [b, y] = keys[i];
  return fn((s - a) / (b - a), x, y);
}
function bearing(t, a, b) {
  const f =
    t < 0.2 ? t * t * 2.5 : t > 0.8 ? 0.8 - (1 - t) ** 2 * 2.5 : t - 0.1;
  return MathUtils.degToRad(MathUtils.lerp(a, b, f / 0.8));
}
const elevation = (t, a, b) =>
  MathUtils.lerp(a, b, MathUtils.smoothstep(t, 0, 1));
const roll = (t, a, b) =>
  MathUtils.degToRad(MathUtils.lerp(a, b, MathUtils.smoothstep(t, 0, 1)));

export function nacreRoute(width) {
  const points = [];
  const position = new Vector3(0, elevations[0][1], 0);
  const surfaceCrossings = [];
  for (let s = 0; s < LAP; s++) {
    points.push({
      distance: s,
      position: position.clone(),
      roll: evaluate(banks, s, roll),
    });
    const yaw = evaluate(headings, s + 0.5, bearing);
    const dy = evaluate(elevations, s + 1, elevation) - position.y;
    if (position.y * (position.y + dy) < 0)
      surfaceCrossings.push(s - position.y / dy);
    const ground = Math.sqrt(1 - dy * dy);
    position.x += Math.sin(yaw) * ground;
    position.y += dy;
    position.z += Math.cos(yaw) * ground;
  }
  if (position.distanceTo(points[0].position) > 0.001)
    throw Error('Unclosed Nacre route');
  points.push({ ...points[0], distance: LAP });
  const supported = (s) =>
    s <= STORM_LIP ||
    (s >= STORM_DECK && s <= CALDERA_LIP) ||
    s >= CALDERA_DECK;
  return {
    ...bankedCircuit({ points, length: LAP }, width, supported),
    supported,
    surfaceCrossings,
  };
}
