import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../../../track/geometry.js';

// Keep the magnetic and rendered triangles close to the swept surface on
// rapid roll changes. The same transverse grid seats the moving rib faces.
export const deckStep = 6.5;

// Preserve the lap-wide station grid shared by the fixed apertures, moving
// lattice and contact shadows. Only the rows touching a lip shrink to fit.
export function orbitalRuns(track, spacing = 4) {
  const interval = track.length / Math.ceil(track.length / spacing);
  const runs = [];
  for (const [start, end] of track.supportedRuns ?? [[0, track.length]]) {
    const first = Math.ceil(start / interval) * interval;
    const last = Math.floor(end / interval) * interval;
    for (const [a, b] of [
      [start, first],
      [first, last],
      [last, end],
    ]) {
      if (b - a < 1e-6) continue;
      // Avoid an extra row from roundoff at an exact multiple.
      runs.push({ start: a, end: b, step: interval + 1e-8 });
    }
  }
  return runs;
}

export function orbitalSweep(track, profile, options = {}, keep) {
  const parts = orbitalRuns(track, options.step).map((run) => {
    const geometry = sweepGeometry(track, profile, { ...options, ...run });
    if (keep) {
      const indices = [];
      const { roadCoord } = geometry.attributes;
      const faces = geometry.index.array;
      for (let i = 0; i < faces.length; i += 6) {
        const s = (roadCoord.getX(faces[i]) + roadCoord.getX(faces[i + 1])) / 2;
        if (keep(s)) indices.push(...faces.subarray(i, i + 6));
      }
      geometry.setIndex(indices);
    }
    return geometry;
  });
  if (parts.length === 1) return parts[0];
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}
