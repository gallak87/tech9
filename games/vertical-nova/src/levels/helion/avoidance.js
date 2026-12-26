import { HELION_FLARE_TIMING } from './thermal.js';
import { RACE_OPPONENTS } from '../../race/roster.js';

// Two parallel refuge lines let the field pass under the awning without
// funneling every pilot into one queue. Wraith needs clearance on both sides.
export const HELION_AI_RULES = Object.freeze({
  policy: 'forecast-flare:paired-refuge:keep-vault',
  shelteredLane: -13.5,
  outerLane: -21,
  wraithLane: -17,
  timing: HELION_FLARE_TIMING,
  settleSeconds: 0.8,
  minimumSpeed: 30,
  tailClearance: 4.5,
  launchApproach: 505,
  launchLane: 12,
  holdAfterLanding: 85,
});
const wrap = (value, length) => ((value % length) + length) % length;

function flareDuring(zone, from, to) {
  const { period, start, end } = HELION_FLARE_TIMING;
  const offset = zone.phase ?? 0;
  const first = Math.floor((from + offset) / period) * period - offset;
  return (
    (to >= first + start && from <= first + end) || to >= first + start + period
  );
}

export function createHelionHazardPlanner(track) {
  const zones = (track.thermalZones ?? [])
    .filter((zone) => ['furnace', 'eclipse', 'flare'].includes(zone.kind))
    .sort((a, b) => a.start - b.start);
  const rules = HELION_AI_RULES;
  const outer = new Set(
    RACE_OPPONENTS.filter((o) => o.lane < 0).map((o) => o.id),
  );
  return (state, { laneSpeedLimit = 9, hazardLead = 0 } = {}) => {
    const distance = wrap(state.distance, track.length);
    // Keep a supported approach on the same side as the hull: steering
    // across the divider to chase a Vector in the last 150 m is too late.
    // In pursuit, every AI actor stays on the continuous road.
    for (const jump of track.jumps ?? []) {
      const ahead = jump.takeoff - distance;
      if (
        ahead > rules.launchApproach ||
        distance > jump.landingStart + rules.holdAfterLanding
      )
        continue;
      if (track.pursuitPath) return { lane: -15 };
      if (state.lateral > 0 && (ahead > 0 || distance >= jump.landingStart)) {
        return { lane: rules.launchLane };
      }
      return { lane: outer.has(state.chassisId) ? -19 : -11 };
    }
    const lane =
      state.chassisId === 'wraith'
        ? rules.wraithLane
        : outer.has(state.chassisId)
          ? rules.outerLane
          : rules.shelteredLane;
    const speed = Math.max(rules.minimumSpeed, state.speed);
    const lead =
      (Math.max(Math.abs(lane - state.lateral), Math.abs(lane) + 4) /
        laneSpeedLimit +
        rules.settleSeconds +
        hazardLead) *
      speed;
    for (const zone of zones) {
      if (distance > zone.end + rules.tailClearance) continue;
      if (zone.start - distance > lead) continue;
      const from = state.time + Math.max(0, zone.start - distance) / speed;
      const to =
        state.time +
        Math.max(0, zone.end + rules.tailClearance - distance) / speed;
      if (zone.kind !== 'flare' || flareDuring(zone, from, to)) return { lane };
    }
    return null;
  };
}
