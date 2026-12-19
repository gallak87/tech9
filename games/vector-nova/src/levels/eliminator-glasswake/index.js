import { createEliminatorCourse } from '../../events/eliminator-course.js';
import { createGlasswakeBackdrop } from './backdrop.js';
import { createGlasswakeEliminatorTrack } from './track/model.js';
import { createGlasswakeEliminatorEnvironment } from './environment.js';

export default function createLevel() {
  return createEliminatorCourse({
    id: 'eliminator-glasswake',
    createTrack: createGlasswakeEliminatorTrack,
    createEnvironment: createGlasswakeEliminatorEnvironment,
    createBackdrop: createGlasswakeBackdrop,
    renderer: {
      world: 'glasswake-fracture',
      background: '#050b1c',
      fog: { color: '#102347', density: 0.00013 },
      reflectionFar: 6500,
      bloomStrength: 0.06,
      bloomThreshold: 1.15,
      sunShadowExtent: 180,
    },
    palette: {
      surface: '#afdae8',
      structure: '#284c68',
      edge: '#c0dce4',
      guide: '#d7c7a4',
    },
  });
}
