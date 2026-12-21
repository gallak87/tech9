import { MathUtils, Vector3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';

export const LAP = 10800;
export const WIDTH = 52;
export const ROSE = { lip: 2200, deck: 2405, end: 2940 };
export const CHOIR = { lip: 7250, deck: 7594, end: 8300 };

// Metres along the ribbon. The two flight bearings close the lap after
// integrating the grades. Positive bearings turn towards pilot-left.
const roseYaw = -134.48210515936455;
const choirYaw = 127.23285970558408;
const bearings = [
  [0, 0],
  [140, 0],
  [605, -78],
  [930, -32],
  [1500, -158],
  [2000, roseYaw],
  [ROSE.end, roseYaw],
  [3540, roseYaw + 102],
  [4120, -140],
  [4650, -90],
  [5140, 8],
  [5350, -18],
  [5840, 85],
  [6050, 62],
  [6550, choirYaw + 34],
  [6980, choirYaw],
  [CHOIR.end, choirYaw],
  [8880, 64],
  [9280, 112],
  [9660, 24],
  [10015, 68],
  [10450, -30],
  [10705, 0],
  [LAP, 0],
];
// Level release and receiving planes; the gap is a guide for stations only.
const heights = [
  [0, 0],
  [570, 0],
  [960, -64],
  [1510, 23],
  [2040, 40],
  [ROSE.lip + 3, 40],
  [ROSE.deck - 3, 0],
  [ROSE.end, 0],
  [3500, 18],
  [4650, -200],
  [6550, 300],
  [CHOIR.lip + 3, 300],
  [CHOIR.deck - 3, 188],
  [8310, 188],
  [8920, 89],
  [9300, 120],
  [10000, -18],
  [10500, 0],
  [LAP, 0],
];
const banks = [
  [0, 0],
  [140, 0],
  [335, 32],
  [470, 32],
  [610, 0],
  [770, -27],
  [930, 0],
  [1170, 56],
  [1280, 56],
  [1510, 0],
  [1720, -19],
  [1970, 0],
  [2940, 0],
  [3170, -84],
  [3330, -84],
  [3570, 0],
  [3800, 48],
  [3920, 48],
  [4130, 0],
  [4390, -34],
  [4650, -17],
  [4880, -54],
  [4975, -54],
  [5240, 16],
  [5510, -60],
  [5640, -60],
  [5945, 21],
  [6210, -58],
  [6320, -58],
  [6550, 0],
  [6730, 23],
  [6960, 0],
  [8300, 0],
  [8570, 39],
  [8720, 39],
  [9070, -24],
  [9480, 53],
  [9820, -32],
  [10235, 54],
  [10575, -18],
  [10710, 0],
  [LAP, 0],
];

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
    const y = interpolate(heights, s + 1);
    const dx = Math.sqrt(1 - (y - position.y) ** 2);
    position.x += Math.sin(yaw) * dx;
    position.y = y;
    position.z += Math.cos(yaw) * dx;
  }
  if (position.length() > 0.001) throw Error('Unclosed Zephyr route');
  points.push({ ...points[0], distance: LAP });
  const supported = (s) =>
    s <= ROSE.lip || (s >= ROSE.deck && s <= CHOIR.lip) || s >= CHOIR.deck;
  return {
    ...bankedCircuit({ points, length: LAP }, WIDTH, supported),
    supported,
  };
}
