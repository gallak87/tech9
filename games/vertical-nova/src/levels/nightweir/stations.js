// Along-course metres. The grid stays on emergency lighting until first spin-up.
export const POWER = Object.freeze({
  first: 490,
  train: 2700,
  station: 5250,
  works: 8750,
  turbine: 10300,
  locks: 15100,
  harbor: 17150,
  ferry: 18600,
});

// The simulation holds distance at takeoff until contact. Advance the city
// along the straight flight corridor without granting any race progress.
export function physicalDistance(track, distance, position) {
  if (!position) return distance;
  const jump = track.jumps.find((j) => Math.abs(j.takeoff - distance) < 1);
  if (!jump) return distance;
  const { position: p, tangent } = track.sample(jump.takeoff);
  const dx = (position.x ?? position[0]) - p.x;
  const dz = (position.z ?? position[2]) - p.z;
  const along =
    (dx * tangent.x + dz * tangent.z) / Math.hypot(tangent.x, tangent.z);
  if (!Number.isFinite(along)) return distance;
  return (
    jump.takeoff +
    Math.max(
      0,
      Math.min(
        jump.landingEnd - jump.takeoff,
        along < jump.gap
          ? (along / jump.gap) * (jump.landingStart - jump.takeoff)
          : jump.landingStart -
              jump.takeoff +
              (along - jump.gap) / Math.hypot(tangent.x, tangent.z),
      ),
    )
  );
}

export function basinsFor(track) {
  let start = -4200;
  return [
    240,
    1020,
    2050,
    2780,
    4900,
    6050,
    7400,
    8800,
    10270,
    12200,
    13300,
    14050,
    15500,
    16770,
    track.length,
  ].map((s, i, list) => {
    const p = track.sample(s).position;
    const end = i === list.length - 1 ? p.z + 6500 : p.z;
    const y = i === list.length - 1 ? 0 : Math.max(0, p.y - (i ? 95 : 18));
    const basin = { start, end, left: -4900, right: 4900, y };
    start = end;
    return basin;
  });
}
