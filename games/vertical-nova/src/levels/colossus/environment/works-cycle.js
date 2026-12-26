// The last drive pinion seats here on the first ascent of the powerhouse.
export const GEAR_ENGAGE = 8900;

// During a jump the game parks the race station on its lip. Drive the
// off-track machinery past that point using the hull, never the camera.
export function processStation(track, frame) {
  const s = frame.state?.distance ?? 0;
  if (s < 0 || !frame.ship?.group?.position) return s;
  const station = s % track.length;
  for (const jump of track.jumps)
    if (station >= jump.takeoff - 0.1 && station < jump.landingStart) {
      const f = track.sample(jump.takeoff - 1);
      return Math.max(
        s,
        s -
          station +
          jump.takeoff -
          1 +
          frame.ship.group.position.clone().sub(f.position).dot(f.tangent),
      );
    }
  return s;
}
