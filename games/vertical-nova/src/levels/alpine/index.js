import { lipClearance, roadChase } from '../../camera/chase-profile.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { createAlpineTrack } from './track/model.js';
import { createAlpineRoad } from './track/road.js';
import { createAlpineRuntime, ALPINE_RULES } from './runtime.js';
import { createAlpineCollisionWorld } from './collision.js';
import { createAlpineSky } from './sky.js';
import { createAlpineWorld } from './environment/index.js';
import { createDevices } from './devices.js';
import { createChargeHint } from './hints.js';
import { createAlpineAudio } from './audio.js';

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '0.3.0-alpine',
    renderer: {
      world: 'alpine',
      background: '#b8d4eb',
      near: 0.55,
      fog: { color: '#b8d4eb', density: 0.00048 },
      sunShadowSize: 1536,
      sunShadowExtent: 155,
      sunShadowIntensity: 0.8,
      reflectionFar: 6500,
      bloomStrength: 0.115,
      bloomThreshold: 1.1,
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(3.5, 10.5, 6.4, 13.2),
      lookAhead: 51,
      jumpPreview: {
        distance: 270,
        minHeight: lipClearance,
        height: (_track, _state, jump) => (jump?.hero ? 22 : 17),
        back: 20,
      },
      flightChaseBlend: 0.68,
      flightViewScale: 0.76,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.62, top: 0.8 },
    },
    createTrack() {
      track = createAlpineTrack();
      return track;
    },
    createRoad: (c) => createAlpineRoad({ ...c, shape }),
    createEnvironment: (c) => createAlpineWorld({ ...c, shape }),
    createBackdrop: (c) => createAlpineSky({ ...c, shape }),
    createCollisionWorld: createAlpineCollisionWorld,
    async createDynamics({ collisionWorld }) {
      const { createRapierWorld } =
        await import('../../physics/rapier-world.js');
      return createRapierWorld({
        collisionWorld,
        gravity: ALPINE_RULES.gravity,
      });
    },
    createRuntime: createAlpineRuntime,
    racing: { createDevices, createMotion: createAlpineRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    createOverlay: shape ? undefined : createChargeHint,
    audio: shape
      ? undefined
      : {
          environment: (context, bus, { fetchAudio }) =>
            createCircuitAudio(context, bus, {
              createWorld: createAlpineAudio,
              track,
              fetchAudio,
              samples: {},
              flybys: [
                345,
                track.jumps[0].landingEnd + 1478,
                track.galleryStart - 35,
                track.finishDistance - 720,
              ],
            }),
        },
    playtests: {
      jump: {
        scenario: 'cornice-approach',
        label: 'Alpine Rush ski jumps',
        automaticRecovery: false,
        description:
          'Hold the airbrake in flight to charge. Release on green for a burst of speed at touchdown.',
        cases: ['cornice', 'lauber', 'viaduct'].flatMap((id) =>
          ['approach', 'launch', 'short', 'landing'].map((stage) => ({
            id: id + '-' + stage,
            label: id + ' ' + stage,
            scenario: id + '-' + stage,
          })),
        ),
      },
    },
  };
}
