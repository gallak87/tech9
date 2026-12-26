import { installCollector } from './collector.js';
import { createFlightModel } from '../../physics/flight.js';
import { brakingEnvelope } from '../../race/ai-course.js';
import { SHATTERLINE_PACE } from './pace.js';

export const SHATTERLINE_RULES = Object.freeze({
  gravity: 26,
  // A late Jump Drive can carry Horizon Transfer past the finish and onto
  // the physical runout after nine seconds. Geometric misses still end early.
  timeout: 10,
  missBelow: 70,
  missBeyond: 45,
  missLateral: 85,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const EXIT_RECOVERY = Object.freeze({
  inwardSpeed: 75,
  speedRetention: 0.88,
  duration: 0.9,
  yawRate: 3.5,
  energyScale: 0.25,
});
const SERVICE_CUT = Object.freeze({
  receiver: 'service-transfer',
  difficulty: 'medium',
  entrySpeed: 125,
});
const model = createFlightModel(SHATTERLINE_RULES);

export function createShatterlineRuntime(context) {
  const pace = context.track.pace ?? SHATTERLINE_PACE;
  const receiver = context.track.jumps.find(
    (j) => j.id === SERVICE_CUT.receiver,
  );
  const runtime = model.createRuntime(context, {
    id: 'shatterline-ballistic-sprint',
    version: 5,
    rulesId: `shatterline-v5:surface-metric-v1:collector-contact-v1:${JSON.stringify({ geometry: context.track.geometryVersion, pace, exitRecovery: EXIT_RECOVERY, rules: model.rules, jumps: context.track.jumps })}`,
    groundOptions: ({ state, track }) => {
      const tube = track.tubeAt?.(state.distance);
      return {
        pace,
        supportHeight: 0.04,
        ...(tube &&
        state.distance >= tube.guidanceStart &&
        state.distance <= tube.guidanceEnd
          ? { railRecovery: { id: tube.id, ...EXIT_RECOVERY } }
          : {}),
      };
    },
    testLaunch: Boolean(context.playtest),
    forgivingContacts: true,
    // Keep the hovering hull clear of the lip while its tail crosses the
    // solid end face; zero clearance can snag the float32 cap at this altitude.
    supportHeight: 0.04,
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    scenarios: Object.fromEntries(
      Object.entries(context.track.scenarios).map(([id, state]) => [
        id,
        { label: id.replaceAll('-', ' '), state: { ...state } },
      ]),
    ),
  });
  if (context.dynamics) installCollector(runtime, context.track, EXIT_RECOVERY);
  return {
    ...runtime,
    aiRulesId: JSON.stringify({ serviceCut: SERVICE_CUT }),
    aiHazardPlan({ distance }, { braking, difficulty }) {
      // Medium's single lookahead can skip the sharp turn at the end of
      // this straight. Budget braking from touchdown up to the turn.
      if (
        !receiver ||
        difficulty !== SERVICE_CUT.difficulty ||
        distance < receiver.landingStart ||
        distance > receiver.landingEnd
      )
        return null;
      return {
        speedLimit: brakingEnvelope(
          SERVICE_CUT.entrySpeed,
          { braking },
          receiver.landingEnd - distance,
        ),
      };
    },
  };
}
