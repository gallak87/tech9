import { MathUtils } from 'three';

const tau = 2 * Math.PI;
// Stagger the pickup point, return phase and orbit of each load. The sign
// of its lift selects the funnel. The final twelve fill the gaps on lap two.
// Material, fraction of zone half-length, phase, signed lift, orbit angle.
const loads = [
  ['hay', -0.79, 0.349, 23, 1],
  ['roof', -0.757, 0.932, 42, 1.3],
  ['timber', -0.723, 0.639, 28, 0.8],
  ['roof', -0.657, 0.96, 34.5, 4.4],
  ['hay', -0.624, 0.289, -42, 2.3],
  ['timber', -0.557, 0.525, -43, 3.2],
  ['hay', -0.524, 0.045, -40, 2.6],
  ['roof', -0.457, 0.987, -19, 5.8],
  ['timber', -0.424, 0.333, -34, 4.4],
  ['roof', -0.357, 0.39, 42, 3.4],
  ['hay', -0.324, 0.162, 30, 4.8],
  ['roof', -0.257, 0.364, -21, 0.3],
  ['timber', -0.224, 0.77, -26, 3.8],
  ['roof', -0.157, 0.833, -38, 0.5],
  ['hay', -0.124, 0.192, 40, 3],
  ['timber', 0.144, 0.626, -24, 0.9],
  ['hay', 0.177, 0.069, 16, 4],
  ['roof', 0.244, 0.256, -19, 2.7],
  ['timber', 0.277, 0.944, -40, 5.7],
  ['roof', 0.344, 0.272, 36, 5.6],
  ['hay', 0.377, 0.725, -43, 4.8],
  ['roof', 0.444, 0.21, -43, 0.7],
  ['timber', 0.473, 0.848, -29.25, 5.1],
  ['roof', 0.555, 0.909, -21, 0.6],
  ['hay', 0.577, 0.607, -33, 5.7],
  ['timber', 0.644, 0.239, 21, 0.3],
  ['hay', 0.677, 0.018, 41, 5.4],
  ['roof', 0.743, 0.469, -42, 5.9],
  ['timber', 0.777, 0.146, -34, 0.9],
  ['roof', 0.81, 0.799, 43.5, 0.4],
  ['hay', -0.69, 0.641, -35, 2.9],
  ['timber', -0.59, 0.052, -30, 1],
  ['timber', -0.49, 0.439, 33, 0.6],
  ['roof', -0.39, 0.668, 43, 2.7],
  ['hay', -0.291, 0.701, 17, 3.9],
  ['timber', -0.191, 0.129, 20, 3.9],
  ['timber', 0.211, 0.551, -16, 5.5],
  ['roof', 0.311, 0.592, 40, 4.5],
  ['hay', 0.41, 0.43, -28, 4.5],
  ['timber', 0.51, 0.564, 23, 0.2],
  ['timber', 0.61, 0.889, 34, 5.9],
  ['roof', 0.71, 0.753, 25, 0.4],
].map(Object.freeze);

export const DEBRIS_RULES = Object.freeze({
  period: 14.4,
  swayPeriod: 7.2,
  firstPair: 10,
  latePair: 9.2,
  firstWaveCount: 30,
  halfExtents: Object.freeze({
    hay: Object.freeze([2.9, 2.5]),
    roof: Object.freeze([3.8, 2.3]),
    timber: Object.freeze([4.2, 0.7]),
  }),
  loads: Object.freeze(loads),
});

export function spillwayLane(time, lap) {
  return (
    (lap > 1 ? -8.6 : 8.6) +
    0.5 * Math.sin((tau * time) / DEBRIS_RULES.swayPeriod)
  );
}

export function sampleDebris(zone, time, lap) {
  const late = lap > 1;
  const lane = spillwayLane(time, lap);
  const side = late ? -1 : 1;
  const radius = late ? DEBRIS_RULES.latePair : DEBRIS_RULES.firstPair;
  const pieces = [];
  const count = late ? loads.length : DEBRIS_RULES.firstWaveCount;
  for (let id = 0; id < count; id++) {
    const [kind, offset, phase, rise, angle] = loads[id];
    const [halfWidth, halfLength] = DEBRIS_RULES.halfExtents[kind];
    const a = tau * (time / DEBRIS_RULES.period - phase);
    // One half-orbit sweeps the deck from rail to rail. The other draws the
    // load into one of the two columns, then casts it back along the bend.
    const travel = Math.sin(a);
    const x = side * 19.16 * (0.82 + 0.18 * travel ** 2) * travel;
    // The outer loads have 3.6 seconds to cover just over 300 m. Ease both
    // ends of the return so they reach the funnel without a jump in speed.
    const pull = Math.max(0, -Math.cos(a)) ** 2;
    const spin = Math.sign(rise);
    const core = lane + spin * radius;
    const swirl = spin * 4 * a + angle;
    const lateral = MathUtils.lerp(x, core + 3.5 * Math.sin(swirl), pull);
    const distance =
      zone.distance +
      MathUtils.lerp(
        offset * zone.halfLength + 5 * travel,
        3.5 * Math.cos(swirl),
        pull * (0.75 + 0.25 * pull),
      );
    const bounce = Math.abs(Math.sin(6 * a + id));
    // Lift first, then accelerate back along the road above passing ships.
    const lift = Math.abs(rise) * pull * (2 - pull);
    const gap = Math.abs(lateral - lane);
    // A second updraft arches the crossing loads over the gap between the
    // funnels. Their bottoms pass above a ship before the wings can overlap.
    const clearance =
      5.8 * (1 - MathUtils.smoothstep(gap, 0, (halfWidth + 4.12) * 1.45));
    pieces.push({
      id,
      kind,
      distance,
      lateral,
      halfWidth,
      halfLength,
      height:
        0.12 +
        lift +
        clearance * (1 - pull) +
        bounce * (kind === 'hay' ? 0.38 : 0.74),
      roll: kind === 'hay' ? -lateral / halfWidth : 0.32 * Math.sin(2 * a + id),
      yaw: 0.16 * Math.cos(3 * a + id) + pull * 0.6 * Math.sin(swirl),
      pitch: kind === 'roof' ? side * 8 * a + id : 0,
    });
  }
  return pieces;
}
