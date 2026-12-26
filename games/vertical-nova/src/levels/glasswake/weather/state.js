import { MathUtils } from 'three';
const clamp = (v) => Math.max(0, Math.min(1, v));

const cometClimate = {
  shelters: [[2600, 2820, 3450, 3720]],
  storms: [
    [270, 520, 850, 1110],
    [4750, 5100, 5460, 5660],
    [6950, 7270, 7700, 8200],
  ],
};

// Each window gives the start, full strength, fade and end in route metres.
function envelope(s, windows) {
  let peak = 0;
  for (const [a, b, c, d] of windows) {
    const strength =
      MathUtils.smoothstep(s, a, b) * (1 - MathUtils.smoothstep(s, c, d));
    peak = Math.max(peak, strength);
  }
  return peak;
}

/** Absolute presentation phase: seeking, reset and replay need no weather history.
 * Sheltered chambers keep the same grip and hazard state as the clear exterior.
 */
export function sampleGlasswakeWeather(
  track,
  state = {},
  settings = {},
  climate = cometClimate,
) {
  const time = Math.max(0, Number(state.time ?? 0));
  const s =
    (((state.distance ?? 0) % track.length) + track.length) % track.length;
  const cave = envelope(s, climate.shelters);
  const exposure = (1 - cave) * (0.075 + 0.925 * envelope(s, climate.storms));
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
