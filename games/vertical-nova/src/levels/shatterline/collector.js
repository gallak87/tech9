import { VEHICLE_HULL } from '../../physics/hull.js';
import { racerImpact } from '../../physics/contact-feedback.js';

// The magnetic support clears the actual bevel under the whole footprint.
// That keeps a ship from penetrating the rim but lets it ride over the top
// unless we also resolve the velocity into the narrowing guide.
function contact(track, state, recovery, dt) {
  const frame = track.sampleSurface(state.distance, state.lateral);
  if (frame.phase !== 'collector') return;
  const support = frame.hullSupport({
    ...VEHICLE_HULL,
    heading: state.heading,
  });
  if (Math.max(support.minGuide, support.maxGuide) <= support.sheet + 0.04)
    return;

  const side = Math.sign(state.lateral);
  const slope =
    (frame.bounds.maxDerivative + side * frame.longitudinalShear) /
    frame.longitudinalMetric;
  const cosine = Math.cos(state.heading);
  if (cosine < 0.1) return;
  const across = side * state.lateralSpeed;
  const along =
    (state.speed - state.lateralSpeed * Math.sin(state.heading)) / cosine;
  const incoming = (across - along * slope) / Math.hypot(1, slope);
  if (along <= 0 || incoming < 0.1) return;

  // Redirect momentum along the actual guide with a small inward rebound.
  // Charge speed once for the scrape. Never move the pose or add energy.
  const retained = state.railRecovery ? 1 : recovery.speedRetention;
  const speed = Math.hypot(along, across) * retained;
  const inward = Math.max(
    -slope + 0.1,
    Math.min(0.5, recovery.inwardSpeed / speed),
  );
  const forward = speed / Math.hypot(1, inward);
  return {
    side,
    incoming,
    railLateral: side * frame.bounds.max,
    forwardAcceleration: (forward - along) / dt,
    lateralAcceleration: (-side * (inward * forward + across)) / dt,
  };
}

export function installCollector(runtime, track, recovery) {
  const { beginAdvance, finishAdvance } = runtime;
  let hit;
  runtime.beginAdvance = (state, input, dt, modifiers = {}) => {
    hit = null;
    const tube = track.tubeAt?.(state.distance);
    if (
      state.railRecovery &&
      (tube?.id !== state.railRecovery.id ||
        state.time >= state.railRecovery.until)
    )
      state.railRecovery = null;
    if (
      tube &&
      state.distance > tube.exitStart &&
      runtime.status().mode === 'magnetic' &&
      !runtime.pose(1)?.recovering
    ) {
      const collision = contact(track, state, recovery, dt);
      if (collision) {
        const { forwardAcceleration, lateralAcceleration } = collision;
        modifiers = {
          ...modifiers,
          surface: {
            ...modifiers.surface,
            forwardAcceleration,
            lateralAcceleration,
            grip: 0.05,
          },
        };
        if (!state.railRecovery)
          hit = { ...collision, shielded: modifiers.shield === true };
        state.railRecovery = {
          id: tube.id,
          until: state.time + recovery.duration,
        };
      }
      if (state.railRecovery && state.speed > 1) {
        const target = Math.atan2(
          -(state.lateral + 0.45 * state.lateralSpeed) * 2.5,
          Math.max(85, state.speed),
        );
        const steer =
          (input.steer ?? 0) + (state.heading - target) * recovery.yawRate;
        input = { ...input, steer: Math.max(-1, Math.min(1, steer)) };
      }
    }
    beginAdvance(state, input, dt, modifiers);
  };
  runtime.finishAdvance = (state) => {
    const events = finishAdvance(state);
    if (hit) {
      const { side, railLateral, incoming, shielded } = hit;
      const impact = racerImpact(incoming);
      const energyCost = shielded
        ? 0
        : impact.energyCost * recovery.energyScale;
      state.energy = Math.max(0, state.energy - energyCost);
      state.impact = Math.max(state.impact, impact.severity);
      events.push({
        type: 'impact',
        payload: {
          source: 'rail-contact',
          contactKind: 'rail',
          response: 'exit-nudge',
          side,
          railLateral,
          severity: impact.severity,
          energyCost,
          ...(shielded ? { shielded } : {}),
        },
      });
      hit = null;
    }
    return events;
  };
}
