import { Vector3, MathUtils } from 'three';
import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';

export const ALPINE_RULES = Object.freeze({
  gravity: 32,
  timeout: 8,
  missBelow: 86,
  missBeyond: 60,
  missLateral: 90,
  airAcceleration: 5,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const flight = createFlightModel(ALPINE_RULES);
const foil = Object.freeze({
  lift: 11,
  drag: 4,
  deploy: 0.2,
  tuck: 0.14,
  reserve: 18,
  start: 0.3,
  end: 0.43,
});

export function landingBand({ landingStart, landingEnd }) {
  const length = landingEnd - landingStart;
  return [landingStart + length * foil.start, landingStart + length * foil.end];
}

// Drive both the lift force and the visible foils from the same hinge travel.
// A reversal part way through a stroke starts at the current span.
export function extension(glide, time) {
  if (!glide) return 0;
  const elapsed = Math.max(0, time - glide.time);
  return glide.open
    ? Math.min(1, glide.span + elapsed / foil.deploy)
    : Math.max(0, glide.span - elapsed / foil.tuck);
}

export function createAlpineRuntime(context) {
  const { track } = context;
  const jumps = new Map(track.jumps.map((jump) => [jump.id, jump]));
  let glide = null;
  let held = false;
  let cue = null;

  function airAcceleration({ jump, velocity, time }) {
    if (!jumps.has(jump.id)) return null;
    const span = extension(glide, time);
    if (held !== Boolean(glide?.open)) {
      glide = { id: jump.id, time, span, open: held };
      cue = held ? 'deploy' : 'tuck';
    }
    if (!span) return null;
    // The foils trade horizontal momentum for hang time. Neither steering nor
    // impact response is guided to a destination. Lose lift near stall.
    const speed = Math.hypot(velocity.x, velocity.z);
    const load = span * MathUtils.smoothstep(speed, 45, 104);
    const brake = (-foil.drag * load) / Math.max(1, speed);
    return new Vector3(
      velocity.x * brake,
      foil.lift * load,
      velocity.z * brake,
    );
  }

  const base = flight.createRuntime(context, {
    id: 'alpine-glide',
    version: 1,
    rulesId:
      'alpine-v1:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        jumps: track.jumps,
        flight: flight.rules,
        foil,
      }),
    airAcceleration,
    groundOptions: () => ({ pace: track.pace }),
    forgivingContacts: true,
    supportHeight: 0.04,
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    scenarios: createScenarioDescriptors(track.scenarios),
  });

  function resolve(state, events) {
    if (cue) {
      events.push({ type: 'alpine-' + cue, payload: { id: glide.id } });
      cue = null;
    }
    if (base.status().mode !== 'flight') glide = null;
    const transfer = events.find((e) => e.type === 'jump-transfer')?.payload;
    const jump = transfer && jumps.get(transfer.id);
    if (
      jump &&
      transfer.outcome === 'landed' &&
      !transfer.edgeCaught &&
      !transfer.tractionRestored
    ) {
      const [start, end] = landingBand(jump);
      if (transfer.to >= start && transfer.to <= end) {
        const reserve = Math.min(foil.reserve, 100 - state.energy);
        state.energy += reserve;
        events.push({
          type: 'alpine-landing',
          payload: { id: jump.id, reserve },
        });
      }
    }
    return events;
  }

  // Native solo advance calls these same staged methods internally. Capture
  // input exactly once per actor before its flight forces are evaluated.
  const { beginAdvance, finishAdvance, reset } = base;
  if (beginAdvance) {
    base.beginAdvance = (state, input, dt, modifiers) => {
      held = Boolean(input?.airbrake);
      beginAdvance(state, input, dt, modifiers);
    };
    base.finishAdvance = (state) => resolve(state, finishAdvance(state));
  }
  base.reset = (args) => {
    reset(args);
    glide = cue = null;
    held = false;
  };
  const copy = () => glide && { ...glide };
  return {
    ...base,
    advance(state, input, dt, modifiers) {
      if (beginAdvance) return base.advance(state, input, dt, modifiers);
      held = Boolean(input?.airbrake);
      return resolve(state, base.advance(state, input, dt, modifiers));
    },
    readFrame: () => ({ ...base.readFrame(), glide: copy() }),
    snapshot: () => ({ ...base.snapshot(), glide: copy() }),
    restore(data) {
      const saved = data?.glide;
      if (
        saved !== null &&
        (data?.mode !== 'flight' ||
          !jumps.has(saved?.id) ||
          data.flight?.id !== saved.id ||
          !Number.isFinite(saved.time) ||
          saved.time < 0 ||
          !Number.isFinite(saved.span) ||
          saved.span < 0 ||
          saved.span > 1 ||
          typeof saved.open !== 'boolean')
      )
        throw new Error('Invalid Alpine Rush glider state');
      base.restore(data);
      glide = saved && { ...saved };
      cue = null;
      held = false;
    },
  };
}
