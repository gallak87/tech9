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

export function createWorldspireRuntime(context) {
  const runoutPace = { ...context.track.pace, aerodynamicDragScale: 1 };
  return model.createRuntime(context, {
    id: 'worldspire-sprint-flight',
    version: 3,
    rulesId:
      'worldspire-hollow-v1:' +
      JSON.stringify({
        geometry: context.track.geometryVersion,
        pace: context.track.pace,
        runoutPace,
        jumps: context.track.jumps,
        rules: model.rules,
      }),
    groundOptions: ({ state }) => ({
      pace:
        state.distance >= context.track.finishDistance
          ? runoutPace
          : context.track.pace,
      supportHeight: 0.04,
    }),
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
}
