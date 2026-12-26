// The three daylight louvres pass at different phases of the same slow cycle.
// Use signed road metres so the rush and the blind follow the same approach.
export function collectorStations(track) {
  return [185, track.landmarks.ceiling.s, track.landmarks.orchards.s + 1080];
}
export function collectorPhase(station, time) {
  return (Math.PI * 2 * time) / 8.4 + station * 0.021;
}
export function collectorPass(track, distance, time) {
  let nearest;
  for (const station of collectorStations(track)) {
    const offset = distance - station;
    const delta = offset - Math.round(offset / track.length) * track.length;
    if (nearest && Math.abs(nearest.distance) < Math.abs(delta)) continue;
    const phase = collectorPhase(station, time);
    nearest = { station, phase, sweep: 15 * Math.sin(phase), distance: delta };
  }
  return nearest;
}
