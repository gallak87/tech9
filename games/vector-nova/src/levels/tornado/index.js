import { createTornadoAudio } from './audio.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { tornadoSamples } from '../../audio/circuit-samples.js';
import { signalStations } from './environment/works.js';
import { createTornadoTrack } from './track/model.js';
import { createTornadoRoad } from './track/road.js';
import { createTornadoRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { createPrairie } from './environment/index.js';
import { createSupercellSky } from './sky.js';
import { createTornadoCollisionWorld } from './collision.js';

// Lift the chase eye far enough to see past the lip to the lower receiver.
// Ease over the approach and carry the same angle into ballistic flight.
function jumpView(track, state, cruise, launch) {
  const s = state.distance % track.length;
  const jump = track.jumps.find((j) => j.takeoff >= s && j.takeoff - s < 292);
  if (!jump) return cruise;
  const t = Math.min(1, (292 - jump.takeoff + s) / 230);
  return cruise + (launch(jump) - cruise) * t * t * (3 - 2 * t);
}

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
    version: '0.2.0-tornado',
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
      chaseHeight: (t, s) => jumpView(t, s, 7.2, (j) => 15 + j.drop * 0.032),
      chaseDistance: (t, s) => jumpView(t, s, 17, (j) => 21 + j.drop * 0.023),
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
    createEnvironment: (c) => createPrairie({ ...c, shape }),
    createBackdrop: (c) => createSupercellSky({ ...c, shape }),
    createCollisionWorld: createTornadoCollisionWorld,
    createRuntime: createTornadoRuntime,
    racing: { createDevices, createMotion: createTornadoRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
  };
}
