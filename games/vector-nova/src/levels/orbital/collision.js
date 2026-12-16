import { collectProductionSolids } from '../../physics/production-solids.js';
import { indexedTriangles } from '../../physics/collision-world.js';
import { createGantryParts } from './environment/gantries.js';
import { buildOrbitalSolids } from './track/solids.js';

function gantrySolids(track) {
  const parts = createGantryParts(track);
  const triangles = [];
  for (const { geometry, matrix, material, detail, collar } of parts.entries) {
    if (detail || ['induction', 'amber', 'interior'].includes(material))
      continue;
    const positions = geometry.attributes.position;
    const indices =
      geometry.index?.array ??
      Array.from({ length: positions.count }, (_, i) => i);
    triangles.push(
      ...indexedTriangles(
        positions.array,
        indices,
        { id: 'gantry-' + collar, kind: 'structure' },
        matrix,
      ),
    );
  }
  parts.dispose();
  return triangles;
}

export function createOrbitalCollisionWorld({ track, shape }) {
  return collectProductionSolids({
    track,
    id: 'orbital-transfer-solids',
    geometryId: shape ? 'transfer-blockout-v1' : 'transfer-collars-v1',
    fullDeck: true,
    road: buildOrbitalSolids(track, { shape }),
    additionalTriangles: shape ? [] : gantrySolids(track),
    select({ userData: { kind } }) {
      if (kind === 'rail') return { kind, roadBoundary: true };
      if (kind === 'deck' || kind === 'structure') return { kind };
      return null;
    },
  });
}
