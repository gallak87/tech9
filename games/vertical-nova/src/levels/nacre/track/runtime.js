import { createFlightModel } from '../../../physics/flight.js';

export const NACRE_FLIGHT_RULES = Object.freeze({
  curvedContact: false,
  gravity: 26,
  hover: 0.72,
  halfWidth: 2.25,
  halfLength: 3.5,
  airAcceleration: 4,
  airYaw: 0.22,
  headingTolerance: 0.44,
  rollTolerance: 0.6,
  pitchTolerance: 0.7,
  recoveryDelay: 1.5,
  timeout: 6,
  step: 1 / 120,
  landingSettleDuration: 0.16,
  landingBounce: 0.06,
  edgeOverlap: 0.5,
  edgeInset: 0.3,
  edgeSpeedRetention: 0.95,
  edgeEnergyCost: 2,
  railHeight: { 'storm-leap': 5.15, 'abyss-crossing': 8.25 },
});
const R = NACRE_FLIGHT_RULES;

// Preserve Nacre's approved contact solver. New expansion rules opt into
// refined curved contact through the shared model defaults.
const model = createFlightModel(NACRE_FLIGHT_RULES);
export const sweptNacreRail = model.sweptRail;
export const sweptNacreLanding = model.sweptLanding;

export function createNacreRuntime({
  track,
  settings = {},
  collisionWorld = null,
  dynamics = null,
  playtest = null,
}) {
  if (track.id !== 'nacre-tempest-1-shape')
    throw new Error('Nacre flight requires its exact authored track.');
  const scenarioLabels = {};
  for (let i = 1; i <= track.jumps.length; i += 1) {
    scenarioLabels[`jump${i}-approach`] =
      `Jump ${i} · short approach · W + Shift`;
    scenarioLabels[`jump${i}-success`] = `Jump ${i} · aligned at 645 km/h`;
    scenarioLabels[`jump${i}-short`] = `Jump ${i} · slow launch at 270 km/h`;
    scenarioLabels[`jump${i}-lateral`] = `Jump ${i} · 15° sideways at 645 km/h`;
    scenarioLabels[`jump${i}-long`] = `Jump ${i} · full boost at 904 km/h`;
    scenarioLabels[`jump${i}-cruise70`] = `Jump ${i} · 70% cruise at 452 km/h`;
    scenarioLabels[`jump${i}-boost70`] = `Jump ${i} · 70% boost at 633 km/h`;
  }
  const scenarios = Object.fromEntries(
    Object.entries(track.scenarios).map(([name, state]) => [
      name,
      {
        label: scenarioLabels[name] ?? name.replaceAll('-', ' '),
        state: { ...state },
      },
    ]),
  );
  for (const [index] of track.jumps.entries())
    for (const side of [-1, 1]) {
      const name = `jump${index + 1}-edge-${side < 0 ? 'right' : 'left'}`;
      scenarios[name] = {
        label: `Jump ${index + 1} · ${side < 0 ? 'right' : 'left'} rail catch`,
        state: {
          ...track.scenarios[`jump${index + 1}-long`],
          lateral: side * (track.width / 2 - 4.1),
          // Aim for about 2.6 m of outward travel on either flight.
          heading: side * (index === 0 ? 0.006 : 0.0044),
        },
      };
    }
  // Native launches inherit world velocity. A turned nose alone would
  // still travel straight when placing a ship one tick before release.
  if (dynamics)
    for (const [name, { state }] of Object.entries(scenarios))
      if (name.startsWith('jump') && state.heading)
        state.lateralSpeed = state.speed * Math.sin(state.heading);
  return model.createRuntime(
    { track, settings, collisionWorld, dynamics, playtest },
    {
      testLaunch: Boolean(playtest),
      forgivingContacts: Boolean(collisionWorld),
      supportHeight: 0.105,
      id: 'nacre-flight',
      version: 6,
      rulesId: `nacre-jumps-v6:${JSON.stringify({
        track: track.id,
        geometry: track.geometryVersion,
        pace: track.pace,
        rules: R,
        jumps: track.jumps,
      })}`,
      groundOptions: () => ({ pace: track.pace }),
      edgeSource: 'nacre-edge-catch',
      scenarios,
    },
  );
}
