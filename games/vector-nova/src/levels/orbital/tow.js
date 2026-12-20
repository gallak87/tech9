// Seconds since the docking shoes opened. Driven by race time, including the
// tutorial's slow-motion intervals, so hull motion and first impact agree.
export const departureTime = (time) => Math.max(0, time - 0.3);

// Close the lattice at the lap seam. More frequent crests on the fast circuit
// give the pilot several chances at the tow. Workshop retains its own spacing.
export const towRules = Object.freeze({
  origin: 210,
  speed: 175,
  spacing: 380,
  lead: 92,
  halfWidth: 5.6,
  minimumSpeed: 24,
  pull: 4,
  crestPull: 11,
  crestRadius: 132,
});
export const wavePeriod = (length) =>
  length / Math.max(1, Math.round(length / towRules.spacing));

export const wavePhase = (period, time) =>
  ((towRules.origin + time * towRules.speed) / period) % 1;

export function towAt(track, { distance, lateral, speed }) {
  if (speed < towRules.minimumSpeed) return null;
  const s = distance % track.length;
  return (
    track.tows.find(
      (lane) =>
        s >= lane.start &&
        s < lane.end &&
        Math.abs(lateral - lane.lateral) < towRules.halfWidth,
    ) ?? null
  );
}

// The blue trace carries a weak field between crests. Its brightest band
// follows the leading taper of each opening, where the pull is strongest.
export function towAcceleration(track, { distance, time }) {
  const period = wavePeriod(track.length);
  const shift = (distance - towRules.lead) / period - wavePhase(period, time);
  const delta = Math.abs(shift - Math.round(shift)) * period;
  const weight = Math.max(0, 1 - delta / towRules.crestRadius);
  return (
    towRules.pull + towRules.crestPull * weight * weight * (3 - 2 * weight)
  );
}
