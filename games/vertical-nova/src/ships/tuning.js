export const TUNING_KEYS = Object.freeze([
  'power',
  'grip',
  'boost',
  'airbrake',
  'air',
]);
export const TUNING_LIMIT = 3;

// Signed percentages are shared by the Garage and both driving controllers.
// The centre notch is the earned build, including any fleet upgrades.
function percent(value, step) {
  if (!Number.isInteger(value) || !value) return 0;
  return Math.max(-TUNING_LIMIT, Math.min(TUNING_LIMIT, value)) * step;
}

export function tuningDeltas(tuning) {
  return {
    thrust: percent(tuning?.power, -2),
    speed: percent(tuning?.power, 1),
    grip: percent(tuning?.grip, -3),
    turn: percent(tuning?.grip, 2),
    intensity: percent(tuning?.boost, -6),
    duration: percent(tuning?.boost, 3),
    airbrake: percent(tuning?.airbrake, 5),
    air: percent(tuning?.air, 6),
  };
}

export function tunedHandling(base, tuning) {
  if (!tuning || !TUNING_KEYS.some((key) => tuning[key])) return base;
  const delta = tuningDeltas(tuning);
  const speed = 1 + delta.speed / 100;
  const thrust = base.thrust * (1 + delta.thrust / 100);
  // Airborne boost uses the difference between the two thrust values.
  // Keep that kick independent of the power split and leave reserve at 100.
  const kick = (base.boostThrust - base.thrust) * (1 + delta.intensity / 100);
  return {
    ...base,
    thrust,
    cruiseSpeed: base.cruiseSpeed * speed,
    boostSpeed: base.boostSpeed * speed,
    grip: base.grip * (1 + delta.grip / 100),
    turn: base.turn * (1 + delta.turn / 100),
    boostThrust: thrust + kick,
    boostDrain: base.boostDrain / (1 + delta.duration / 100),
    airbrakeResponse: 1 + delta.airbrake / 100,
    airControl: 1 + delta.air / 100,
  };
}
