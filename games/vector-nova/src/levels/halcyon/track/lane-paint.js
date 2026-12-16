import * as THREE from 'three';
import { createSurfaceProjector } from '../../../pickups/surface-projector.js';

// A rigid tangent-frame dash clips the broad road triangles on climbs and
// bank transitions. Clip the original paint footprints to that exact skin.
export function createLanePaintGeometry(track, surface) {
  const projector = createSurfaceProjector(track, [
    { geometry: surface, matrixWorld: new THREE.Matrix4() },
  ]);
  const footprints = [];
  for (let distance = 12; distance < 420; distance += 21)
    for (const lateral of [-4.7, 4.7])
      footprints.push([
        [lateral - 0.06, distance - 3.1],
        [lateral + 0.06, distance - 3.1],
        [lateral + 0.06, distance + 3.1],
        [lateral - 0.06, distance + 3.1],
      ]);
  try {
    // Expansion seals sit at 8 mm; paint must clear them at dash crossings.
    return projector.geometry(footprints, 0.012);
  } finally {
    projector.dispose();
  }
}

// The split viaduct has unequal sweep steps on either side of the jump.
// Clip each marking to the actual triangle under it, including the expansion
// joints at the circuit seam. The projector never spans the empty air.
export function createViaductMarkings(track, surface) {
  const projector = createSurfaceProjector(track, [
    { geometry: surface, matrixWorld: new THREE.Matrix4() },
  ]);
  const seals = [],
    thresholds = [],
    approach = [],
    optics = [];
  function bar(target, s, x, width, length) {
    const a = x - width / 2,
      b = x + width / 2,
      c = s - length / 2,
      d = s + length / 2;
    target.push([
      [a, c],
      [b, c],
      [b, d],
      [a, d],
    ]);
  }
  for (let s = 0; s < track.length; s += 36)
    bar(seals, s, 0, track.width - 0.04, 0.078);

  for (const { takeoff: t, landingStart: r } of track.jumps) {
    // A pair of painted winglets progressively narrows the recommended line
    // after the Vector pad. Keep the lane centre empty all the way to the lip.
    for (const side of [-1, 1]) {
      for (const [d, x] of [
        [47, 8],
        [35, 7],
        [24, 6],
        [13, 5],
      ]) {
        const a = t - d;
        const wing = (at, length) => [
          [12 * side, at],
          [x * side, at + 4],
          [x * side, at + 4 + length],
          [12 * side, at + length],
        ];
        approach.push(wing(a, 1.65));
        optics.push(wing(a + 2.2, 0.32));
      }
      // Piano-key threshold and tapered paired touchdown bars at the receiver.
      for (let i = 0; i < 7; i++)
        bar(thresholds, r + 4.6, side * (1.55 + 1.68 * i), 1.02, 7.4);
      for (let i = 0; i < 5; i++)
        bar(thresholds, r + 17 + i * 15, side * 11.35, 1.18 - i * 0.19, 8);
      for (let i = 0; i < 8; i++)
        bar(approach, t - 2.3, side * (0.85 + 1.64 * i), 1.24, 1.9);
    }
    bar(optics, t - 0.7, 0, 25.9, 0.27);
    bar(thresholds, r + 0.44, 0, 25.9, 0.38);
  }
  try {
    return {
      seals: projector.geometry(seals, 0.008),
      approach: projector.geometry(approach, 0.022),
      thresholds: projector.geometry(thresholds, 0.022),
      optics: projector.geometry(optics, 0.022),
    };
  } finally {
    projector.dispose();
  }
}
