import { DEBRIS_RULES, spillwayLane } from './debris-motion.js';

export { sampleDebris } from './debris-motion.js';

const layouts = new WeakMap();
export const HAZARD_RULES = Object.freeze({
  version: 4,
  debris: DEBRIS_RULES,
  first: Object.freeze({
    core: 4.05,
    offset: DEBRIS_RULES.firstPair,
    drift: 0.91,
  }),
  late: Object.freeze({
    core: 4.45,
    offset: DEBRIS_RULES.latePair,
    drift: 1.13,
  }),
  sway: 0.65,
  skirt: 3.2,
});

export function hazardZones(track) {
  if (!layouts.has(track)) {
    const { esses, hairpin, spillway } = track.landmarks;
    const cyclone = (hairpin + spillway) / 2;
    // Positive lateral goes left. A pair frames the suggested lane. For a
    // single, keep just the indicated flank and let drivers pass either way.
    const row = (id, distance, gap, phase, flank = 0) =>
      Object.freeze({
        id,
        kind: 'vortex',
        distance,
        gap,
        phase,
        flank,
        count: flank ? 1 : 2,
      });
    layouts.set(
      track,
      Object.freeze([
        // Sweep across the S-bend, with a longer break for Wheat Bank.
        row('freight-a', 284, -8.8, 0.7),
        row('freight-b', 382, -3.2, 1.8, 1),
        row('freight-c', 474, 0, 2.4),
        row('freight-d', 564, 4.2, 3.1, -1),
        row('freight-e', 692, 7.6, 4.3, 1),
        row('freight-f', 780, 8.8, 5.5),
        // Offset single funnels mark the changes of line between each pair.
        // Keep the two Berm pickups clear through the middle switch.
        row('ridge-a', esses + 85, 0, 1.5),
        row('ridge-b', esses + 190, 5, 2.6, -1),
        row('ridge-c', esses + 295, 6.2, 3.7),
        row('ridge-d', esses + 400, -1.7, 4.2, 1),
        row('ridge-e', esses + 505, -8.8, 5.1),
        row('ridge-f', esses + 680, -1.3, 0.8, -1),
        row('ridge-g', esses + 810, 8.8, 2.1),
        row('ridge-h', esses + 945, 0.3, 3.2, 1),
        row('ridge-i', esses + 1085, -8.2, 4.6),
        row('cyclone', cyclone, null, 0),
        Object.freeze({
          id: 'spillway',
          kind: 'debris',
          distance: cyclone,
          halfLength: 387.5,
        }),
      ]),
    );
  }
  return layouts.get(track);
}

export function gapLane(zone, time, lap) {
  if (zone.gap == null) return spillwayLane(time, lap);
  const { drift } = lap > 1 ? HAZARD_RULES.late : HAZARD_RULES.first;
  const shift = HAZARD_RULES.sway * Math.sin(zone.phase + time * drift);
  return (lap > 1 ? -zone.gap : zone.gap) + shift;
}

export function sampleVortex(zone, time, lap, index = 0) {
  const { core, offset } = lap > 1 ? HAZARD_RULES.late : HAZARD_RULES.first;
  const middle = gapLane(zone, time, lap);
  const spin = zone.flank
    ? lap > 1
      ? -zone.flank
      : zone.flank
    : index === 0
      ? -1
      : 1;
  return {
    ...zone,
    index,
    lateral: middle + spin * offset,
    core,
    skirt: core + HAZARD_RULES.skirt,
    spin,
  };
}
