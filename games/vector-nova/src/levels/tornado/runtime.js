import { createFlightModel } from '../../physics/flight.js';
import { wrapStagedRuntime } from '../../physics/staged-runtime.js';
import { HAZARD_RULES, hazardZones } from './hazards.js';
import { createHazardHooks, hazardWind, RESPONSE } from './hazard-contact.js';
import { AVOIDANCE, createHazardPlanner } from './avoidance.js';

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
  const zones = hazardZones(track);
  const motion = flight.createRuntime(context, {
    id: 'tornado-alley-flight',
    version: 3,
    rulesId:
      'tornado-wind-v3:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        rules: flight.rules,
        jumps: track.jumps,
        gusts: track.gusts,
        zones,
        hazards: HAZARD_RULES,
        response: RESPONSE,
      }),
    groundOptions: ({ state }) => ({
      pace: track.pace,
      surface: {
        lateralAcceleration: hazardWind(track, zones, state),
      },
    }),
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    supportHeight: 0.04,
    forgivingContacts: true,
  });
  motion.aiRulesId = JSON.stringify({
    ...AVOIDANCE,
    laneSpeedLimit: track.aiLaneSpeedLimit,
  });
  motion.aiHazardPlan = createHazardPlanner(track, zones);
  return wrapStagedRuntime(motion, createHazardHooks(track, zones, motion));
}
