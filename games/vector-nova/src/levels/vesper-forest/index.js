import { vesperAudio } from './audio.js';
import { createVesperCollisionWorld } from './collision.js';
import { createDevices } from './devices.js';
import * as T from 'three';
import { createVesperTrack } from './track/model.js';
import { createVesperRoad } from './track/road.js';
import { createVesperEnvironment } from './environment/index.js';
import { createVesperBackdrop } from './backdrop/index.js';
import { createVesperRuntime } from './runtime.js';
import { withVesperSapEffects } from './sap-effects.js';

// Widen the view over the convex brink, then settle near the water.
function rootfall(track, state) {
  const distance = T.MathUtils.euclideanModulo(state.distance, track.length);
  return (
    T.MathUtils.smoothstep(distance, 5470, 5960) *
    (1 - T.MathUtils.smoothstep(distance, 6400, 7000))
  );
}

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '0.8.0',
    audio: shape ? undefined : vesperAudio(() => track),
    playtests: {
      jump: {
        scenario: 'crown-fast',
        label: 'Jump collision playtest',
        description: 'Production contacts; reset manually between launches.',
        automaticRecovery: false,
      },
    },
    createCollisionWorld: shape ? undefined : createVesperCollisionWorld,
    racing: { createDevices, createMotion: createVesperRuntime },
    renderer: {
      world: shape ? 'vesper-forest-shape' : 'vesper-forest',
      background: shape ? '#19242e' : '#081722',
      fog: shape ? null : { color: '#95a9b8', density: 0.00088 },
      bloomStrength: 0.12,
      bloomThreshold: 1.1,
      fillHeight: 70,
      sunShadowNormalBias: 0.06,
      sunShadowRadius: 3,
      sunShadowIntensity: 0.72,
      sunShadowBias: -0.00009,
      reflectionFar: 1800,
      contact: shape ? undefined : { surfaceStep: 3, opacity: 0.5 },
    },
    camera: {
      preserveFlightView: true,
      chaseHeight: (track, state) => 5 + 9 * rootfall(track, state),
      chaseDistance: (track, state) => 12.5 + 8 * rootfall(track, state),
      lookAhead: (track, state) => 35 + 37 * rootfall(track, state),
      jumpPreview: { distance: 440, height: 25, back: 33, repeatEachLap: true },
      safeFrame: { left: -0.9, right: 0.9, bottom: -0.85, top: 0.9 },
      portraitAspect: 0.64,
      maxPortraitScale: 1.45,
    },
    effects: { refinedSparks: true },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    createTrack: () => (track = createVesperTrack()),
    createRoad: (context) => createVesperRoad({ ...context, shape }),
    createEnvironment: async (context) =>
      shape
        ? { group: new T.Group(), dispose() {} }
        : withVesperSapEffects(await createVesperEnvironment(context), {
            track: context.track,
          }),
    createBackdrop: (context) =>
      shape
        ? {
            group: new T.Group(),
            sunDirection: new T.Vector3(-0.3, 0.65, 0.6).normalize(),
            ambientIntensity: 1.3,
            dispose() {},
          }
        : createVesperBackdrop({ ...context, afternoon: true }),
    createRuntime: createVesperRuntime,
  };
}
