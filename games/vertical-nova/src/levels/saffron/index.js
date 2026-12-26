import { roadChase } from '../../camera/chase-profile.js';
import { saffronAudio } from './sound.js';
import { createDevices } from './devices.js';
import { createSaffronCollisionWorld } from './collision.js';
import { createSaffronTrack } from './track/model.js';
import { createSaffronRoad } from './track/road.js';
import { createSaffronEnvironment } from './environment/index.js';
import { createSaffronBackdrop } from './backdrop/index.js';
import {
  createSaffronRuntime,
  createSaffronOverlay,
  SAFFRON_RULES,
} from './runtime.js';

export default function createLevel({ shape = false }) {
  let course, focusPoints;
  return {
    audio: shape ? undefined : saffronAudio(() => course),
    version: '0.7.0-saffron-excavation',
    renderer: {
      world: shape ? 'saffron-shape' : 'saffron-leviathan',
      racingSubjects: shape
        ? undefined
        : {
            positions: () => focusPoints,
            radius: 158,
            fadeStart: 1550,
            fadeEnd: 2200,
          },
      background: '#b7a4a2',
      fog: { color: '#efc6aa', density: 0.00038 },
      bloomStrength: 0.14,
      bloomThreshold: 1.12,
      fillHeight: 28,
      reflectionFar: 2600,
      sunShadowExtent: 325,
      sunShadowRadius: 1.35,
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(3.5, 10.5, 6.5, 12.5),
      lookAhead: 47,
      jumpPreview: { distance: 340, height: 20, back: 29, repeatEachLap: true },
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.54, top: 0.76 },
      portraitAspect: 0.64,
      maxPortraitScale: 1.5,
    },
    practiceSectionsUntimed: true,
    railContactSparks: true,
    createTrack: () => (course = createSaffronTrack()),
    createCollisionWorld: createSaffronCollisionWorld,
    createDynamics: async ({ collisionWorld }) => {
      const { createRapierWorld } =
        await import('../../physics/rapier-world.js');
      return createRapierWorld({
        collisionWorld,
        gravity: SAFFRON_RULES.gravity,
      });
    },
    playtests: {
      jump: {
        scenario: 'jump-playtest',
        label: 'SECOND VERTEBRA · JUMP CONTACT TEST',
        automaticRecovery: false,
        cases: [
          {
            id: 'clean-first',
            label: 'First vertebra clean launch',
            scenario: 'jump1-success',
          },
          {
            id: 'clean-second',
            label: 'Second vertebra clean launch',
            scenario: 'jump2-success',
          },
          {
            id: 'approach',
            label: 'Second vertebra approach',
            scenario: 'jump-playtest',
          },
          {
            id: 'short-fall',
            label: 'Short launch / terrain contact',
            scenario: 'jump2-short',
          },
        ],
        description:
          'Choose the second vertebra approach or a short launch into terrain. W / Shift drive; A/D steer. Falls and contacts continue until R repeats the selected case. Untimed solo practice.',
      },
    },
    createRoad: (context) => createSaffronRoad(context, { shape }),
    createEnvironment(context) {
      const environment = createSaffronEnvironment(context, { shape });
      focusPoints = environment.focusPoints;
      return environment;
    },
    createBackdrop: ({ settings, track = course }) =>
      createSaffronBackdrop({ settings, shape, track }),
    racing: { createDevices, createMotion: createSaffronRuntime },
    createRuntime: createSaffronRuntime,
    createOverlay: createSaffronOverlay,
  };
}
