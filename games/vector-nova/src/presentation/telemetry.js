// The chase HUD and the 3D instrument face use the same scale. Keep the
// numeric speed independent of the needle stop for catapults and descents.
export const SPEED_SWEEP = 270;
export const SPEED_TICKS = Array.from({ length: 17 }, (_, index) => ({
  progress: index / 16,
  major: index % 4 === 0,
}));
export const speedProgress = (kmh) => Math.min(1, Math.max(0, kmh / 800));
export const LOW_RESERVE = 25;
