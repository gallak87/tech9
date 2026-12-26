// The chase HUD and the 3D instrument face use the same scale. Keep the
// numeric speed independent of the needle stop for catapults and descents.
export const SPEED_SWEEP = 270;
export const SPEED_TICKS = Array.from({ length: 17 }, (_, index) => ({
  progress: index / 16,
  major: index % 4 === 0,
}));
export function speedProgress(kmh, boostSpeed) {
  // The race supplies the upgraded, course-adjusted boost speed in m/s.
  // Leave room for descents and round the dial up to a whole 100 km/h.
  const limit = Math.ceil((boostSpeed * 3.6 * 1.25) / 100) * 100;
  return Math.min(1, Math.max(0, kmh / limit));
}
export const LOW_RESERVE = 25;
