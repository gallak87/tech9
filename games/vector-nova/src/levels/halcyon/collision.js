import { collectProductionSolids } from '../../physics/production-solids.js';
import { buildHalcyonSolids } from './track/viaduct.js';
import { foundrySolids } from './environment/foundry.js';

export function createHalcyonCollisionWorld({ track }) {
  return collectProductionSolids({
    track,
    id: 'halcyon-foundry-solids',
    geometryId: 'foundry-viaduct-v2',
    fullDeck: true,
    road: buildHalcyonSolids(track),
    additionalTriangles: foundrySolids(track),
    select({ userData: { kind } }) {
      if (kind === 'rail') return { kind, roadBoundary: true };
      if (kind === 'deck' || kind === 'structure') return { kind };
      return null;
    },
  });
}
