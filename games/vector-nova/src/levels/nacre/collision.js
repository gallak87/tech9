import { collectProductionSolids } from '../../physics/production-solids.js';
import { buildNacreTrack } from './track/production.js';

export function createNacreCollisionWorld({ track }) {
  return collectProductionSolids({
    track,
    id: 'nacre-jump-solids',
    geometryId: 'divided-sea-v2',
    fullDeck: true,
    road: buildNacreTrack(track),
    select(object) {
      if (object.userData.drivingSurface) return { kind: 'deck' };
      // A grazing wing can touch the fin, its shoe and the footing in one
      // pass. Keep all three on the same continuous receiving boundary.
      if (
        /curb|containment fins|gill spines|fin footing|rail shoes/.test(
          object.name,
        )
      )
        return { kind: 'rail', roadBoundary: true };
      if (
        /running bed|hull cheeks|deep keel|under-ribs|support shoulders|catch engineering|forked ceramic shoulders|end diaphragms|pearl beacons/.test(
          object.name,
        )
      )
        return { kind: 'structure' };
      return null;
    },
  });
}
