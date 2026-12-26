// During flight the race clock keeps advancing while official metres stay at
// the lip. Follow the real hull along the flight axis, then along the slightly
// oblique shelf, for the mineral openings and their sound only.
export function physicalDistance(track, distance, position) {
  if (!position) return distance;
  const jump = track.jumps.find((j) => Math.abs(distance - j.takeoff) < 1);
  if (!jump) return distance;
  const { position: p, tangent: v } = track.sample(jump.takeoff);
  const { position: q, tangent: w } = track.sample(jump.landingStart);
  const x = position.x ?? position[0],
    z = position.z ?? position[2];
  const axis = (dx, dz) => dx * v.x + dz * v.z;
  const along = axis(x - p.x, z - p.z);
  const gap = axis(q.x - p.x, q.z - p.z);
  if (!Number.isFinite(along)) return distance;
  if (along < gap) {
    return (
      jump.takeoff +
      (jump.landingStart - jump.takeoff) * Math.max(0, along / gap)
    );
  }
  return Math.min(
    jump.landingEnd,
    jump.landingStart + (along - gap) / axis(w.x, w.z),
  );
}
