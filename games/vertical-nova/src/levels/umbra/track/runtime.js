import { createFlightModel } from '../../../physics/flight.js';
import { tidalResponse, airborneGravity } from './forces.js';

export const UMBRA_RULES_ID = 'umbra-tides-flight-v3-width48-assist-0.3';
export const umbraFlight = createFlightModel({
  gravity: 26,
  timeout: 7,
  missBelow: 65,
  missBeyond: 70,
  missLateral: 180,
});

export function createUmbraRuntime(context) {
  if (context.track.id !== 'umbra-fold-v1')
    throw new Error('Umbra Fold runtime requires its authored route.');
  const runtime = umbraFlight.createRuntime(context, {
    testLaunch: Boolean(context.playtest),
    forgivingContacts: Boolean(context.collisionWorld),
    supportHeight: 0.067,
    id: 'umbra-tidal-flight',
    version: 3,
    rulesId: `${UMBRA_RULES_ID}:${JSON.stringify({
      route: context.track.geometryVersion,
      rules: umbraFlight.rules,
      pace: context.track.pace,
      center: context.track.accretionCenter,
      jumps: context.track.jumps,
      tides: context.track.tidalZones,
    })}`,
    groundOptions: ({ state, track }) => {
      const force = tidalResponse(track, state.distance, state.lateral);
      return {
        pace: track.pace,
        surface: {
          forwardAcceleration: force.forwardAcceleration,
          lateralAcceleration: force.lateralAcceleration,
        },
      };
    },
    airAcceleration: airborneGravity,
  });
  return runtime;
}
