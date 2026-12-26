import { Vector3, MathUtils } from 'three';
import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';

export const ALPINE_RULES = Object.freeze({
  gravity: 27,
  timeout: 9,
  missBelow: 86,
  missBeyond: 60,
  missLateral: 90,
  airAcceleration: 5,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const flight = createFlightModel(ALPINE_RULES);
export const releaseWindow = 1.05;
const foil = Object.freeze({
  lift: 7.25,
  drag: 3,
  referenceSpeed: 174,
  deploy: 0.2,
  tuck: 0.14,
  fullCharge: 5.8,
  window: releaseWindow,
  impulse: 174,
  target: 1200 / 3.6,
  minimumImpulse: 42,
  maxTakeoffRise: 8,
  flareDistance: 32,
  flareDamping: 14,
});

// Each landing is a single straight, uniformly pitched plane. Project
// gravity and lift onto its normal, so the cue follows the actual descent
// at any approach speed. This forecast never steers or captures a ship.
function touchdown(plane, position, velocity, lift) {
  const height = Math.max(0, plane.up.dot(position) - plane.offset);
  const down = -plane.up.dot(velocity);
  const g = (ALPINE_RULES.gravity - lift) * plane.up.y;
  return (Math.sqrt(down * down + 2 * g * height) - down) / g;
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
  const planes = new Map();
  const lips = track.jumps.map((jump) => ({
    jump,
    ...track.sample(jump.takeoff),
  }));
  for (const jump of track.jumps) {
    const { position, up } = track.sample(jump.landingStart);
    planes.set(jump.id, { up, offset: position.dot(up) });
  }
  let result = null;
  let glide = null;
  let held = false;
  let cue = null;

  // Flare a descending powered hop over the last straight section of ramp.
  // Without this the nose can strike the exposed end girder just before the
  // centre crosses the lip. This force has no lateral or forward component.
  function flare(hop, position, velocity) {
    const lip = lips.find(
      ({ jump }) =>
        jump.takeoff >= hop.takeoff && jump.takeoff < hop.landingEnd,
    );
    if (!lip) return null;
    const offset = position.clone().sub(lip.position);
    const ahead = -offset.dot(lip.tangent);
    const down = -velocity.dot(lip.up);
    if (
      ahead < 0 ||
      ahead > foil.flareDistance ||
      down <= 0 ||
      offset.dot(lip.up) < 0 ||
      Math.abs(offset.dot(lip.right)) > lip.jump.halfWidth
    )
      return null;
    return lip.up.clone().multiplyScalar(down * foil.flareDamping);
  }

  function airAcceleration({ jump, position, velocity, time }) {
    if (jump.id === 'equipment-jump') return flare(jump, position, velocity);
    const plane = planes.get(jump.id);
    if (!plane) return null;
    const span = extension(glide, time);
    if (held !== Boolean(glide?.open)) {
      // Accept exactly the window shown on the previous simulation tick.
      // Reopening the foils starts a new charge, including after early input.
      glide = {
        id: jump.id,
        time,
        span,
        open: held,
        charge: held ? 0 : glide.charge,
        remaining: 0,
        ready: false,
        armed: !held && glide.ready,
      };
      cue = held ? 'deploy' : 'tuck';
    }
    const speed = Math.hypot(velocity.x, velocity.z);
    const load = span * MathUtils.smoothstep(speed, 45, 104);
    if (held) {
      glide.charge = MathUtils.clamp(
        (time - glide.time) / foil.fullCharge,
        0,
        1,
      );
      glide.remaining = touchdown(plane, position, velocity, foil.lift * load);
      if (
        !glide.ready &&
        glide.remaining <= foil.window &&
        time - glide.time >= foil.deploy
      ) {
        glide.ready = true;
        cue = 'release';
      }
    }
    if (!span) return null;
    // Quadratic drag keeps the wings useful on a slow approach and
    // trims more speed when the pilot holds them open under full thrust.
    const brake = (-foil.drag * load * speed) / foil.referenceSpeed ** 2;
    return new Vector3(
      velocity.x * brake,
      foil.lift * load,
      velocity.z * brake,
    );
  }

  const base = flight.createRuntime(context, {
    id: 'alpine-glide',
    version: 4,
    rulesId:
      'alpine-v4:' +
      JSON.stringify({
        geometry: track.geometryVersion,
        pace: track.pace,
        jumps: track.jumps,
        flight: flight.rules,
        foil,
      }),
    // At boost speed the full upward kick from a last-tick Jump Drive
    // can overshoot the entire deck. Bleed off just the excess rise.
    equipmentTakeoffImpulse({ jump, velocity }) {
      const { up } = track.sample(jump.takeoff);
      return up
        .clone()
        .multiplyScalar(Math.min(0, foil.maxTakeoffRise - velocity.dot(up)));
    },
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
    if (result && state.time - result.time > 1.05) result = null;
    const transfer = events.find((e) => e.type === 'jump-transfer')?.payload;
    if (
      glide &&
      transfer?.id === glide.id &&
      transfer.outcome === 'landed' &&
      !transfer.edgeCaught &&
      !transfer.tractionRestored
    ) {
      let gain = 0;
      if (glide.armed) {
        // Use the same speed impulse as Vector pads. The magnetic body
        // consumes this delta along the road tangent on its next sweep.
        gain =
          glide.charge *
          MathUtils.clamp(
            foil.target - state.speed,
            foil.minimumImpulse,
            foil.impulse,
          );
        state.speed += gain;
        events.push({
          type: 'alpine-supercharge',
          payload: { id: glide.id, charge: glide.charge, gain },
        });
      }
      result = { time: state.time, gain, late: glide.open };
    }
    if (base.status().mode !== 'flight') glide = null;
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
    glide = cue = result = null;
    held = false;
  };
  const copy = () => ({
    glide: glide && { ...glide },
    supercharge: result && { ...result },
  });
  return {
    ...base,
    advance(state, input, dt, modifiers) {
      if (beginAdvance) return base.advance(state, input, dt, modifiers);
      held = Boolean(input?.airbrake);
      return resolve(state, base.advance(state, input, dt, modifiers));
    },
    readFrame: () => ({ ...base.readFrame(), ...copy() }),
    snapshot: () => ({ ...base.snapshot(), ...copy() }),
    restore(data) {
      const saved = data?.glide;
      if (
        saved !== null &&
        (data?.mode !== 'flight' ||
          !planes.has(saved?.id) ||
          data.flight?.id !== saved.id ||
          !Number.isFinite(saved.time) ||
          saved.time < 0 ||
          !Number.isFinite(saved.span) ||
          saved.span < 0 ||
          saved.span > 1 ||
          !Number.isFinite(saved.charge) ||
          saved.charge < 0 ||
          saved.charge > 1 ||
          !Number.isFinite(saved.remaining) ||
          saved.remaining < 0 ||
          typeof saved.ready !== 'boolean' ||
          typeof saved.armed !== 'boolean' ||
          (saved.armed && saved.open) ||
          (saved.ready && !saved.open) ||
          typeof saved.open !== 'boolean')
      )
        throw new Error('Invalid Alpine Rush glider state');
      const feedback = data.supercharge;
      if (
        feedback !== null &&
        (!Number.isFinite(feedback?.time) ||
          !Number.isFinite(feedback.gain) ||
          typeof feedback.late !== 'boolean')
      )
        throw new Error('Invalid Alpine Rush boost result');
      base.restore(data);
      result = feedback && { ...feedback };
      glide = saved && { ...saved };
      cue = null;
      held = false;
    },
  };
}
