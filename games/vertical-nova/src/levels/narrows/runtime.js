import { MathUtils, Quaternion, Vector3 } from 'three';
import { createFlightModel } from '../../physics/flight.js';
import { VEHICLE_HULL } from '../../physics/hull.js';
import { expressRules, sampleDraft } from './trains.js';
import { crossedHazard, hazardAtPanel, hazardRules } from './hazards.js';

const flight = createFlightModel({
  gravity: 26,
  timeout: 7,
  missBelow: 68,
  missBeyond: 50,
  missLateral: 78,
  airAcceleration: 5,
  airYaw: 0.16,
  pitchTolerance: 1.05,
});
const rules = Object.freeze({
  duration: 0.74,
  maxTravel: 178,
  hover: VEHICLE_HULL.hover + 0.05,
  draftAcceleration: 36,
  draftLimit: 350,
  arcLoss: 0.22,
  maxLoss: 55,
});
const upAxis = new Vector3(0, 1, 0);
const forward = new Vector3(0, 0, 1);
const ceilingStarts = new Set([
  'ceiling-train',
  'ceiling-helix',
  'ceiling-dragon',
  'return-shift',
]);

// A private moving magnetic plane keeps all racers in the same Rapier world.
// Turn about the craft's lane, not about the road centre. At 180° the very
// same world-space lane is represented by the opposite lateral coordinate.
function changingFrame(track, shift, d, lateral) {
  const a = track.sample(d),
    b = track.upper(d);
  if (!b) return a;
  const t = MathUtils.smoothstep(shift.elapsed / shift.duration, 0, 1);
  const angle = Math.PI * (shift.upper ? t : 1 - t);
  const quaternion = a.quaternion
    .clone()
    .multiply(new Quaternion().setFromAxisAngle(forward, angle));
  const right = new Vector3(1, 0, 0).applyQuaternion(quaternion);
  const up = upAxis.clone().applyQuaternion(quaternion);
  const lane = shift.upper ? shift.pivot : -shift.pivot;
  const position = a.position
    .clone()
    .addScaledVector(a.up, rules.hover)
    .lerp(
      b.position.clone().addScaledVector(b.up, rules.hover),
      shift.upper ? t : 1 - t,
    )
    .addScaledVector(a.right, lane)
    .addScaledVector(up, -rules.hover)
    .addScaledVector(right, (lateral ?? 0) - shift.pivot);
  return {
    ...a,
    position,
    quaternion,
    right,
    up,
    roll: angle,
    bank: angle,
    curvature: 0,
    longitudinalMetric: 1,
    lateralMetric: 1,
    longitudinalShear: 0,
    roadOwners: shift.owners,
  };
}

