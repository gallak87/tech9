import { createFlightModel } from '../physics/flight.js';

const flight = createFlightModel();

// Standard static transfers use the course's own launch geometry and pace.
// The flight adapter adds the actual collision and dynamics versions to this key.
export function createCircuitTransfer(context) {
  const { track, playtest, collisionWorld } = context;
  return flight.createRuntime(context, {
    id: `${track.id}-flight`,
    version: 1,
    rulesId: JSON.stringify({
      geometry: track.geometryVersion,
      pace: track.pace,
      jumps: track.jumps,
      rules: flight.rules,
    }),
    groundOptions: () => ({ pace: track.pace }),
    testLaunch: Boolean(playtest),
    forgivingContacts: Boolean(collisionWorld),
  });
}
