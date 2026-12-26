import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';
import { headingExtents } from '../../physics/hull.js';

const flight = createFlightModel({
  gravity: 26,
  timeout: 8,
  missBelow: 78,
  missBeyond: 48,
  missLateral: 88,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const spring = Object.freeze({
  speed: 25,
  reserve: 12,
  rebound: 38,
  cooldown: 0.25,
});

// Swept nose-to-drum contact in road space. The active rubber projects a
// short magnetic cushion so the spring starts moving before the wing passes.
function touch(b, s, state, dt) {
  const { lateral, longitudinal } = headingExtents(state.heading);
  const x = Math.max(0, Math.abs(state.lateral - b.lateral) - lateral);
  const z = Math.max(
    0,
    Math.abs(s - b.distance) - longitudinal - state.speed * dt * 0.5,
  );
  return x * x + z * z <= (b.radius + 0.65) ** 2;
}

export function createJackpotRuntime(context) {
  const { track } = context;
  const base = flight.createRuntime(context, {
    id: 'jackpot-pinball',
    version: 1,
    rulesId:
      'jackpot-v1:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        bumpers: track.bumpers,
        spring,
        jumps: track.jumps,
        rules: flight.rules,
      }),
    groundOptions: () => ({ pace: track.pace }),
    forgivingContacts: true,
    supportHeight: 0.04,
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    scenarios: createScenarioDescriptors(track.scenarios),
  });
  let last = null;
  function rebound(state, events, dt) {
    if (
      state.speed < 12 ||
      base.status().mode !== 'magnetic' ||
      (last && state.time - last.time < spring.cooldown)
    )
      return events;
    const s = state.distance % track.length;
    for (const b of track.bumpers) {
      if (
        Math.abs(s - b.distance) > 15 + state.speed * dt ||
        !touch(b, s, state, dt)
      )
        continue;
      if (last?.id === b.id && Math.abs(state.distance - last.distance) < 25)
        continue;
      // Send a grazing ship back into the turn. Both simulation backends
      // accept the same planar impulse, without teleporting or snapping yaw.
      const f = track.sample(state.distance);
      const inward = Math.max(0, spring.rebound + b.side * state.lateralSpeed);
      const forward = f.tangent.clone().multiplyScalar(spring.speed);
      base.applyImpulse(
        state,
        forward.addScaledVector(f.right, -b.side * inward),
      );
      state.energy = Math.min(100, state.energy + spring.reserve);
      last = { id: b.id, distance: state.distance, time: state.time };
      events.push({
        type: 'jackpot-bumper',
        payload: { ...last, side: b.side, suit: b.suit },
      });
      break;
    }
    return events;
  }
  const finish = base.finishAdvance;
  if (finish)
    base.finishAdvance = (state) => rebound(state, finish(state), 1 / 120);
  const copy = () => last && { ...last };
  return {
    ...base,
    advance(state, input, dt, modifiers) {
      const events = base.advance(state, input, dt, modifiers);
      return finish || !Number.isFinite(dt) || dt <= 0
        ? events
        : rebound(state, events, dt);
    },
    reset(args) {
      last = null;
      base.reset(args);
    },
    readFrame() {
      return { ...base.readFrame(), bumper: copy() };
    },
    snapshot() {
      return { ...base.snapshot(), bumper: copy() };
    },
    restore(data) {
      const hit = data?.bumper;
      if (
        hit !== null &&
        (!Number.isFinite(hit?.time) ||
          !Number.isFinite(hit?.distance) ||
          !track.bumpers.some((b) => b.id === hit.id))
      )
        throw new Error('Invalid Jackpot contact');
      base.restore(data);
      last = hit && { ...hit };
    },
  };
}
