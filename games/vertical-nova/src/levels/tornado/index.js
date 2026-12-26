import { chase, lipClearance, roadChase } from '../../camera/chase-profile.js';
import { createTornadoAudio, tornadoSamples } from './audio.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { signalStations } from './environment/works.js';
import { createTornadoTrack } from './track/model.js';
import { createTornadoRoad } from './track/road.js';
import { createTornadoRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { createPrairie } from './environment/index.js';
import { createSupercellSky } from './sky.js';
import { createTornadoCollisionWorld } from './collision.js';

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    audio: shape
      ? undefined
      : {
          environment: (context, bus, { fetchAudio }) =>
            createCircuitAudio(context, bus, {
              createWorld: createTornadoAudio,
              track,
              flybys: signalStations(track),
              samples: tornadoSamples,
              fetchAudio,
            }),
        },
    version: '0.4.0-tornado',
    renderer: {
      world: 'tornado',
      background: '#be9582',
      near: 0.85,
      fog: { color: '#776e65', density: 0.00034 },
      sunShadowSize: 1792,
      sunShadowExtent: 208,
      sunShadowIntensity: 0.89,
      reflectionFar: 8000,
      bloomStrength: 0.091,
      bloomThreshold: 1.25,
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      lookAhead: 56,
      ...roadChase(4, 13, 7.2, 17),
      jumpPreview: {
        distance: 292,
        ramp: 230,
        minHeight: lipClearance,
        height: (_t, _s, j) => 15 + j.drop * 0.032,
        back: (_t, _s, j) => 21 + j.drop * 0.023,
        aim: 0,
        repeatEachLap: true,
      },
      flightViewScale: 0.85,
      flightChaseBlend: 0.67,
      safeFrame: (aspect) => ({
        left: -0.86,
        right: 0.86,
        bottom: aspect < 1 ? -0.48 : -0.6,
        top: 0.8,
      }),
      portraitAspect: 0.64,
      maxPortraitScale: 1.4,
    },
    playtests: {
      jump: {
        scenario: 'boxcar-approach',
        label: 'Tornado Alley transfers',
        description:
          'Run the three jumps. Manual recovery repeats the selected case.',
        automaticRecovery: false,
        cases: ['boxcar', 'highline', 'skyfall'].flatMap((name) =>
          ['approach', 'launch', 'short', 'landing'].map((stage) => ({
            id: name + '-' + stage,
            label: name + ' ' + stage,
            scenario: name + '-' + stage,
          })),
        ),
      },
    },
    createTrack() {
      track = createTornadoTrack();
      return track;
    },
    createRoad: (c) => createTornadoRoad({ ...c, shape }),
    createEnvironment: (c) =>
      createPrairie({ ...c, shape, proximity: chase.proximity }),
    createBackdrop: (c) => createSupercellSky({ ...c, shape }),
    createCollisionWorld: createTornadoCollisionWorld,
    createRuntime: createTornadoRuntime,
    racing: { createDevices, createMotion: createTornadoRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
  };
}
