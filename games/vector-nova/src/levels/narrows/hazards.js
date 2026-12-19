import { headingExtents } from '../../physics/hull.js';

// Side is the blocked half in the active deck's own lateral coordinates.
export const hazardRules = Object.freeze([
  Object.freeze({
    id: 'tower-arc',
    panelId: 'viaduct',
    landmark: 'tower',
    offset: 300,
    upper: true,
    side: 1,
  }),
  Object.freeze({
    id: 'dragon-arc',
    panelId: 'junction',
    landmark: 'dragon',
    offset: 510,
    upper: false,
    side: -1,
  }),
]);

function hazardOnLap(track, rule, lap) {
  return {
    ...rule,
    upper: lap % 2 ? !rule.upper : rule.upper,
    distance: track.landmarks[rule.landmark] + rule.offset,
  };
}

export function hazardAtPanel(track, panelId, distance) {
  const rule = hazardRules.find((entry) => entry.panelId === panelId);
  const lap = Math.max(0, Math.floor(distance / track.length));
  return rule ? hazardOnLap(track, rule, lap) : null;
}

export function crossedHazard(
  track,
  previousDistance,
  state,
  upper,
  previousLateral = state.lateral,
) {
  const travel = state.distance - previousDistance;
  if (travel <= 0) return null;
  // The open start of this interval avoids a second hit on the tick after
  // reaching the exact station. Never wrap the endpoints independently.
  const lap = Math.max(0, Math.floor(state.distance / track.length));
  for (const rule of hazardRules) {
    const station = track.landmarks[rule.landmark] + rule.offset;
    const crossing = station + lap * track.length;
    if (previousDistance >= crossing || state.distance < crossing) continue;
    const hazard = hazardOnLap(track, rule, lap);
    if (upper !== hazard.upper) continue;
    const t = (crossing - previousDistance) / travel;
    const x = previousLateral + (state.lateral - previousLateral) * t;
    const radius = headingExtents(state.heading).lateral;
    if (rule.side * x > -radius && rule.side * x < track.width / 2 + radius)
      return hazard;
  }
  return null;
}
