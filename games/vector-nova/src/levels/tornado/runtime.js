import { createFlightModel } from '../../physics/flight.js';

// Match the long downhill transfers. Keep the launch straight and the
// entire airborne arc out of the pressure field, including emergency hops.
const flight = createFlightModel({
  gravity: 26,
  timeout: 8,
  missBelow: 70,
  missBeyond: 45,
  missLateral: 85,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});

export function createTornadoRuntime(context) {
  const { track } = context;
  return flight.createRuntime(context, {
    id: 'tornado-alley-flight',
    version: 1,
    rulesId:
      'tornado-wind-v1:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        rules: flight.rules,
        jumps: track.jumps,
        gusts: track.gusts,
      }),
    groundOptions: ({ state }) => ({
      pace: track.pace,
      surface: {
        lateralAcceleration: track.windAt(state.distance, state.time),
      },
    }),
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    supportHeight: 0.04,
    forgivingContacts: true,
  });
}
