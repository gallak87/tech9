import { roadChase } from '../../camera/chase-profile.js';
import { createShatterlineAudio } from './audio.js';
import { batchStaticWorld } from '../../renderer/static-batches.js';
import { fadeSunShadowEdges } from '../../renderer/sun-shadow-edge.js';
import { createShatterlineTrack } from './track/model.js';
import { createShatterlineRoad } from './track/road.js';
import { createShatterlineCollisionWorld } from './collision.js';
import { createShatterlineRuntime, SHATTERLINE_RULES } from './runtime.js';
import { createDevices } from './devices.js';
import {
  createShatterlineEnvironment,
  shatterlineModels,
} from './environment/index.js';
import { createShatterlineBackdrop } from './backdrop/index.js';

export default function createLevel({ shape = false } = {}) {
  let track;
  const heroes = [
    ['severance', 'The Severance'],
    ['crown-shot', 'The Crown Shot'],
    ['horizon-transfer', 'Horizon Transfer'],
  ];
  return {
    version: '1.0.0-shatterline-ignition',
    renderer: {
      world: 'shatterline',
      background: '#b5c5cb',
      fog: { color: '#b2c2ce', density: 0.000088 },
      bloomStrength: 0.04,
      bloomThreshold: 1.15,
      reflectionFar: 34500,
      fillHeight: 80,
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(3.8, 11.5, 7.5, 16),
      lookAhead: 65,
      jumpPreview: {
        distance: 250,
        height: (_track, _state, jump) => (jump?.hero ? 30 : 18),
        back: 18,
      },
      flightViewScale: 0.82,
      flightChaseBlend: 0.65,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.6, top: 0.8 },
    },
    preloadModels: shatterlineModels,
    createTrack: () => (track = createShatterlineTrack()),
    audio: {
      environment: (context, bus) =>
        createShatterlineAudio(context, bus, { track }),
    },
    createRoad: (context) => {
      const road = createShatterlineRoad({ ...context, shape });
      if (!shape && !context.collectSolid)
        batchStaticWorld(road.group, { cellSize: 2000, minTriangles: 1 });
      fadeSunShadowEdges(road.group, { boundSpotLights: true });
      context.view?.registerStaticShadowCasters?.(road.group);
      return road;
    },
    createEnvironment: (context) =>
      createShatterlineEnvironment({ ...context, shape }),
    createBackdrop: (context) =>
      createShatterlineBackdrop({ ...context, shape }),
    createCollisionWorld: createShatterlineCollisionWorld,
    async createDynamics({ collisionWorld }) {
      const { createRapierWorld } =
        await import('../../physics/rapier-world.js');
      return createRapierWorld({
        collisionWorld,
        gravity: SHATTERLINE_RULES.gravity,
        orientDeckContacts: true,
      });
    },
    createRuntime: createShatterlineRuntime,
    racing: { createDevices, createMotion: createShatterlineRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    playtests: {
      jump: {
        scenario: 'severance-approach',
        label: 'SHATTERLINE · FLIGHT LAB',
        automaticRecovery: false,
        description:
          'Select a signature jump or district. W / Shift drive, A/D steer, R repeats. No automatic recovery in flight tests; F opens free camera.',
        cases: [
          ...heroes.flatMap(([id, label]) => [
            {
              id: `${id}-approach`,
              label: `${label} · approach`,
              scenario: `${id}-approach`,
            },
            {
              id: `${id}-launch`,
              label: `${label} · nominal launch`,
              scenario: `${id}-launch`,
            },
            {
              id: `${id}-short`,
              label: `${label} · short contact`,
              scenario: `${id}-short`,
            },
            {
              id: `${id}-landing`,
              label: `${label} · receiving deck`,
              scenario: `${id}-landing`,
            },
          ]),
          ...[
            ['summit-chute', 'Summit Chute'],
            ['service-corkscrew', 'Service Corkscrew'],
            ['overturn-descent', 'Overturn Weave'],
            ['avalanche-sweep', 'Avalanche Sweep'],
            ['scissor-dive', 'Scissor Dive'],
          ].flatMap(([id, label]) => [
            {
              id: `${id}-approach`,
              label: `${label} · drive`,
              scenario: `${id}-approach`,
            },
            {
              id: `${id}-showcase`,
              label: `${label} · fly camera`,
              scenario: `${id}-showcase`,
            },
          ]),
          ...['summit', 'service', 'fracture'].map((id) => ({
            id: `${id}-showcase`,
            label: `${id} · fly camera start`,
            scenario: `${id}-showcase`,
          })),
          {
            id: 'scissor-underpass',
            label: 'Scissor Dive · underpass',
            scenario: 'scissor-underpass-approach',
          },
          {
            id: 'scissor-transfer',
            label: 'Scissor Transfer · medium flight',
            scenario: 'last-relay-approach',
          },
          ...[
            ['tube-entry', 'Overturn Weave · full sequence'],
            ['tube-1-entry', 'Left tube · entry'],
            ['tube-1-mid', 'Left tube · free 360° drive'],
            ['tube-1-exit', 'Left tube · guided exit'],
            ['tube-weave', 'Overturn Weave · exposed corkscrew'],
            ['tube-2-entry', 'Right tube · entry'],
            ['tube-2-mid', 'Right tube · free 360° drive'],
            ['tube-2-exit', 'Right tube · guided exit'],
            ['tube-mid', 'Left tube · free 360° drive'],
            ['tube-ceiling', 'Left tube · ceiling drive'],
            ['tube-exit', 'Overturn Weave · final guided exit'],
            ['tube-collector-wall', 'Left tube · wall-side collector'],
          ].map(([id, label]) => ({ id, label, scenario: id })),
          {
            id: 'finish',
            label: 'Finish and runout',
            scenario: 'finish-approach',
          },
        ],
      },
    },
  };
}
