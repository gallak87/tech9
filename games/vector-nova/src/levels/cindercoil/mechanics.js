import { headingExtents } from '../../physics/hull.js';

// All cues and consequences sample the same fixed simulation clock.
export const CINDERCOIL_RULES = Object.freeze({
  version: 4,
  halfDeck: 23,
  approachMark: 390,
  breaths: 3,
  surgePeriod: 13,
  warningDuration: 3,
  activeDuration: 4.8,
  hazardSeverity: 0.75,
  reserveDrain: 18,
  exposedBoundary: -1,
  // Intake at 27.6 s, launch window from 29.8–32.2 s in the trial.
  ventPeriod: 9.2,
  ventWarning: 2.2,
  ventActive: 2.4,
  baseLift: 20.4,
  ventImpulse: 8,
  fullLiftSpeed: 200,
});
const wrap = (value, length) => ((value % length) + length) % length;
const smooth = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
export const warningStation = (zone) =>
  zone.end - CINDERCOIL_RULES.approachMark;
export const ventStation = (zone, i) =>
  zone.start + ((zone.end - zone.start) * (i + 0.5)) / CINDERCOIL_RULES.breaths;
export const breathInterval =
  CINDERCOIL_RULES.warningDuration / CINDERCOIL_RULES.breaths;

export function sampleSpill(zone, distance) {
  const t = Math.max(
    0,
    Math.min(1, (distance - zone.start) / (zone.end - zone.start)),
  );
  // The channel narrows as it accelerates, then fans out at the lip.
  const edge = CINDERCOIL_RULES.halfDeck + 1;
  return {
    center:
      zone.side *
      (edge * (2 * t - 1) +
        0.45 * Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI)),
    halfWidth:
      (zone.halfWidth ?? 8.8) +
      0.65 * Math.cos(t * Math.PI * 2) * Math.sin(t * Math.PI) ** 2 +
      Math.sin(t * Math.PI * 13) * 0.12,
  };
}
export function sampleSurge(time, zone = {}) {
  if (zone.kind === 'spill')
    return {
      phase: 0,
      warning: false,
      breaths: 0,
      active: true,
      coverage: 1,
      boundary: null,
      nextChange: null,
    };
  const phase = wrap(
    time + (zone.phaseOffset ?? 0),
    CINDERCOIL_RULES.surgePeriod,
  );
  const {
    halfDeck,
    exposedBoundary,
    warningDuration,
    activeDuration,
    surgePeriod,
  } = CINDERCOIL_RULES;
  const elapsed = phase - warningDuration;
  const active = elapsed >= 0 && elapsed < activeDuration;
  const coverage = active
    ? smooth(elapsed / 0.45) * smooth((activeDuration - elapsed) / 0.7)
    : 0;
  return {
    phase,
    warning: elapsed < 0,
    breaths: elapsed < 0 ? 1 + Math.floor(phase / breathInterval) : 0,
    active,
    coverage,
    boundary: halfDeck - (halfDeck - exposedBoundary) * coverage,
    nextChange:
      elapsed < 0
        ? -elapsed
        : active
          ? activeDuration - elapsed
          : surgePeriod - phase,
  };
}
export function sampleCindercoilEvent(time) {
  const phase = wrap(time, CINDERCOIL_RULES.ventPeriod);
  const ventElapsed = phase - CINDERCOIL_RULES.ventWarning;
  const vent =
    ventElapsed >= 0 && ventElapsed < CINDERCOIL_RULES.ventActive
      ? smooth(ventElapsed / 0.4) *
        smooth((CINDERCOIL_RULES.ventActive - ventElapsed) / 0.5)
      : 0;
  // Every lap/session repeats from its clock; inspection and pause freeze it.
  const rupturePhase = wrap(time, 29);
  const rupture =
    smooth((rupturePhase - 5) / 3) * (1 - smooth((rupturePhase - 24) / 5));
  return {
    rupture,
    vent,
    ventWarning: phase < CINDERCOIL_RULES.ventWarning,
    ventPhase: phase,
  };
}
// Above racing cruise the hull crosses the updraft faster. Taper the
// launch kick at overspeed to keep boosted flights over the flat shelf.
export function ventLift(time, speed) {
  const { baseLift, ventImpulse, fullLiftSpeed } = CINDERCOIL_RULES;
  const exposure = fullLiftSpeed / Math.max(fullLiftSpeed, speed);
  const lift = baseLift + sampleCindercoilEvent(time).vent * ventImpulse;
  return lift * exposure ** 2;
}
export function surgeAt(track, state) {
  const distance = wrap(state.distance, track.length);
  for (const zone of track.surgeZones ?? []) {
    if (distance < zone.start - 1e-7 || distance > zone.end + 1e-7) continue;
    const sample = sampleSurge(state.time, zone);
    const hull = headingExtents(state.heading).lateral;
    if (zone.kind === 'spill') {
      const flow = sampleSpill(zone, distance);
      return {
        zone,
        ...sample,
        ...flow,
        contact: Math.abs(state.lateral - flow.center) < flow.halfWidth + hull,
      };
    }
    const overlap = zone.side * state.lateral + hull - sample.boundary;
    return {
      zone,
      ...sample,
      contact: sample.coverage > 0 && overlap > 0,
    };
  }
  return null;
}
