import { createFlightModel } from '../../physics/flight.js';
import { wrapStagedRuntime } from '../../physics/staged-runtime.js';
import { departureTime, towAt, towAcceleration, towRules } from './tow.js';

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
    version: 2,
    rulesId: JSON.stringify({
      geometry: track.geometryVersion,
      pace: track.pace,
      rules: flight.rules,
      jumps: track.jumps,
      tows: track.tows,
      towRules,
      inductionBrake,
    }),
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    forgivingContacts: true,
    supportHeight: 0.04,
    groundOptions: ({ state }) => ({
      pace: track.pace,
      surface: {
        forwardAcceleration: towAt(track, state)
          ? towAcceleration(track, state)
          : 0,
      },
    }),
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
  let tow = null,
    countdownPhase = 0;
  const save = (data) => ({ ...data, tow });
  const owner = wrapStagedRuntime(runtime, {
    name: 'Asterion',
    capture: (state) => ({
      time: state.time,
      lane: runtime.status().mode === 'magnetic' ? towAt(track, state) : null,
    }),
    finish(state, events, { time, lane }) {
      if (state.time <= time) return events;
      if (
        departureTime(time) === 0 &&
        departureTime(state.time) > 0 &&
        Math.abs(state.distance) < 180
      )
        events.push({ type: 'orbital-release', payload: {} });
      const next = lane?.id ?? null;
      if (next !== tow) {
        events.push({
          type: 'orbital-tow',
          payload: {
            id: next ?? tow,
            active: Boolean(lane),
            side: Math.sign(lane?.lateral ?? 0),
          },
        });
        tow = next;
      }
      return events;
    },
    reset() {
      tow = null;
      countdownPhase = 0;
    },
    snapshot: save,
    readFrame: (data) => ({ ...save(data), countdownPhase }),
    validateRestore(data) {
      if (
        data?.tow !== null &&
        !track.tows.some((lane) => lane.id === data?.tow)
      )
        throw new Error('Invalid orbital tow');
    },
    restore(data) {
      tow = data.tow;
      countdownPhase = 0;
    },
  });
  // Pre-roll the lattice through the countdown into the exact race phase.
  owner.stageCountdown = (_, phase) => {
    countdownPhase = phase;
  };
  return owner;
}
