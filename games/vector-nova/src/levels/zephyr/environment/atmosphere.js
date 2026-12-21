export const BELFRY = Object.freeze({ trigger: 1250, split: 5.6, impact: 7 });

export const smooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function interiorAt(track, distance) {
  const s = ((distance % track.length) + track.length) % track.length;
  return (track.interiors ?? []).reduce(
    (v, zone) =>
      Math.max(
        v,
        smooth(zone.start, zone.start + 30, s) *
          (1 - smooth(zone.end - 30, zone.end, s)),
      ),
    0,
  );
}
export function sampleTowerEvent(age) {
  const fall = smooth(0, BELFRY.impact, age);
  return {
    fall,
    tilt: fall * 1.17,
    drop: Math.pow(fall, 3) * 100,
    trail: smooth(0, BELFRY.split, age),
    split: smooth(BELFRY.split, BELFRY.impact, age),
    dust: smooth(0, 4, age) * (1 - smooth(16, 26, age)),
  };
}

// Official race distance stays at the lip throughout a jump. Only an actual
// swept airborne contact can wet the ship, and residual spray survives landing.
export function wetnessForFrame(track, distance, time) {
  const water = track.zephyrPresentation;
  if (water?.wetStart == null || time < water.wetStart) return 0;
  return (
    water.exposure *
    (1 - smooth(0.4, 5.8, time - water.wetStart)) *
    (1 - interiorAt(track, distance) * 0.65)
  );
}
