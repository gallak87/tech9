import { gates } from './environment/bridges.js';
import { span } from './bridges.js';
import { createCostaAudio } from './audio.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { createCostaTrack } from './track/model.js';
import { createCostaRoad } from './track/road.js';
import { createCostaCollisionWorld } from './collision.js';
import { createCostaRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { createRivieraSky } from './sky.js';
import { createRiviera } from './environment/index.js';

function approach(track, state) {
  const s = state.distance % track.length;
  const j = track.jumps.find((b) => s <= b.takeoff && s > b.takeoff - 260);
  if (!j) return 0;
  const t = Math.min(1, (s - j.takeoff + 260) / 210);
  return t * t * (3 - 2 * t);
}
export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    audio: shape
      ? undefined
      : {
          environment: (context, bus, { fetchAudio }) =>
            createCircuitAudio(context, bus, {
              createWorld: createCostaAudio,
              track,
              flybys: [
                ...gates(track),
                ...track.jumps.map((j) => j.takeoff - span),
              ],
              samples: {},
              fetchAudio,
            }),
        },
    version: '0.1.0-costa',
    renderer: {
      world: 'costa',
      background: '#87ccff',
      near: 0.53,
      fog: { color: '#8bb6da', density: 0.00062 },
      sunShadowSize: 1536,
      sunShadowExtent: 150,
      sunShadowIntensity: 0.73,
      reflectionFar: 5800,
      bloomStrength: 0.045,
      bloomThreshold: 1.32,
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      lookAhead: 49,
      chaseHeight: (track, state) => 7.45 + 6.9 * approach(track, state),
      chaseDistance: (track, state) => 16.1 + 5 * approach(track, state),
      flightViewScale: 0.87,
      flightChaseBlend: 0.63,
    },
    playtests: {
      jump: {
        scenario: 'porto-approach',
        label: 'Costa Aurea drawbridges',
        description:
          'Launch from the rising span or stay left on the waterfront viaduct. Recover to retry.',
        automaticRecovery: false,
        cases: ['porto', 'regina'].flatMap((name) =>
          ['approach', 'launch', 'short', 'landing'].map((stage) => ({
            id: name + '-' + stage,
            label: name + ' ' + stage,
            scenario: name + '-' + stage,
          })),
        ),
      },
    },
    createTrack() {
      track = createCostaTrack();
      return track;
    },
    createRoad: (c) => createCostaRoad({ ...c, shape }),
    createEnvironment: (c) => createRiviera({ ...c, shape }),
    createBackdrop: createRivieraSky,
    createCollisionWorld: createCostaCollisionWorld,
    createRuntime: createCostaRuntime,
    racing: { createDevices, createMotion: createCostaRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
  };
}
