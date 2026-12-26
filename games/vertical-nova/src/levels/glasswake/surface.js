// The painted strip and the ship centre use the same signed road coordinates.
export function surfAt(track, distance, lateral = 0) {
  const s =
    distance >= 0 && distance < track.length
      ? distance
      : ((distance % track.length) + track.length) % track.length;
  return (
    track.currents.find(
      ({ start, end, min, max }) =>
        s >= start && s < end && lateral >= min && lateral <= max,
    ) ?? null
  );
}
