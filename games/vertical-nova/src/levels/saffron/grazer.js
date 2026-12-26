// One simulation epoch per approach, never scrubbed by braking or reversing.
// Reserve a little room for a burst of thrust after crossing the trigger.
export const GRAZER_DURATION = 11;
export const GRAZER_DIVE_END = 8;
export const GRAZER_SPEED = 103;
// The travelling ridge starts on the wall, before the rider levels out.
// The last plates must slip below the dune before the right rail rises.
export const grazerTrigger = (track) => track.landmarks.vistaStart - 250;
export const grazerRate = (speed) =>
  Math.max(0.9, Math.min(1.65, (speed + 22) / 218));
export function grazerAge(grazer, time) {
  return grazer?.startedAt == null
    ? -1
    : Math.max(0, time - grazer.startedAt) * (grazer.rate ?? 1);
}
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The same four instants control the CPU surface tests, animated mesh and sound.
export const GRAZER_TIMES = Object.freeze([1.2, 2.6, 4, 7.1]);
const [rise, skim, dive, submerged] = GRAZER_TIMES;
export function grazerExposure(age, z = 0, speed = GRAZER_SPEED) {
  const localAge = age - Math.max(0, -z) / speed;
  return smooth(rise, skim, localAge) * (1 - smooth(dive, submerged, localAge));
}

export function sampleBurrower(age = -1) {
  const active = age >= 0 && age < GRAZER_DURATION;
  const breach = active ? grazerExposure(age) : 0;
  return {
    age,
    traveling: Math.max(0, Math.min(1, age / GRAZER_DIVE_END)),
    breach,
    phase: !active
      ? 'dormant'
      : age < rise
        ? 'moving-ridge'
        : age < skim
          ? 'breaching'
          : age < dive
            ? 'grazing'
            : age < GRAZER_DIVE_END
              ? 'diving'
              : 'settling',
    intensity: active ? Math.max(0.15, breach) : 0,
  };
}
