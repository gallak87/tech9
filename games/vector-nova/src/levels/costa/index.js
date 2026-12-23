import { MathUtils } from 'three';
import { gates } from './environment/bridges.js';
import { grade, span, split } from './bridges.js';
import { createCostaAudio } from './audio.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { createCostaTrack } from './track/model.js';
import { createCostaRoad } from './track/road.js';
import { createCostaCollisionWorld } from './collision.js';
import { createCostaRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { createRivieraSky } from './sky.js';
import { createRiviera } from './environment/index.js';

// See over the cliff lip, but keep the eye below the galleries on the
// optional crossings. Ease back down for drivers who take the fixed lane.
function approach(track, state, cruise, launch) {
  const s = state.distance % track.length;
  const j = track.jumps.find((b) => s > b.takeoff - 260 && s < b.landingStart);
  if (!j) return cruise;
  const t =
    s <= j.takeoff
      ? Math.min(1, (s - j.takeoff + 260) / 210)
      : (j.landingStart - s) / (j.landingStart - j.takeoff);
  return cruise + (launch(j, state) - cruise) * t * t * (3 - 2 * t);
}

function launchHeight(j, { lateral = 0, time = 0 }) {
  if (!j.optional) return 22.5;
  // The shared camera samples the fixed route. Follow the raised leaf
  // so its tip cannot hide the lower receiving road at high lift.
  const quay = MathUtils.smoothstep(lateral, split, split + 6);
  return 14.35 + (1 - quay) * span * grade(j, time);
}

const launchDistance = (j) => (j.optional ? 21.1 : 25.8);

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
                ...track.bridges.map((j) => j.takeoff - span),
              ],
              samples: {},
              fetchAudio,
            }),
        },
    version: '0.2.0-costa',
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
      chaseHeight: (t, s) => approach(t, s, 7.45, launchHeight),
      chaseDistance: (t, s) => approach(t, s, 16.1, launchDistance),
      flightViewScale: 0.87,
      flightChaseBlend: 0.63,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.68, top: 0.8 },
      safeFrameInset: 0.06,
      portraitAspect: 0.64,
      maxPortraitScale: 1.4,
    },
    playtests: {
      jump: {
        scenario: 'porto-approach',
        label: 'Costa Aurea jumps',
        description:
          'Launch or stay left on each drawbridge. Clear the Corniche Leap between the towers. Recover to retry.',
        automaticRecovery: false,
        cases: ['porto', 'regina', 'corniche'].flatMap((name) =>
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
