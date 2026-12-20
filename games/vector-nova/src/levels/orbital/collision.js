import { Box3 } from 'three';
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
    geometryId: shape ? 'twin-blockout-v1' : 'open-catch-v1',
    // Include both complete 393 m approach masts, even on an axis-aligned
    // jump where the default corridor would slice through each outboard leg.
    corridors: track.jumps.map(({ takeoff, landingEnd }) => {
      const box = new Box3();
      for (let s = takeoff - 70; s <= landingEnd + 50; s += 5)
        box.expandByPoint(track.sample(s).position);
      box.expandByScalar(72);
      box.min.y -= 90;
      box.max.y += 40;
      return box;
    }),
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
