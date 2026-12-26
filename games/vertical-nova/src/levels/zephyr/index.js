import { roadChase, routeChase } from '../../camera/chase-profile.js';
import { zephyrAudio } from './sound.js';
import { createZephyrCollisionWorld } from './collision.js';
import { createZephyrTrack, createZephyrRoad } from './track/index.js';
import { createZephyrEnvironment, zephyrModels } from './environment/index.js';
import { createZephyrBackdrop } from './backdrop/index.js';
import { createZephyrOverlay } from './overlay.js';
import { createZephyrRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { addSpillwayScenarios } from './spillway.js';
function petalsView(track, state) {
  const s = ((state.distance % track.length) + track.length) % track.length;
  const { start, end } = track.landmarks.cloudspire;
  const ease = (a, b) => {
    const t = Math.max(0, Math.min(1, (s - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return ease(start + 40, start + 180) * (1 - ease(end - 20, end + 70));
}
export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '0.8.0-zephyr-roof',
    audio: shape ? undefined : zephyrAudio(() => track),
    playtests: {
      jump: {
        scenario: 'jump1-success',
        label: 'Jump collision playtest',
        description: 'Production contacts; reset manually between launches.',
        automaticRecovery: false,
        cases: [
          { id: 'default', label: 'Broken rose', scenario: 'jump1-success' },
          { id: 'belfry', label: 'Falling belfry', scenario: 'falling-tower' },
          { id: 'slot', label: 'Moving opening', scenario: 'choir-slot' },
          { id: 'arch', label: 'Dry arch', scenario: 'choir-arch' },
          { id: 'spill', label: 'Heavy water', scenario: 'choir-wet' },
        ],
      },
    },
    createCollisionWorld: shape ? undefined : createZephyrCollisionWorld,
    racing: { createDevices, createMotion: createZephyrRuntime },
    renderer: {
      world: shape ? 'zephyr-shape' : 'zephyr-basilica',
      background: '#a18eac',
      fog: shape ? null : { color: '#b5b0c5', density: 0.00048 },
      bloomStrength: 0.045,
      bloomThreshold: 1.65,
      reflectionFar: 3600,
    },
    camera: {
      preserveFlightView: true,
      jumpPreview: {
        distance: 370,
        height: 10,
        minHeight: 8,
        back: 21,
        repeatEachLap: true,
      },
      flightViewScale: 0.76,
      flightChaseBlend: 0.7,
      ...routeChase(roadChase(3.5, 10.5, 6, 14.5), petalsView, 3, 5),
      lookAhead: (track, state) => 46 + 24 * petalsView(track, state),
      safeFrame: (aspect) =>
        aspect >= 1.7
          ? { left: -0.15, right: 0.45, bottom: -0.62, top: 0.45 }
          : { left: -0.65, right: 0.65, bottom: -0.8, top: 0.65 },
      portraitAspect: 0.64,
      maxPortraitScale: 1.45,
    },
    railContactSparks: true,
    practiceSectionsUntimed: true,
    preloadModels: zephyrModels,
    createTrack() {
      track = createZephyrTrack();
      addSpillwayScenarios(track);
      track.review = {
        ...track.review,
        kind: shape ? 'zephyr-shape' : 'zephyr-production',
      };
      return track;
    },
    createRoad: ({ track, settings }) =>
      createZephyrRoad(track, { shape, settings }),
    createEnvironment: (context) =>
      createZephyrEnvironment({ ...context, shape }),
    createBackdrop: () => createZephyrBackdrop({ shape }),
    createRuntime: createZephyrRuntime,
    createOverlay: shape ? undefined : createZephyrOverlay,
  };
}
