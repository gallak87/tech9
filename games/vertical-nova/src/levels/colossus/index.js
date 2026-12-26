import { roadChase } from '../../camera/chase-profile.js';
import { createColossusAudio } from './audio.js';
import { createColossusTrack } from './track/model.js';
import { createColossusRoad } from './track/road.js';
import { createColossusEnvironment } from './environment/index.js';
import { createWorksBackdrop } from './backdrop/index.js';
import { createColossusCollisionWorld } from './collision.js';
import { createColossusDynamics } from './dynamics.js';
import { createColossusRuntime } from './runtime.js';
import { createDevices } from './devices.js';
export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '2.0.0-colossus-wheel',
    renderer: {
      world: 'colossus',
      background: '#a7b3b9',
      fog: { color: '#a5b3ba', density: 0.00035 },
      bloomStrength: 0.072,
      bloomThreshold: 1.35,
      reflectionFar: 16000,
      fillHeight: 90,
      ambientOcclusion: { radius: 12, thickness: 4, blendIntensity: 0.78 },
      sunShadowExtent: 320,
      sunShadowNormalBias: 0.35,
      sunShadowBias: -0.00012,
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(4.75, 10.5, 7.5, 18),
      lookAhead: 58,
      flightViewScale: 0.85,
      flightChaseBlend: 0.65,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.62, top: 0.8 },
    },
    createTrack: () => (track = createColossusTrack()),
    audio: {
      environment: (context, bus) =>
        createColossusAudio(context, bus, { track }),
    },
    createRoad: (c) => createColossusRoad({ ...c, shape }),
    createEnvironment: (c) => createColossusEnvironment({ ...c, shape }),
    createBackdrop: (context) => createWorksBackdrop({ ...context, shape }),
    createCollisionWorld: createColossusCollisionWorld,
    createDynamics: createColossusDynamics,
    createRuntime: createColossusRuntime,
    racing: { createDevices, createMotion: createColossusRuntime },
    effects: { refinedSparks: !shape },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    playtests: {
      jump: {
        scenario: 'die-transfer-approach',
        label: 'COLOSSUS / MACHINERY PLAYTEST',
        automaticRecovery: false,
        description:
          'W / Shift drive. A/D steer. R repeats. Normal Practice retains automatic recovery.',
        cases: [
          ['die-transfer', 'Stamping Pit'],
          ['gantry-flight', 'The Great Lift'],
          ['ejector', 'Horizontal ejector'],
          ['ejector-two', 'Reverse ejector'],
          ['press', 'Working presses'],
          ['press-impact', 'Deliberate press impact'],
          ['ejector-impact', 'Deliberate ejector impact'],
          ['crossfeed', 'Crossfeed grinders'],
          ['screw', 'Screw feed wall roll'],
          ['auger', 'Reverse auger'],
          ['dive', 'Discharge dive'],
          ['rise', 'Counterweight ascent'],
          ['cooling', 'Cooling drum reversals'],
          ['headstock', 'Headstock hairpin'],
          ['gravel', 'First bucket'],
          ['rockslide', 'Slipping rock face'],
          ['breaker', 'Last bucket'],
          ['breaker-impact', 'Deliberate boulder collision'],
          ['finish', 'Lap seam'],
        ].map(([id, label]) => ({
          id,
          label,
          scenario: id.endsWith('-impact') ? id : id + '-approach',
        })),
      },
    },
  };
}
