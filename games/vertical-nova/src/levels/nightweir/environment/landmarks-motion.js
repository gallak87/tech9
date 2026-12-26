import { POWER } from '../stations.js';

// Integrate a constant acceleration at departure and its inverse at the
// far platform. Both the train and the overhead pass sound use this axis.
export function trainOffset(distance, reduced = false) {
  if (reduced) return 0;
  const t = Math.min(4100, Math.max(0, distance - POWER.train));
  const ramp = 860;
  const departure = Math.min(t, ramp);
  const braking = Math.max(0, t - (4100 - ramp));
  const run = (departure * departure - braking * braking) / (2 * ramp);
  return -298 + 0.184 * (run + t - departure);
}

export const FERRY_STATION = POWER.ferry + 1370;

// Hull centre, relative to the straight receiving quay. The hull stays outside the race corridor.
export function ferryOffset(distance, reduced = false) {
  if (reduced) return -205;
  const t = Math.min(1, Math.max(0, (distance - POWER.ferry) / 2300));
  return -205 + 59 * t * t * (3 - 2 * t);
}
