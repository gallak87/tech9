import { roadChase } from '../../camera/chase-profile.js';
import { createOrielAudio } from './audio.js';
import { createOrielTrack, createOrielRoad } from './track/index.js';
import { createOrielRuntime } from './runtime.js';
import { createOrielCollisionWorld } from './collision.js';
import { createDevices } from './devices.js';
import { createOrielEnvironment } from './environment/index.js';
import { createOrielBackdrop } from './backdrop/index.js';

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    audio: {
      environment: (context, bus) => createOrielAudio(context, bus, { track }),
    },
    version: '2.0.0-oriel-canals',
    playtests: {
      jump: {
        scenario: 'jump1-success',
        label: 'Oriel transfer playtest',
        description: 'Production contacts; reset manually between launches.',
        automaticRecovery: false,
        cases: [
          { id: 'terrace', label: 'Terrace flight', scenario: 'jump1-success' },
          {
            id: 'sunline',
            label: 'Sunline transfer',
            scenario: 'jump2-success',
          },
        ],
      },
    },
    racing: { createDevices, createMotion: createOrielRuntime },
    renderer: {
      world: shape ? 'oriel-shape' : 'oriel-inward-world',
      // At the opposite wall (2 km), a 24-bit depth step is now 12 cm
      // instead of 1.2 m. The cockpit has its own close-range camera.
      near: 2,
      background: '#b5c7bc',
      fog: { color: '#b7d1e3', density: 0.000354 },
      bloomStrength: 0.045,
      bloomThreshold: 1.8,
      reflectionFar: 6000,
      sunShadowExtent: 190,
      ambientOcclusion: { radius: 3, thickness: 1.2, blendIntensity: 0.48 },
    },
    camera: {
      preserveFlightView: true,
      // The islands change the usable width of the same planar deck.
      chaseUsesSurface: false,
      ...roadChase(3.8, 11.5, 7, 17),
      lookAhead: 56,
      jumpPreview: { distance: 180, height: 13, back: 27 },
      safeFrame: { left: -0.6, right: 0.6, bottom: -0.79, top: 0.55 },
      portraitAspect: 0.64,
      maxPortraitScale: 1.4,
    },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    createTrack() {
      track = createOrielTrack();
      return track;
    },
    createRoad: ({ track, settings }) =>
      createOrielRoad(track, { shape, settings }),
    createEnvironment: (context) =>
      createOrielEnvironment({ ...context, shape }),
    createBackdrop: createOrielBackdrop,
    createRuntime: createOrielRuntime,
    createCollisionWorld: shape ? undefined : createOrielCollisionWorld,
  };
}
