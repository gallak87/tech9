import { MathUtils } from 'three';

// This is a show cue, not a hazard. The leading edge follows progress on
// Rootfall so a boosted pass, a seek and a replay see the same overtaking
// point. Water keeps moving over that edge on the ambient clock.
export const spill = {
  bow: 5410,
  release: 5510,
  impact: 7120,
  source: [1135, 404, 270],
  pool: [935, 0, -173],
};
const { clamp, smoothstep } = MathUtils;
export function spillPhase(station) {
  const elapsed = clamp(
    (station - spill.release) / (spill.impact - spill.release),
    0,
    1,
  );
  const front = elapsed + 0.3 * elapsed * (1 - elapsed);
  const recede = 1 - smoothstep(station, spill.impact + 185, 8190);
  return {
    bend: smoothstep(station, spill.bow, spill.release + 190) * recede,
    front,
    flow: smoothstep(front, 0, 0.15) * recede,
    splash: smoothstep(station, spill.impact, spill.impact + 80) * recede,
  };
}

export function spillPoint(t) {
  // The first metres accelerate off the lip. The broadening curtain
  // approaches terminal speed as it breaks into spray.
  const bow = 4 * t * (1 - t);
  return [
    MathUtils.lerp(spill.source[0], spill.pool[0], t) + 112 * bow,
    MathUtils.lerp(
      spill.source[1],
      spill.pool[1],
      t * (1 - 0.7 * Math.exp(-8 * t) * (1 - t)),
    ),
    MathUtils.lerp(spill.source[2], spill.pool[2], t) + 42 * bow,
  ];
}