export function createNarrowsRuntime(context) {
  const { track, dynamics } = context;
  // Presentation timestamps outlive one-tick contacts. Restores clear
  // them, but retain draft strength so a replay cannot repeat the entry.
  let lockedAt = null,
    arcAt = null;
  let upper = false,
    draft = 0,
    held = false,
    justLanded = false,
    shift = null,
    last = null;
  const surface = () => track.forSurface(upper ? 'ceiling' : null);
  const path = {
    ...track,
    sample: (d) =>
      shift ? changingFrame(track, shift, d) : surface().sample(d),
    sampleSurface: (d, x = 0) =>
      shift ? changingFrame(track, shift, d, x) : surface().sampleSurface(d, x),
  };
  const motion = flight.createRuntime(
    {
      ...context,
      track: path,
      // A crossing is guided through empty space. A nearby triangle cannot pull
      // the ship back onto the source deck during the first few centimetres.
      dynamics: dynamics && {
        ...dynamics,
        sampleRoadSurface: (...args) =>
          shift ? null : dynamics.sampleRoadSurface(...args),
      },
    },
    {
      id: 'narrows-polarity',
      version: 2,
      rulesId: JSON.stringify({
        version: track.geometryVersion,
        pace: track.pace,
        panels: track.panels,
        boost: track.overdrive,
        train: expressRules,
        hazards: hazardRules,
        rules,
        jumps: track.jumps,
        flight: flight.rules,
      }),
      groundOptions: ({ state, input }) => ({
        pace: track.pace,
        // Magnetic capture resists sideways slip throughout the half roll.
        // Apply force through the solver so contact can still deflect the hull.
        surface: shift
          ? {
              lateralAcceleration:
                -160 * (state.lateral - shift.pivot) - 20 * state.lateralSpeed,
            }
          : draft > 0 && !input.brake && !input.airbrake
            ? {
                forwardAcceleration:
                  rules.draftAcceleration *
                  draft *
                  (1 -
                    MathUtils.smoothstep(
                      state.speed,
                      rules.draftLimit - 32,
                      rules.draftLimit,
                    )),
              }
            : undefined,
      }),
      forgivingContacts: true,
      supportHeight: 0.05,
      testLaunch: Boolean(context.playtest),
      automaticRecovery: context.playtest?.automaticRecovery !== false,
    },
  );
  const start = motion.beginAdvance,
    finish = motion.finishAdvance;
  function before(state, input, dt) {
    justLanded = false;
    const pressed = input.airbrake && !held;
    held = !!input.airbrake;
    const s = track.wrap(state.distance);
    const events = [];
    const supported =
      !shift &&
      motion.status().mode === 'magnetic' &&
      !motion.pose(1)?.recovering;
    if (supported) {
      const panel = track.panels.find((p) => s >= p.start && s <= p.end);
      const exit = track.panels.at(-1);
      const merge = upper && s > exit.end && s < track.landmarks.spiral;
      if (
        merge ||
        (pressed &&
          panel &&
          (!panel.returnOnly || upper) &&
          last !== panel.id &&
          state.speed > 1)
      ) {
        const id = merge ? exit.id : panel.id;
        const owners = track.decks
          .filter((r) => r.start <= s + rules.maxTravel + 10 && r.end >= s - 10)
          .map((r) => r.id);
        last = id;
        lockedAt = null;
        shift = {
          id,
          upper: !upper,
          pivot: state.lateral,
          elapsed: 0,
          owners,
          duration: Math.min(
            rules.duration,
            rules.maxTravel / Math.max(state.speed + 18, 1),
          ),
        };
        events.push(event('polarity-launch', state, shift));
      }
      if (!panel && !merge) last = null;
    }
    // The wake is a moving patch of air. Only apply thrust while actually
    // following a carriage, with no stored bonus once it passes.
    const previousDraft = draft;
    draft =
      supported && upper && !shift && state.speed > 30
        ? sampleDraft(track, state)
        : 0;
    if (draft > 0 && previousDraft === 0)
      events.push(event('express-draft', state, { id: 'train', upper }));
    if (!shift)
      return {
        input,
        events,
        s,
        supported,
        distance: state.distance,
        lateral: state.lateral,
      };
    shift.elapsed = Math.min(shift.duration, shift.elapsed + dt);
    // Keep a shallow yaw through the rotating frame; an incoming rail
    // deflection can still steer the hull and is solved by normal contacts.
    const steer = MathUtils.clamp(
      state.heading * 5 + (state.lateral - shift.pivot) * 0.04,
      -1,
      1,
    );
    return { input: { ...input, airbrake: false, steer }, events, s };
  }
  function event(type, state, change) {
    return {
      type,
      payload: {
        id: change.id,
        upper: change.upper,
        distance: state.distance,
        time: state.time,
      },
    };
  }
  function after(state, events, pending) {
    if (shift && events.some((e) => e.type === 'road-departure')) shift = null;
    if (shift && shift.elapsed >= shift.duration) {
      justLanded = true;
      lockedAt = state.time;
      state.lateral -= 2 * shift.pivot;
      upper = shift.upper;
      events.push(event('polarity-land', state, shift));
      shift = null;
    }
    if (pending.supported && motion.status().mode === 'magnetic') {
      const gate = crossedHazard(
        track,
        pending.distance,
        state,
        upper,
        pending.lateral,
      );
      if (gate && state.speed > 0) {
        const loss = Math.min(state.speed * rules.arcLoss, rules.maxLoss);
        const f = surface().sampleSurface(state.distance, state.lateral);
        motion.applyImpulse(state, f.tangent.multiplyScalar(-loss));
        arcAt = state.time;
        events.push(event('narrows-arc', state, gate));
      }
    }
    const strip = track.overdrive;
    if (
      upper &&
      !shift &&
      motion.status().mode === 'magnetic' &&
      pending.s < strip.distance - strip.length / 2 &&
      track.wrap(state.distance) >= strip.distance - strip.length / 2 &&
      Math.abs(state.lateral) <= strip.width / 2
    ) {
      const impulse = surface()
        .sample(state.distance)
        .tangent.multiplyScalar(strip.gain);
      if (dynamics) motion.applyImpulse(state, impulse);
      else state.speed += strip.gain;
      events.push({
        type: 'pickup-activate',
        payload: { kind: 'vector', deviceId: strip.id, speedGain: strip.gain },
      });
    }
    return pending.events.concat(events);
  }
  let pending = null;
  const read = () => ({
    upper,
    draft,
    held,
    justLanded,
    last,
    shift: shift && { ...shift, owners: [...shift.owners] },
  });
  const result = {
    ...motion,
    advance(state, input, dt, modifiers) {
      if (!Number.isFinite(dt) || dt <= 0) return [];
      const elapsed = Math.min(0.1, dt),
        steps = Math.ceil(elapsed * 120 - 1e-10),
        events = [];
      for (let i = 0; i < steps; i++) {
        if (start) {
          result.beginAdvance(state, input, elapsed / steps, modifiers);
          dynamics.step(elapsed / steps);
          events.push(...result.finishAdvance(state));
        } else {
          const p = before(state, input, elapsed / steps);
          events.push(
            ...after(
              state,
              motion.advance(state, p.input, elapsed / steps, modifiers),
              p,
            ),
          );
        }
      }
      return events;
    },
    aiRulesId: 'narrows-draft-and-arcs-v1',
    aiHazardPlan(state) {
      if (shift) return null;
      const s = track.wrap(state.distance);
      if (upper && s < track.landmarks.viaduct)
        return { lane: expressRules.lane };
      for (const rule of hazardRules) {
        const gap = track.landmarks[rule.landmark] + rule.offset - s;
        if (gap < -6 || gap > 515) continue;
        const gate = hazardAtPanel(track, rule.panelId, state.distance);
        if (gate.upper === upper) return { lane: -gate.side * 9 };
      }
      return null;
    },
    jump: (state, thrustDirection) =>
      !shift && !upper && motion.jump(state, thrustDirection),
    lateralThrust: (state, steer) =>
      shift ? 0 : motion.lateralThrust(state, steer),
    pose(alpha = 1) {
      const pose = motion.pose(alpha);
      if (!pose) return pose;
      // The two endpoints have opposite lane coordinates. Interpolate the
      // physical pose until the first fully supported frame on the new deck.
      if (shift || (justLanded && alpha < 1))
        return {
          ...pose,
          grounded: false,
          steeringBank: false,
          // A continuous trail cuts through the wing as the hull inverts.
          wakeVisibility: shift
            ? 1 -
              MathUtils.smoothstep(shift.elapsed / shift.duration, 0.03, 0.3)
            : 0,
        };
      return upper ? { ...pose, surfaceId: 'ceiling' } : pose;
    },
    reset(args) {
      pending = shift = last = null;
      held = justLanded = false;
      lockedAt = arcAt = null;
      draft = 0;
      upper = Boolean(
        args?.state &&
        track.upper(args.state.distance) &&
        (args.reason === 'manual-recover'
          ? upper
          : ceilingStarts.has(args.scenario)),
      );
      motion.reset(args);
    },
    readFrame: () => ({
      ...motion.readFrame(),
      polarity: { ...read(), lockedAt, arcAt },
    }),
    snapshot: () => ({ ...motion.snapshot(), polarity: read() }),
    restore(data) {
      const p = data?.polarity,
        c = p?.shift;
      if (
        !p ||
        typeof p.upper !== 'boolean' ||
        !Number.isFinite(p.draft) ||
        p.draft < 0 ||
        p.draft > 1 ||
        typeof p.held !== 'boolean' ||
        typeof p.justLanded !== 'boolean' ||
        (p.last !== null &&
          !track.panels.some((panel) => panel.id === p.last)) ||
        (c !== null &&
          (!c ||
            !p.last ||
            c.id !== p.last ||
            c.upper !== !p.upper ||
            !Number.isFinite(c.pivot) ||
            !(
              c.elapsed >= 0 &&
              c.elapsed < c.duration &&
              c.duration <= rules.duration
            ) ||
            !Array.isArray(c.owners) ||
            !c.owners.every((id) => track.decks.some((r) => r.id === id))))
      )
        throw Error('Invalid polarity snapshot');
      motion.restore(data);
      lockedAt = arcAt = null;
      ({ upper, draft, held, justLanded, last } = p);
      shift = c && { ...c, owners: [...c.owners] };
      pending = null;
    },
  };
  if (start) {
    result.beginAdvance = (state, input, dt, modifiers) => {
      pending = before(state, input, dt);
      start(state, pending.input, dt, modifiers);
    };
    result.finishAdvance = (state) => {
      const events = after(state, finish(state), pending);
      pending = null;
      return events;
    };
  }
  return result;
}
