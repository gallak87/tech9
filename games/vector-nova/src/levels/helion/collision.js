import { collectProductionSolids } from '../../physics/production-solids.js';
import { buildHelionRoad } from './track/index.js';

export function createHelionCollisionWorld({
  track,
  additionalTriangles = [],
}) {
  return collectProductionSolids({
    track,
    id: 'helion-jump-solids',
    geometryId: additionalTriangles.length
      ? 'production-corridors-with-canopies-v1'
      : 'production-corridors-v1',
    additionalTriangles,
    road: buildHelionRoad(track),
    uvScale: 16,
    select(object) {
      if (
        additionalTriangles.length &&
        /vault ceramic shoulder marker|vault amber marker crown/i.test(
          object.name,
        )
      )
        return { kind: 'structure' };
      if (object.userData.drivingSurface) return { kind: 'deck' };
      if (/graphite curbs|edge service caps/i.test(object.name))
        return { kind: 'rail', roadBoundary: true };
      if (
        /slab edges and underside|load spines|feather root|root clamps|support pier|pier lattice|cantilever truss roots|support collar|shield anchor load braces|vault lip|receiving deck root/i.test(
          object.name,
        )
      )
        return { kind: 'structure' };
      return null;
    },
  });
}
