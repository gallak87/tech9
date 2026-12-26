import { MathUtils, Vector3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';

export const LAP = 10800;
export const WIDTH = 52;
export const ROSE = { lip: 2200, deck: 2405, end: 2940 };
export const CHOIR = { lip: 7250, deck: 7594, end: 8300 };

// Metres along the ribbon. The two flight bearings close the lap after
// integrating the grades. Positive bearings turn towards pilot-left.
const roseYaw = -151.68842184548816;
const choirYaw = 136.13254447183434;
const bearings = [
  [0, 0],
  [140, 0],
  [590, -76],
  [1040, -18],
  [1600, -159],
  [1970, roseYaw],
  [ROSE.end, roseYaw],
  [3510, roseYaw + 102],
  [3990, -120],
  [4430, -69],
  [4650, -91],
  [5140, 5],
  [5400, -19],
  [5840, 75],
  [6060, 56],
  [6590, choirYaw + 50],
  [6980, choirYaw],
  [CHOIR.end, choirYaw],
  [8910, 40],
  [9340, 113],
  [9750, 22],
  [10050, 68],
  [10450, -30],
  [10705, 0],
  [LAP, 0],
];
// Metres of climb and fall are part of arc length. Keep each release and
// receiver level. The unsupported guides only locate flight stations.
const heights = [
  [0, 0],
  [145, 0],
  [520, 64],
  [1020, -202],
  [1590, 62],
  [1800, 22],
  [1990, 40],
  [ROSE.lip + 3, 40],
  [ROSE.deck - 3, 0],
  [ROSE.end, 0],
  // Clear the vault and skim the basin upside down before dropping away.
  [3590, 192],
  [3790, 192],
  [4650, -340],
  // Each of the first two Petals gives height back on the crossover.
  [5150, -118],
  [5400, -151],
  [5870, 70],
  [6100, 42],
  [6670, 378],
  [CHOIR.lip + 3, 378],
  [CHOIR.deck - 3, 266],
  [CHOIR.end, 266],
  [8970, -50],
  [9390, 70],
  [9930, -128],
  [10590, 0],
  [LAP, 0],
];
const banks = [
  [0, 0],
  [140, 0],
  [405, 43],
  [780, -47],
  [940, -39],
  [1250, 49],
  [1450, 25],
  [1740, -21],
  [1970, 0],
  [ROSE.end, 0],
  [3180, -86],
  [3290, -90],
  // Continue through the inversion instead of reversing the roll.
  [3590, -180],
  [3930, -180],
  [4200, -214],
  [4640, -350],
  [4840, -392],
  [5240, -343],
  [5520, -414],
  [5920, -344],
  [6400, -398],
  [6760, -337],
  [6960, -360],
  [CHOIR.end, -360],
  [8650, -314],
  [8840, -263],
  [9230, -386],
  [9550, -318],
  [9900, -411],
  [10220, -295],
  [10590, -380],
  [10710, -360],
  [LAP, -360],
];

// Ease pitch rather than height to keep a finite pullout radius even at
// speed. Each ramp sweeps an arc, with a constant grade between the two.
// Integrating sin(pitch) fixes the ramp length from the required rise.
function altitude(s) {
  let i = 1;
  while (heights[i][0] < s) i++;
  const [a, from] = heights[i - 1],
    [b, to] = heights[i];
  if (from === to) return from;
  if ((s > ROSE.lip && s < ROSE.deck) || (s > CHOIR.lip && s < CHOIR.deck))
    return interpolate(heights, s);
  const length = b - a;
  const mean = Math.abs(to - from) / length;
  const angle = mean * 1.82;
  const peak = Math.sin(angle);
  const arcMean = (1 - Math.cos(angle)) / angle;
  const ramp = (length * (peak - mean)) / (2 * (peak - arcMean));
  const x = Math.min(s - a, b - s);
  const radius = ramp / angle;
  const rise =
    x < ramp
      ? radius * (1 - Math.cos(x / radius))
      : radius * (1 - Math.cos(angle)) + peak * (x - ramp);
  const delta = Math.sign(to - from) * rise;
  return s - a < b - s ? from + delta : to - delta;
}

function interpolate(keys, s, turning = false) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [u, x] = keys[i - 1],
    [v, y] = keys[i];
  const t = (s - u) / (v - u);
  // Ease in and out of a constant-radius core over the outer fifths.
  const f = turning
    ? t < 0.2
      ? t * t * 3.125
      : t > 0.8
        ? 1 - (1 - t) ** 2 * 3.125
        : (t - 0.1) / 0.8
    : MathUtils.smoothstep(t, 0, 1);
  return MathUtils.lerp(x, y, f);
}

export function roofRoute() {
  const points = [];
  const position = new Vector3();
  for (let s = 0; s < LAP; s++) {
    points.push({
      distance: s,
      position: position.clone(),
      roll: MathUtils.degToRad(interpolate(banks, s)),
    });
    const yaw = MathUtils.degToRad(interpolate(bearings, s + 0.5, true));
    const y = altitude(s + 1);
    const dx = Math.sqrt(1 - (y - position.y) ** 2);
    position.x += Math.sin(yaw) * dx;
    position.y = y;
    position.z += Math.cos(yaw) * dx;
  }
  if (position.length() > 0.001) throw Error('Unclosed Zephyr route');
  // The final metre must interpolate to the same winding as its neighbours.
  points.push({
    ...points[0],
    roll: MathUtils.degToRad(banks.at(-1)[1]),
    distance: LAP,
  });
  const supported = (s) =>
    s <= ROSE.lip || (s >= ROSE.deck && s <= CHOIR.lip) || s >= CHOIR.deck;
  return {
    ...bankedCircuit({ points, length: LAP }, WIDTH, supported),
    supported,
  };
}
