import { createFlightModel } from '../../physics/flight.js';
import { sampleVesperSurface, VESPER_SAP_SEVERITY } from './surface.js';
import { HAZARD_SURFACE_RULES } from '../../physics/hazard-surface.js';

export const VESPER_FLIGHT = createFlightModel({
  gravity: 26,
  missBelow: 76,
  railHeight: { 'crown-leap': 1.2 },
});
export function vesperGroundOptions(track, state) {
  const surface = sampleVesperSurface(track, state);
  return { surface, pace: track.pace };
}
export function createVesperRuntime(context) {
  const { track } = context;
  const runtime = VESPER_FLIGHT.createRuntime(context, {
    testLaunch: Boolean(context.playtest),
    forgivingContacts: Boolean(context.collisionWorld),
    id: 'vesper-forest-flight',
    version: 4,
    rulesId: `vesper-rules-5:${JSON.stringify({ revision: track.revision, pace: track.pace, rules: VESPER_FLIGHT.rules, jumps: track.jumps, zones: track.sapZones, hazard: HAZARD_SURFACE_RULES, severity: VESPER_SAP_SEVERITY })}`,
    groundOptions: ({ state }) => vesperGroundOptions(track, state),
  });
  let surface = { id: 'resin', zone: null, drag: 0 };
  function finishSurface(state, events) {
    const motion = runtime.status();
    const next =
      motion.mode === 'magnetic'
        ? sampleVesperSurface(track, state)
        : { id: 'air', zone: null, drag: 0 };
    if (next.id !== surface.id || next.zone !== surface.zone)
      events.push({
        type: 'surface-change',
        payload: {
          from: surface.id,
          to: next.id,
          zone: next.zone,
          drag: next.drag,
        },
      });
    surface = next;
    return events;
  }
  return {
    ...runtime,
    aiHazardPlan(state, { hazardLead = 0 } = {}) {
      const s = ((state.distance % track.length) + track.length) % track.length;
      const look = Math.max(140, state.speed * (1.25 + hazardLead));
      const zone = track.sapZones.find((z) => s < z.end && s >= z.start - look);
      if (!zone) return null;
      // Hold the short line if already approaching on that side. The wider
      // arc leaves room for rivals to pass without crossing the wet tongue.
      const inside = zone.insideCenter;
      const nearInside =
        inside != null && Math.sign(inside) * state.lateral > 6;
      return { lane: nearInside ? inside : zone.resinCenter };
    },
    readFrame() {
      return { ...runtime.readFrame(), surface: { ...surface } };
    },
    advance(state, input, dt, modifiers) {
      return finishSurface(state, runtime.advance(state, input, dt, modifiers));
    },
    ...(runtime.finishAdvance
      ? {
          finishAdvance(state) {
            return finishSurface(state, runtime.finishAdvance(state));
          },
        }
      : {}),
    reset(args) {
      runtime.reset(args);
      surface =
        runtime.status().mode === 'magnetic'
          ? sampleVesperSurface(track, args.state)
          : { id: 'air', zone: null, drag: 0 };
    },
    snapshot() {
      return { ...runtime.snapshot(), surface: { ...surface } };
    },
    restore(data) {
      runtime.restore(data);
      surface = { ...(data.surface ?? { id: 'resin', zone: null, drag: 0 }) };
    },
  };
}
