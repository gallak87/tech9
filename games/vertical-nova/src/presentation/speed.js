// Absolute speed across all ships and courses. This is a presentation range,
// independent of the physics targets and the course-adjusted speedometer.
export const SPEED_CUE_MAX_KMH = 1300;
const maxSpeed = SPEED_CUE_MAX_KMH / 3.6;

// Speed and onset are in m/s. A steeper start keeps the launch perceptible,
// with half the linear slope still available at the top of a fast descent.
export function speedCue(speed, onset = 0) {
  if (!Number.isFinite(speed) || speed <= onset) return 0;
  if (speed >= maxSpeed) return 1;
  const t = (speed - onset) / (maxSpeed - onset);
  return (2 * t) / (1 + t);
}
