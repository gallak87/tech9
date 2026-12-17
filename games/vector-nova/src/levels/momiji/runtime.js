import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';
import { slingRules, swing } from './slings.js';

const flight = createFlightModel({
  gravity: 26,
  timeout: 8,
  missBelow: 70,
  missBeyond: 50,
  missLateral: 86,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});

export function createMomijiRuntime(context, { rival = false } = {}) {
  const { track } = context;
  const base = flight.createRuntime(context, {
    id: 'momiji-sling',
    version: 1,
    rulesId:
      'momiji-v1:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        jumps: track.jumps,
        bells: track.bells,
        slings: slingRules,
        flight: flight.rules,
        rival,
      }),
    groundOptions: () => ({ pace: track.pace }),
    forgivingContacts: true,
    supportHeight: 0.04,
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    scenarios: createScenarioDescriptors(track.scenarios),
  });
  let sling = null,
    pending = null;
  const copy = () => sling && { ...sling };
  function before(state, input, dt) {
    pending = null;
    if (!rival && !sling?.active && !input?.airbrake) return input;
    const { distance, time, speed, lateral } = state;
    const s = distance % track.length;
    const bell = track.bells.find(
      (b) => s >= b.captureStart && s <= b.end + slingRules.latest,
    );
    if (!bell && !sling?.active) return input;
    const grounded =
      base.status().mode === 'magnetic' && !base.pose(1)?.recovering;
    const held = rival ? bell && s < bell.end : input?.airbrake;
    if (
      sling?.active &&
      (!grounded ||
        !held ||
        bell?.id !== sling.id ||
        speed < slingRules.minimum)
    ) {
      const timed =
        grounded &&
        bell?.id === sling.id &&
        s >= bell.end - slingRules.releaseLead &&
        s <= bell.end + slingRules.releaseLate &&
        speed >= slingRules.minimum;
      if (timed)
        base.applyImpulse(
          state,
          track.sample(distance).tangent.multiplyScalar(slingRules.kick),
        );
      sling = { ...sling, active: false, distance, time, timed };
      pending = { type: 'momiji-release', payload: copy() };
    } else if (
      bell &&
      held &&
      grounded &&
      !sling?.active &&
      speed >= slingRules.minimum &&
      s <= bell.captureEnd &&
      (sling?.id !== bell.id || distance - sling.distance > track.length / 2)
    ) {
      sling = {
        id: bell.id,
        side: bell.side,
        time,
        distance,
        active: true,
        lane: lateral,
      };
      pending = { type: 'momiji-capture', payload: copy() };
    }
    if (!sling?.active) return input;
    const { impulse, steer } = swing(
      track,
      bell,
      sling,
      state,
      rival ? { steer: 0 } : input,
      dt,
    );
    base.applyImpulse(state, impulse);
    return { ...input, airbrake: true, steer };
  }
  // Both the staged full field and solo runtime follow the native tick
  // boundary. Never apply the same pull twice in advance().
  const begin = base.beginAdvance;
  const finish = base.finishAdvance;
  if (begin) {
    base.beginAdvance = (state, input, dt, modifiers) => {
      begin(state, before(state, input, dt), dt, modifiers);
    };
    base.finishAdvance = (state) => {
      const events = finish(state);
      if (pending) events.unshift(pending);
      return events;
    };
  }
  // The launch tool also resets through the flight adapter.
  const reset = base.reset;
  base.reset = (args) => {
    reset(args);
    sling = pending = null;
  };
  return {
    ...base,
    advance(state, input, dt, modifiers) {
      if (begin) return base.advance(state, input, dt, modifiers);
      if (!Number.isFinite(dt) || dt <= 0) return [];
      const elapsed = Math.min(0.1, dt),
        count = Math.ceil(elapsed * 120 - 1e-10);
      const events = [];
      for (let i = 0; i < count; i++) {
        const control = before(state, input, elapsed / count);
        if (pending) events.push(pending);
        events.push(
          ...base.advance(state, control, elapsed / count, modifiers),
        );
      }
      return events;
    },
    readFrame() {
      return { ...base.readFrame(), sling: copy() };
    },
    snapshot() {
      return { ...base.snapshot(), sling: copy() };
    },
    restore(data) {
      const saved = data?.sling;
      if (
        saved !== null &&
        (!track.bells.some(
          (b) => b.id === saved?.id && b.side === saved.side,
        ) ||
          typeof saved.active !== 'boolean' ||
          (!saved.active && typeof saved.timed !== 'boolean') ||
          !Number.isFinite(saved.time) ||
          !Number.isFinite(saved.distance) ||
          !Number.isFinite(saved.lane) ||
          Math.abs(saved.lane) > track.width / 2)
      )
        throw new Error('Invalid Momiji sling state');
      base.restore(data);
      sling = saved && { ...saved };
      pending = null;
    },
  };
}
