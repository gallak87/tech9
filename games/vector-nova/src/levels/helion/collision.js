import { collectProductionSolids } from '../../physics/production-solids.js';
import { buildHelionRoad } from './track/index.js';

export function createHelionCollisionWorld({ track }) {
  return collectProductionSolids({
    track,
    id: 'helion-jump-solids',
    geometryId: 'eclipse-deck-and-canopies-v2',
    // Jump Drive can touch down along either curb anywhere on the lap.
    corridors: [track.bounds.clone().expandByScalar(50)],
    fullDeck: true,
    road: buildHelionRoad(track, { solids: true }),
  });
}
