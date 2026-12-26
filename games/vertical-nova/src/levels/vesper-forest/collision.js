import { indexedTriangles } from '../../physics/collision-world.js';
import { collectProductionSolids } from '../../physics/production-solids.js';
import { makeCrownLake } from './environment/lake.js';
import { buildVesperSolids } from './track/road.js';

// A missed landing hits the actual water. Terrain cannot restore magnetism.
export function crownLakeTriangles() {
  const lake = makeCrownLake();
  try {
    return indexedTriangles(lake.attributes.position.array, lake.index.array, {
      id: 'crown-lake',
      kind: 'terrain',
    });
  } finally {
    lake.dispose();
  }
}

export function createVesperCollisionWorld({ track }) {
  return collectProductionSolids({
    track,
    id: 'vesper-forest-jump-solids',
    geometryId: 'cast-ribbon-v3-deck-owned-decals',
    fullDeck: true,
    additionalTriangles: crownLakeTriangles(),
    road: buildVesperSolids(track),
  });
}
