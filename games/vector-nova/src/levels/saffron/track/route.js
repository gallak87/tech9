import { MathUtils, Vector3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';

export const LAP = 11600;
export const NECK = 3800;
export const ATLAS = 4065;
export const SPINE = 5620;
export const SACRUM = 5780;

// Compass and bank angles in degrees. The two flight bearings close the
// lap after integrating the grades. Positive yaw turns towards pilot-left.
const neckYaw = 112.08294799677657;
const vistaYaw = 253.12912964809368;
const headings = [
  [0, 0],
  [140, 0],
  [536, -60],
  [1080, 22],
  [1560, -40],
  [2230, 86],
  [2670, neckYaw - 56],
  [3330, neckYaw + 13],
  [3550, neckYaw],
  [4630, neckYaw],
  [5010, neckYaw + 52],
  [5318, neckYaw + 1],
  [6170, neckYaw + 1],
  [6860, vistaYaw + 6],
  [7350, vistaYaw - 8],
  [7960, vistaYaw + 11],
  [8480, vistaYaw + 58],
  [8920, vistaYaw + 9],
  [9470, 181],
  [10020, 296],
  [10490, 230],
  [10840, 319],
  [11200, 387],
  [11500, 360],
  [11600, 360],
];
// Heights in physical metres. A third value carries a grade across a
// station, keeping the eye and jaw on one continuous descending line.
const heights = [
  [0, 0],
  [135, 0],
  [524, 123],
  [1080, -128],
  [1550, 42, 0.12],
  [2110, 365],
  [2690, 70, -0.44],
  [3140, -76, -0.26],
  [3615, -164],
  [3800, -164],
  [4065, -242],
  [4630, -242],
  [5020, -108],
  [5400, -222],
  [5620, -222],
  [5780, -254],
  [6160, -254],
  [6870, -16],
  [7510, -72],
  [7950, -47, 0.15],
  [8320, 91, 0.64],
  [8630, 323, 0.8],
  [8930, 467],
  [9390, 254, -0.24],
  [10080, -63],
  [10460, 48],
  [11065, -146],
  [11525, 0],
  [11600, 0],
];
// Roll into each windward face before its apex. On the last climb
// stay inverted through the change of direction and unwind over the ridge.
const rolls = [
  [0, 0],
  [140, 0],
  [360, 42],
  [485, 37],
  [860, -61],
  [960, -56],
  [1340, 59],
  [1460, 40],
  [1850, -64],
  [2100, -97],
  [2480, 28],
  [2670, 16],
  [3095, -94],
  [3160, -94],
  [3440, 16],
  [3580, 0],
  [4620, 0],
  [4860, -43],
  [5148, 44],
  [5318, 0],
  [6160, 0],
  [6540, -93],
  [6670, -58],
  // Level the sightline over the moving dune as the right edge drops.
  [6940, 5],
  [7110, -8],
  [7350, -5],
  [7760, -17],
  [8020, -8],
  [8500, -180],
  [8575, -180],
  [9050, -329],
  [9250, -317],
  [9710, -422],
  [9870, -407],
  [10210, -304],
  [10650, -386],
  [10850, -385],
  [11080, -411],
  [11395, -315],
  [11540, -360],
  [11600, -360],
];

function profile(keys, s, bearing = false) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, from, entry = 0] = keys[i - 1];
  const [b, to, exit = 0] = keys[i];
  const t = (s - a) / (b - a);
  // The central 60% of each plan bend has constant yaw rate.
  if (bearing) {
    const u =
      (t < 0.2 ? 2.5 * t * t : t > 0.8 ? 0.8 - 2.5 * (1 - t) ** 2 : t - 0.1) /
      0.8;
    return from + (to - from) * u;
  }
  // Cubic Hermite heights and banks share derivatives at every key.
  return (
    from +
    (to - from) * t * t * (3 - 2 * t) +
    (b - a) * t * (1 - t) * ((1 - t) * entry - t * exit)
  );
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
  // Unwrap the lap seam so the last metre does not add an extra turn.
  points.push({ ...points[0], distance: LAP, roll: -Math.PI * 2 });
  const supported = (s) =>
    s <= NECK || (s >= ATLAS && s <= SPINE) || s >= SACRUM;
  return {
    ...bankedCircuit({ points, length: LAP }, width, supported),
    supported,
  };
}
