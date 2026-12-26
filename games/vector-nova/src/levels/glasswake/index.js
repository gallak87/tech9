import { lipClearance, roadChase } from '../../camera/chase-profile.js';
import { createGlasswakeCollisionWorld } from './collision.js';
import { createDevices } from './devices.js';
import { createGlasswakeTrack, buildGlasswakeRoad } from './track/index.js';
import { createGlasswakeEnvironment } from './environment/index.js';
import { createGlasswakeCosmos } from './cosmos/index.js';
import { createGlasswakeRuntime } from './runtime.js';
import { createGlasswakeOverlay } from './overlay.js';
import { createGlasswakeAudio } from './audio.js';

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '1.0.0-comet-expedition',
    audio: {
      environment: shape
        ? undefined
        : (context, bus) => createGlasswakeAudio(context, bus, { track }),
    },
    playtests: {
      jump: {
        scenario: 'jump1-approach',
        cases: ['jump1', 'jump2'].flatMap((id, i) =>
          ['approach', 'success', 'short', 'boost', 'landing'].map((stage) => ({
            id: id + '-' + stage,
            scenario: id + '-' + stage,
            label: (i ? 'Breakaway' : 'Solar Scar') + ' · ' + stage,
          })),
        ),
        label: 'Jump collision playtest',
        description:
          'Reset manually between launches to check contact with the road and cliffs.',
        automaticRecovery: false,
      },
    },
    createCollisionWorld: shape ? undefined : createGlasswakeCollisionWorld,
    racing: { createDevices, createMotion: createGlasswakeRuntime },
    renderer: {
      world: shape ? 'glasswake-shape' : 'glasswake-comet',
      background: '#050b1c',
      fog: { color: '#102347', density: shape ? 0 : 0.00014 },
      bloomStrength: 0.08,
      bloomThreshold: 1.1,
      reflectionFar: 6400,
      near: 0.52,
      sunShadowExtent: 162,
      sunShadowSize: 1536,
      sunShadowIntensity: 0.58,
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(3.5, 11, 5.65, 16),
      lookAhead: (_t, s) => 35 - Math.min(24, (s.speed ?? 0) * 0.14),
      jumpPreview: {
        distance: 295,
        ramp: 295,
        minHeight: lipClearance,
        height: 20.05,
        back: 24.5,
        lookAhead: (_t, s) => 24 - Math.min(24, (s.speed ?? 0) * 0.14),
        aim: 0,
        repeatEachLap: true,
      },
      flightViewScale: 0.82,
      flightChaseBlend: 0.72,
      portraitAspect: 0.64,
      maxPortraitScale: 1.5,
    },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    createTrack: () => (track = createGlasswakeTrack()),
    createRoad: ({ track, settings }) =>
      buildGlasswakeRoad(track, { shape, settings }),
    createEnvironment: (context) =>
      createGlasswakeEnvironment({ ...context, shape }),
    createBackdrop: (options) =>
      createGlasswakeCosmos({ ...options, shape, track }),
    createRuntime: createGlasswakeRuntime,
    createOverlay: createGlasswakeOverlay,
  };
}
