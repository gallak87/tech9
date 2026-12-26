import { Matrix4 } from 'three';
import { indexedTriangles } from '../../physics/collision-world.js';
import kit from './district-solids.json' with { type: 'json' };

export const ORIEL_DISTRICT_FINGERPRINT = kit.fingerprint;

const decode = (encoded, Type) =>
  new Type(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)).buffer);

// The same placed masses protect every racer at either graphics setting.
// Regenerate with node tools/bake-oriel-district-solids.mjs after layout edits.
export function orielDistrictSolids(track) {
  if (track.geometryVersion !== kit.geometryVersion)
    throw new Error('Rebuild Oriel district solids for the current route');
  const triangles = [];
  for (const block of kit.blocks) {
    const positions = decode(block.positions, Float32Array);
    const indices = decode(block.indices, Uint16Array);
    for (const matrix of block.matrices) {
      const faces = indexedTriangles(
        positions,
        indices,
        { id: block.id, kind: 'structure' },
        new Matrix4().fromArray(matrix),
      );
      for (const face of faces) triangles.push(face);
    }
  }
  return triangles;
}
