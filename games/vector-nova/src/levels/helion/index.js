import { createHelionCollisionWorld } from './collision.js';
import * as T from 'three';
import { createDevices } from './devices.js';
import { createHelionTrack, buildHelionRoad } from './track/index.js';
import { createHelionEnvironment, helionModel } from './environment/index.js';
import { createHelionBackdrop } from './backdrop/index.js';
import { createHelionRuntime } from './runtime.js';
import { createHelionOverlay } from './overlay.js';
import { withShipHeatEffects, readHelionHeatFeedback } from './ship-heat.js';
import { createHelionAudio } from './audio.js';

// The outside loop falls away ahead of the nose. Raise the eye before
// the lip and keep the following arc in view on both sides of vertical.
function rimView(track, state) {
  const s = T.MathUtils.euclideanModulo(state.distance, track.length);
  return (
    T.MathUtils.smoothstep(s, 3300, 3760) *
    (1 - T.MathUtils.smoothstep(s, 4820, 5240))
  );
}

export default function createLevel({ shape = false } = {}) {
  const telemetry = {};
  let course;
  return {
    version: '0.8.0-helion-eclipse',
    audio: {
      environment: (context, bus, { fetchAudio } = {}) =>
        createHelionAudio(context, bus, {
          track: course,
          fetchAudio,
          readFeedback: (frame) => readHelionHeatFeedback(telemetry, frame),
        }),
    },
    playtests: {
      jump: {
        scenario: 'jump1-success',
        label: 'Thermal vaults',
        cases: [
          {
            id: 'radiator',
            label: 'Radiator Vault',
            scenario: 'jump1-success',
          },
          {
            id: 'prominence',
            label: 'Prominence Vault',
            scenario: 'jump2-success',
          },
          { id: 'detour', label: 'Covered passage', scenario: 'jump2-detour' },
          { id: 'underspeed', label: 'Short launch', scenario: 'jump1-short' },
        ],
        description: 'Production contacts; reset manually between launches.',
        automaticRecovery: false,
      },
    },
    createCollisionWorld: shape ? undefined : createHelionCollisionWorld,
    racing: { createDevices, createMotion: createHelionRuntime },
    renderer: {
      world: shape ? 'helion-shape' : 'helion-flare',
      background: '#090e19',
      fog: null,
      bloomStrength: 0.12,
      bloomThreshold: 1.4,
      fillHeight: 220,
      reflectionFar: 42000,
      sunShadowExtent: 310,
      sunShadowSize: 2048,
      sunShadowNormalBias: 0.08,
      contact: shape ? undefined : { surfaceStep: 4, opacity: 0.46 },
    },
    camera: {
      preserveFlightView: true,
      chaseHeight: (track, state) => 7.5 + 8 * rimView(track, state),
      chaseDistance: (track, state) => 14 + 11 * rimView(track, state),
      lookAhead: (track, state) => 47 + 55 * rimView(track, state),
      jumpPreview: { distance: 360, height: 19, back: 28, repeatEachLap: true },
      flightChaseBlend: 0.7,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.54, top: 0.76 },
      portraitAspect: 0.64,
      maxPortraitScale: 1.5,
    },
    ship: { plumeExposure: 1.1 },
    effects: { refinedSparks: !shape },
    railContactSparks: !shape,
    practiceSectionsUntimed: true,
    createTrack: () => (course = createHelionTrack({ shape })),
    preloadModels: [helionModel],
    createRoad: ({ track, settings, view }) =>
      buildHelionRoad(track, { shape, settings, renderer: view?.renderer }),
    createEnvironment: async (context) =>
      withShipHeatEffects(
        shape
          ? { group: new T.Group(), dispose() {} }
          : await createHelionEnvironment(context, {
              loadAsset: context.loadAsset,
            }),
        telemetry,
      ),
    createBackdrop: (context) =>
      shape
        ? {
            group: new T.Group(),
            sunDirection: new T.Vector3(-0.69, 0.54, -0.49).normalize(),
            dispose() {},
          }
        : createHelionBackdrop({ ...context, solarFace: true }),
    createRuntime(context) {
      course = context.track;
      return createHelionRuntime(context, telemetry);
    },
    createOverlay: ({ host, track }) =>
      createHelionOverlay(host, telemetry, track),
  };
}
