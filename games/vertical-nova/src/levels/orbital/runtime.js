import { createFlightModel } from '../../physics/flight.js';
import { wrapStagedRuntime } from '../../physics/staged-runtime.js';
import { departureTime } from './track/model.js';

const flight = createFlightModel({
  gravity: 26,
  timeout: 8,
  missBelow: 85,
  missBeyond: 60,
  missLateral: 90,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const inductionBrake = { threshold: 230, fraction: 0.9, damping: 1.45 };

export function createOrbitalRuntime(context) {
  const { track } = context;
  const runtime = flight.createRuntime(context, {
    id: 'asterion-orbital-flight',
    version: 3,
    rulesId: JSON.stringify({
      geometry: track.geometryVersion,
      pace: track.pace,
      rules: flight.rules,
      jumps: track.jumps,
      inductionBrake,
    }),
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    forgivingContacts: true,
    supportHeight: 0.04,
    groundOptions: () => ({ pace: track.pace }),
    // The launch shoes bleed off excess forward speed on a boosted approach.
    // Keep the pilot's lateral velocity and the unboosted trajectory intact.
    airAcceleration({ jump, velocity }) {
      if (jump.id === 'equipment-jump') return null;
      const { tangent } = track.sample(jump.takeoff);
      const excess = velocity.dot(tangent) - inductionBrake.threshold;
      return excess > 0
        ? tangent.multiplyScalar(-inductionBrake.damping * excess)
        : null;
    },
    launchImpulse({ jump, velocity }) {
      const { tangent } = track.sample(jump.takeoff);
      const excess = velocity.dot(tangent) - inductionBrake.threshold;
      return excess > 0
        ? tangent.clone().multiplyScalar(-inductionBrake.fraction * excess)
        : null;
    },
  });
  let countdownPhase = 0;
  function resetCountdown() {
    countdownPhase = 0;
  }
  const owner = wrapStagedRuntime(runtime, {
    name: 'Asterion',
    capture: (state) => ({ time: state.time }),
    finish(state, events, { time }) {
      if (
        departureTime(time) === 0 &&
        departureTime(state.time) > 0 &&
        Math.abs(state.distance) < 180
      )
        events.push({ type: 'orbital-release', payload: {} });
      return events;
    },
    reset: resetCountdown,
    restore: resetCountdown,
    readFrame: (data) => ({ ...data, countdownPhase }),
  });
  // Pre-roll the lattice through the countdown into the exact race phase.
  owner.stageCountdown = (_, phase) => {
    countdownPhase = phase;
  };
  return owner;
}
