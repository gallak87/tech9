import { createSundiverBore } from './sundiver.js';
import { createReceiverMasts } from './receivers.js';
import { collectProductionSolids } from '../../physics/production-solids.js';
import { createRavelRoad } from './track/road.js';

export function createRavelCollisionWorld({ track }) {
  const deck = createRavelRoad({ track, collisionOnly: true });
  const masts = createReceiverMasts(track);
  const bore = createSundiverBore(track);
  deck.group.add(masts.group, bore.group);
  return collectProductionSolids({
    track,
    id: 'ravel-sail-solids',
    geometryId: 'ravel-fairleads-bore-v4-8m-across-live-bays-analytic',
    fullDeck: true,
    corridors: [track.bounds.clone().expandByScalar(400)],
    road: {
      group: deck.group,
      dispose() {
        bore.dispose();
        masts.dispose();
        deck.dispose();
      },
    },
    select(object) {
      if (object === bore.mesh) return { kind: 'structure' };
      // Adjacent braces share a contact cooldown on a glancing blow.
      if (object.parent === masts.group)
        return { kind: 'structure', id: 'ravel-paired-fairleads' };
      // Live membrane support is sampled at each actor's own simulation clock.
      // A baked time-zero triangle must never override the moving road.
      if (object.userData.drivingSurface && !object.userData.deforming)
        return { kind: 'deck' };
      return null;
    },
  });
}
