import { createEliminatorCourse } from '../../events/eliminator-course.js';
import { createGlasswakeCosmos } from '../glasswake/cosmos/index.js';
import { buildFractureRoad } from './track/road.js';
import { createGlasswakeEliminatorTrack } from './track/model.js';
import { createGlasswakeEliminatorEnvironment } from './environment.js';

export default function createLevel() {
  return createEliminatorCourse({
    id: 'eliminator-glasswake',
    createTrack: createGlasswakeEliminatorTrack,
    createEnvironment: createGlasswakeEliminatorEnvironment,
    createRoad: buildFractureRoad,
    // Reach the ring plane halfway through the last-place eliminations.
    createBackdrop: (options) =>
      createGlasswakeCosmos({ ...options, yaw: 151, duration: 102 }),
    renderer: {
      world: 'glasswake-fracture',
      background: '#050b1c',
      fog: { color: '#102347', density: 0.00013 },
      reflectionFar: 6500,
      bloomStrength: 0.06,
      bloomThreshold: 1.15,
      sunShadowExtent: 180,
      sunShadowSize: 1536,
      sunShadowIntensity: 0.58,
    },
  });
}
