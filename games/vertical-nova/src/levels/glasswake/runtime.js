import { createFlightModel } from '../../physics/flight.js';
import { wrapStagedRuntime } from '../../physics/staged-runtime.js';
import { vehicleHandling } from '../../ships/catalog.js';
import { surfAt } from './surface.js';

const flight = createFlightModel({
  gravity: 26,
  timeout: 8,
  missBelow: 85,
  missBeyond: 60,
  missLateral: 90,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.05,
  railHeight: { scar: 1.2, breakaway: 1.2 },
});

// At high approach speeds the vents trade some forward momentum for lift.
// Breakaway has a flat lip and a shorter apron, so its plume is stronger.
const pressure = {
  threshold: 245,
  scar: { drag: 0.605, lift: 0.051 },
  breakaway: { drag: 0.731, lift: 0.126 },
};

export function createGlasswakeRuntime(context) {
  const { track } = context;
  const runtime = flight.createRuntime(context, {
    id: 'glasswake-comet-surf',
    version: 2,
    rulesId:
      'glasswake-comet-v2:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        rules: flight.rules,
        jumps: track.jumps,
        currents: track.currents,
        pressure,
        surf: 'grounded-boost-waiver-v1',
      }),
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    forgivingContacts: true,
    supportHeight: 0.04,
    groundOptions: () => ({ pace: track.pace }),
    launchImpulse({ jump, velocity }) {
      const { tangent } = track.sample(jump.takeoff);
      const excess = velocity.dot(tangent) - pressure.threshold;
      if (excess <= 0) return null;
      const { drag, lift } = pressure[jump.id];
      const impulse = tangent.clone().multiplyScalar(-drag * excess);
      impulse.y += lift * excess;
      return impulse;
    },
  });
  const sample = (state) =>
    runtime.status().mode === 'magnetic'
      ? surfAt(track, state.distance, state.lateral)
      : null;
  let surf = null;
  const save = (data) => ({ ...data, surf: surf?.id ?? null });
  const owner = wrapStagedRuntime(runtime, {
    name: 'Glasswake',
    capture: (state) => ({
      time: state.time,
      energy: state.energy,
      current: sample(state),
    }),
    finish(state, events, before) {
      const elapsed = state.time - before.time;
      if (elapsed <= 0) return events;
      // Pay back only this grounded tick's manual boost. Collisions and other
      // reserve costs still apply, even on the very last tick in a current.
      if (before.current && state.boosting) {
        const cost = vehicleHandling(state).boostDrain * elapsed;
        state.energy = Math.min(before.energy, state.energy + cost);
      }
      const next = sample(state);
      if (next !== surf) {
        const { id, side } = next ?? surf;
        surf = next;
        events.push({
          type: 'glasswake-surf',
          payload: { id, side, active: Boolean(surf) },
        });
      }
      return events;
    },
    reset() {
      surf = null;
    },
    snapshot: save,
    readFrame: save,
    validateRestore(data) {
      if (
        data?.surf !== null &&
        !track.currents.some((c) => c.id === data?.surf)
      )
        throw new Error('Invalid Glasswake current');
    },
    restore(data) {
      surf = track.currents.find((c) => c.id === data.surf) ?? null;
    },
  });
  // Match shared dynamics' fixed-step billing in standalone multi-tick probes.
  const advance = owner.advance;
  owner.advance = (state, input, dt, modifiers) => {
    if (!Number.isFinite(dt) || dt <= flight.rules.step)
      return advance(state, input, dt, modifiers);
    const elapsed = Math.min(dt, 0.1);
    const count = Math.ceil(elapsed / flight.rules.step - 1e-10);
    const events = [];
    for (let i = 0; i < count; i++)
      events.push(...advance(state, input, elapsed / count, modifiers));
    return events;
  };
  return owner;
}
