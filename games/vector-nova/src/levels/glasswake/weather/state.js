import { MathUtils } from 'three';
const clamp = (v) => Math.max(0, Math.min(1, v));
/** Absolute presentation phase: seeking, reset and replay need no weather history.
 * Sheltered chambers keep the same grip and hazard state as the clear exterior.
 */
export function sampleGlasswakeWeather(track, state = {}, settings = {}) {
  const time = Math.max(0, Number(state.time ?? 0));
  const s =
    (((state.distance ?? 0) % track.length) + track.length) % track.length;
  const { smoothstep } = MathUtils;
  const window = (a, b, c, d) =>
    smoothstep(s, a, b) * (1 - smoothstep(s, c, d));
  const cave = window(2600, 2820, 3450, 3720);
  const exposure =
    (1 - cave) *
    (0.075 +
      0.925 *
        Math.max(
          window(270, 520, 850, 1110),
          window(4750, 5100, 5460, 5660),
          window(6950, 7270, 7700, 8200),
        ));
  const gust = clamp(
    0.62 + Math.sin(time * 0.41) * 0.23 + Math.sin(time * 0.93 + 1.3) * 0.12,
  );
  const storm = exposure * (0.5 + gust * 0.5);
  const motion = settings.reducedMotion ? 0 : time;
  return {
    time: motion,
    exposure,
    cave,
    gust,
    storm,
    windX: -7.2 - gust * 6,
    windZ: 2.1 + gust * 3,
    sheltered: cave > 0.75,
  };
}
