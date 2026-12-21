import { MathUtils, Vector3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';

export const LAP = 11600;
export const NECK = 3800;
export const ATLAS = 4065;
export const SPINE = 5620;
export const SACRUM = 5780;

// Physical metres. The two fractional bearings close the plan after integrating
// the jaw descent and both gaps. Positive yaw is left from the pilot's seat.
const headings = [
  [0, 0],
  [140, 0],
  [540, -32],
  [1070, 23],
  [1580, -18],
  [2270, 85],
  [2670, 64],
  [3330, 130.570046652],
  [3580, 119.570046652],
  [4760, 119.570046652],
  [5040, 154.570046652],
  [5320, 123.570046652],
  [6300, 123.570046652],
  [6920, 259.326784877],
  [7380, 250.326784877],
  [8170, 272.326784877],
  [8950, 259.326784877],
  [9420, 191],
  [10040, 298],
  [10490, 262],
  [10840, 319],
  [11200, 387],
  [11480, 360],
  [11600, 360],
];
const heights = [
  [0, 0],
  [150, 0],
  [540, 24],
  [1060, 67],
  [1560, 52],
  [2120, 180],
  [2740, 74],
  [3050, 30],
  [3660, -30],
  [3800, -30],
  [4065, -108],
  [4760, -108],
  [5040, -82],
  [5400, -108],
  [5620, -108],
  [5780, -140],
  [6300, -140],
  [6800, -93],
  [7460, -71],
  [8210, -84],
  [8950, -46],
  [9440, 27],
  [9950, -5],
  [10500, 54],
  [11150, 24],
  [11490, 0],
  [11600, 0],
];
const rolls = [
  [0, 0],
  [140, 0],
  [350, 25],
  [540, 0],
  [790, -32],
  [1070, 0],
  [1320, 37],
  [1580, 0],
  [1875, -48],
  [2010, -48],
  [2270, 0],
  [2470, 18],
  [2670, 0],
  [2940, -36],
  [3100, -72],
  [3150, -72],
  [3390, 12],
  [3580, 0],
  [4760, 0],
  [4920, -39],
  [5040, 0],
  [5180, 42],
  [5320, 0],
  [6300, 0],
  [6500, -58],
  [6660, -47],
  [6920, 0],
  [7140, 7],
  [7380, 0],
  [7770, -12],
  [8170, 0],
  [8560, 10],
  [8950, 0],
  [9170, 34],
  [9420, 0],
  [9730, -52],
  [10040, 0],
  [10270, 27],
  [10490, 0],
  [10690, -38],
  [10840, -18],
  [11030, -55],
  [11200, 0],
  [11335, 22],
  [11480, 0],
  [11600, 0],
];

function profile(keys, s, bearing = false) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, from] = keys[i - 1];
  const [b, to] = keys[i];
  const t = (s - a) / (b - a);
  // Linear middle of the bend keeps its peak steering load predictable.
  const u = bearing
    ? (t < 0.2 ? 2.5 * t * t : t > 0.8 ? 0.8 - 2.5 * (1 - t) ** 2 : t - 0.1) /
      0.8
    : MathUtils.smoothstep(t, 0, 1);
  return MathUtils.lerp(from, to, u);
}

export function saffronRoute(width) {
  const points = [];
  const position = new Vector3();
  for (let s = 0; s < LAP; s++) {
    points.push({
      distance: s,
      position: position.clone(),
      roll: MathUtils.degToRad(profile(rolls, s)),
    });
    const yaw = MathUtils.degToRad(profile(headings, s + 0.5, true));
    const dy = profile(heights, s + 1) - position.y;
    const horizontal = Math.sqrt(1 - dy * dy);
    position.x += Math.sin(yaw) * horizontal;
    position.y += dy;
    position.z += Math.cos(yaw) * horizontal;
  }
  if (position.length() > 0.001) throw Error('Unclosed Saffron route');
  points.push({ ...points[0], distance: LAP });
  const supported = (s) =>
    s <= NECK || (s >= ATLAS && s <= SPINE) || s >= SACRUM;
  return {
    ...bankedCircuit({ points, length: LAP }, width, supported),
    supported,
  };
}
