import { MathUtils } from 'three';
import { createNarrowsOverlay } from './ui.js';
import { createNarrowsTrack } from './track/model.js';
import { createNarrowsRoad } from './track/road.js';
import { createHongKong } from './environment/index.js';
import { createSky } from './sky.js';
import { createNarrowsCollisionWorld } from './collision.js';
import { createNarrowsRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { trains } from './trains.js';
import { narrowsAudio } from './audio.js';

function approach(t, state) {
  return (
    MathUtils.smoothstep(
      t.wrap(state.distance),
      t.landmarks.leap - 254,
      t.landmarks.leap - 58,
    ) *
    (1 -
      MathUtils.smoothstep(
        t.wrap(state.distance),
        t.landmarks.leap,
        t.landmarks.quay,
      ))
  );
}
export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '0.2.0-narrows',
    renderer: {
      world: 'narrows',
      racingSubjects: { positions: () => trains.get(track), radius: 9 },
      background: '#10152c',
      near: 0.54,
      fog: { color: '#261c3c', density: 0.00155 },
      sunShadowSize: 1536,
      sunShadowExtent: 124,
      sunShadowIntensity: 0.59,
      reflectionFar: 1800,
      bloomStrength: 0.11,
      bloomThreshold: 1.16,
      ambientOcclusion: { enabled: false },
    },
    audio: shape
      ? undefined
      : {
          environment: (context, bus, { fetchAudio }) =>
            narrowsAudio(context, bus, { track, fetchAudio }),
        },
    camera: {
      lookAhead: 45,
      chaseHeight: (t, state) => 6.4 + 11.4 * approach(t, state),
      chaseDistance: (t, state) => 15.6 + 6.4 * approach(t, state),
      preserveFlightView: true,
      flightChaseBlend: 0.54,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.65, top: 0.81 },
    },
    playtests: {
      jump: {
        scenario: 'harbour-approach',
        label: 'Harbour Leap',
        automaticRecovery: false,
        description:
          'Carry speed over the water and land between the amber lights.',
        cases: ['approach', 'launch', 'short', 'landing'].map((stage) => ({
          id: 'harbour-' + stage,
          label: 'Harbour ' + stage,
          scenario: 'harbour-' + stage,
        })),
      },
    },
    createTrack() {
      track = createNarrowsTrack();
      return track;
    },
    createRoad: (c) => createNarrowsRoad({ ...c, shape }),
    createEnvironment: (c) => createHongKong({ ...c, shape }),
    createBackdrop: createSky,
    createCollisionWorld: createNarrowsCollisionWorld,
    createRuntime: createNarrowsRuntime,
    createOverlay: shape ? undefined : createNarrowsOverlay,
    racing: { createDevices, createMotion: createNarrowsRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
  };
}
