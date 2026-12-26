import { createLifetime } from '../../../core/lifecycle.js';
import { addCutSignals } from '../../../events/eliminator-road.js';
import { buildGlasswakeRoad } from '../../glasswake/track/production.js';

export function buildFractureRoad({ track, shape = false }) {
  const life = createLifetime();
  try {
    // Paint the two pack lane dividers in the glass at their original
    // positions. Separate ribbons disappear into the deck on steep banks.
    const road = life.own(
      buildGlasswakeRoad(track, {
        shape,
        laneDashes: {
          offset: track.width / 6,
          repeat: 36,
          center: 18.5,
          length: 7,
        },
      }),
    );
    const signals = addCutSignals(
      track,
      road.group,
      life,
      road.materials.structure,
      {
        shape,
        offset: 2.1,
      },
    );
    road.materials.cut = signals.material;
    return {
      ...road,
      update: signals.update,
      dispose: () => life.dispose(),
    };
  } catch (error) {
    life.dispose();
    throw error;
  }
}
