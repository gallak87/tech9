import { createFlightModel } from '../../physics/flight.js';
export const WORLDSPIRE_RULES = Object.freeze({
  gravity: 26,
  timeout: 9,
  missBelow: 90,
  missBeyond: 65,
  missLateral: 85,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const model = createFlightModel(WORLDSPIRE_RULES);
const rootCorkscrewPace = Object.freeze({
  speed: 95,
  approach: 300,
  brakingFraction: 0.45,
});

export function createWorldspireRuntime(context) {
  const runtime = model.createRuntime(context, {
    id: 'worldspire-sprint-flight',
    version: 2,
    rulesId:
      'worldspire-v5:' +
      JSON.stringify({
        geometry: context.track.geometryVersion,
        pace: context.track.pace,
        jumps: context.track.jumps,
        rules: model.rules,
      }),
    groundOptions: () => ({ pace: context.track.pace, supportHeight: 0.04 }),
    supportHeight: 0.04,
    testLaunch: Boolean(context.playtest),
    forgivingContacts: true,
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    scenarios: Object.fromEntries(
      Object.entries(context.track.scenarios).map(([id, state]) => [
        id,
        { label: id.replaceAll('-', ' '), state: { ...state } },
      ]),
    ),
  });
  const root = context.track.inversions.find(
    (inversion) => inversion.id === 'root',
  );
  return {
    ...runtime,
    aiRulesId: `worldspire-root-pace-v1:${JSON.stringify(rootCorkscrewPace)}`,
    aiHazardPlan({ distance }, { braking }) {
      // Let rivals brake before the roll. A fast pack fighting the coping
      // through this bend can force repeated whole-hull contact searches.
      const { speed, approach, brakingFraction } = rootCorkscrewPace;
      if (distance < root.start - approach || distance > root.end) return;
      const remaining = Math.max(0, root.start - distance);
      return {
        speedLimit: Math.sqrt(
          speed ** 2 + 2 * braking * brakingFraction * remaining,
        ),
      };
    },
  };
}
