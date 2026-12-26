import { gapLane } from './hazards.js';

export const AVOIDANCE = Object.freeze({
  version: 4,
  settle: 1.75,
  changeLead: 0.32,
  tightSpacing: 110,
  maxLead: 70,
  turnIn: 1.15,
});

// A pilot aims for the gap the storm will leave at arrival. Turn slightly
// before a following gate to allow for the hull's steering response.
export function createHazardPlanner(track, zones) {
  const rules = AVOIDANCE;
  const debris = zones.find((zone) => zone.kind === 'debris');
  // The pair at the centre of the debris field shares its safe channel.
  // Line up at the first incoming load and track its sway to the far end.
  const rows = zones
    .filter((zone) => zone === debris || zone.distance !== debris.distance)
    .map((row, index, gates) => {
      // Closely spaced turns need the next steering input before crossing.
      // Hold the current opening longer through a wider break.
      const spacing = gates[index + 1]?.distance - row.distance;
      const anticipation =
        spacing < 200 ? Math.min(1, rules.tightSpacing / spacing) : 0;
      return { row, anticipation, radius: row.halfLength ?? 16 };
    });
  return (
    state,
    { laneSpeedLimit = track.aiLaneSpeedLimit, hazardLead = 0 } = {},
  ) => {
    const s = state.distance % track.length;
    const lap = Math.floor(state.distance / track.length) + 1;
    const speed = Math.max(45, state.speed);
    for (const { row, anticipation, radius } of rows) {
      const gap = row.distance - s;
      const handoff = anticipation
        ? Math.min(rules.maxLead, speed * rules.changeLead) * anticipation
        : -radius;
      if (gap < handoff) continue;
      if (gap > radius + 650) return null;
      if (
        track.jumps.some(
          (jump) =>
            s >= jump.takeoff - jump.launchAlignment && s < jump.landingStart,
        )
      )
        return null;
      const arrival =
        state.time + Math.max(0, gap - (row.halfLength ?? 0)) / speed;
      const target = gapLane(row, arrival, lap);
      const travel = Math.max(Math.abs(state.lateral - target), 13);
      const lead = travel / laneSpeedLimit + rules.settle + hazardLead;
      if (gap > radius + speed * lead) return null;
      return { lane: row === debris ? target : target * rules.turnIn };
    }
    return null;
  };
}
