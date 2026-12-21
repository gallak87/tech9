import { worldspireAudio } from './sound.js';
import { mineralLayout } from './environment/mineral-layout.js';
import { createWorldspireTrack } from './track/model.js';
import { createWorldspireRoad } from './track/road.js';
import { createWorldspireRuntime, WORLDSPIRE_RULES } from './runtime.js';
import { createDevices } from './devices.js';
import { createWorldspireEnvironment } from './environment/index.js';
import { finishSpireLighting } from './environment/lighting.js';
import { createWorldspireBackdrop } from './backdrop/index.js';
import { createWorldspireCollisionWorld } from './collision.js';
// Large drops need a gentle camera pullback while the view still follows the
// road ahead; aiming straight at the low receiver hides the approaching world.
function jumpApproach(track, state, ordinary, height) {
  const jump = track.jumps.find(
    (j) => j.takeoff >= state.distance && j.takeoff - state.distance < 400,
  );
  if (!jump) return ordinary;
  const t = Math.max(
    0,
    Math.min(1, (400 - (jump.takeoff - state.distance)) / 315),
  );
  return ordinary + (height - ordinary) * t * t * (3 - 2 * t);
}

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '1.0.0-worldspire',
    audio: shape ? undefined : worldspireAudio(() => track, mineralLayout),
    renderer: {
      world: 'worldspire',
      background: '#b4c5cf',
      fog: { color: '#bac5c9', density: 0.00005 },
      bloomStrength: 0.035,
      bloomThreshold: 1.15,
      reflectionFar: 22000,
      fillHeight: 70,
      // The mineral shelves exceed the ordinary road-sized shadow footprint.
      // Keep nearby chamber returns and receiver supports in the same sunlight.
      sunShadowExtent: 600,
      sunShadowNormalBias: 0.1,
      sunShadowBias: -0.0004,
      // Mineral vertex colors already carry the retained contact-light bake.
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      chaseHeight: (track, state) => jumpApproach(track, state, 7.5, 23),
      chaseDistance: (track, state) => jumpApproach(track, state, 17, 33),
      lookAhead: (track, state) => jumpApproach(track, state, 67, 110),
      flightViewScale: 0.82,
      flightChaseBlend: 0.65,
      portraitAspect: 0.64,
      maxPortraitScale: 1.35,
      safeFrameInset: 0.08,
      safeFrame: (aspect) => ({
        left: -0.86,
        right: 0.86,
        bottom: aspect < 1 ? -0.48 : -0.6,
        top: 0.8,
      }),
    },
    createTrack() {
      track = createWorldspireTrack();
      return track;
    },

    createRoad(c) {
      const road = createWorldspireRoad({
        ...c,
        shape,
        renderer: c.view?.renderer,
      });
      finishSpireLighting(road.group);
      c.view?.registerStaticShadowCasters?.(road.group);
      return road;
    },
    createEnvironment: (c) => createWorldspireEnvironment({ ...c, shape }),
    createBackdrop: (c) => createWorldspireBackdrop({ ...c, shape }),
    createCollisionWorld: createWorldspireCollisionWorld,
    async createDynamics({ collisionWorld }) {
      const { createRapierWorld } =
        await import('../../physics/rapier-world.js');
      return createRapierWorld({
        collisionWorld,
        gravity: WORLDSPIRE_RULES.gravity,
      });
    },
    createRuntime: createWorldspireRuntime,
    racing: { createDevices, createMotion: createWorldspireRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    playtests: {
      jump: {
        scenario: 'crown-break-approach',
        label: 'WORLDSPIRE / FULL DESCENT',
        automaticRecovery: false,
        description:
          'Full descent. W / Shift drive, A/D steer, R repeats; F opens free camera.',
        cases: [
          ...['crown-break', 'heart-chasm', 'echo-chasm', 'root-gate'].flatMap(
            (id) => [
              {
                id: id + '-approach',
                label: id + ' approach',
                scenario: id + '-approach',
              },
              {
                id: id + '-launch',
                label: id + ' launch',
                scenario: id + '-launch',
              },
            ],
          ),
          {
            id: 'heart',
            label: 'The Great Fracture',
            scenario: 'heart-approach',
          },
          { id: 'shaft', label: 'Shaft entry', scenario: 'shaft-approach' },
          { id: 'coil', label: 'Inverted plunge', scenario: 'coil-approach' },
          { id: 'wall', label: 'Buried Meridian', scenario: 'wall-approach' },
          {
            id: 'finish',
            label: 'Root Gate finish',
            scenario: 'finish-approach',
          },
        ],
      },
    },
  };
}
