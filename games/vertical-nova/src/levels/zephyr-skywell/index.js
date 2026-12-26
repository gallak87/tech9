import { roadChase } from '../../camera/chase-profile.js';
import { createSkywellTrack } from './track/model.js';
import { createSkywellRoad } from './track/road.js';
import { createSkywellEnvironment, skywellModels } from './environment.js';
import { createSkywellRuntime, createSkywellDynamics } from './runtime.js';
import { createSkywellDevices } from './devices.js';
import { createZephyrBackdrop } from '../zephyr/backdrop/index.js';
import { createFreestyleCollisionWorld } from '../../freestyle/scenery-collision.js';
import { createFreestyleOverlay } from '../../freestyle/overlay.js';
import { createFreestyleCatchVfx } from '../../freestyle/catch-vfx.js';
import { createFreestyleAudio } from '../../freestyle/audio.js';
import { RACE_SAMPLES } from '../../audio/sample-cues.js';

export default function createLevel() {
  let catchVfx = null;
  return {
    version: '0.6.0-skywell-freestyle',
    freestyle: true,
    audio: {
      samples: RACE_SAMPLES,
      environment: createFreestyleAudio,
    },
    renderer: {
      world: 'zephyr-basilica',
      background: '#a18eac',
      fog: { color: '#a9b0c6', density: 0.00022 },
      bloomStrength: 0.08,
      bloomThreshold: 1.2,
      reflectionFar: 6500,
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(4.5, 10.5, 6.5, 18),
      lookAhead: 55,
      flightViewScale: 1.06,
      safeFrame: { left: -0.9, right: 0.9, bottom: -0.76, top: 0.85 },
      safeFrameInset: 0.05,
    },
    preloadModels: skywellModels,
    createTrack: createSkywellTrack,
    createRoad(context) {
      const road = createSkywellRoad(context);
      if (context.shape) return road;
      let effect;
      try {
        effect = createFreestyleCatchVfx(context);
        catchVfx = effect;
        road.group.add(effect.group);
      } catch (error) {
        road.dispose();
        throw error;
      }
      return {
        ...road,
        update(frame) {
          road.update?.(frame);
          effect.update(frame);
        },
        reset() {
          road.reset?.();
          effect.reset();
        },
        dispose() {
          effect.group.removeFromParent();
          effect.dispose();
          if (catchVfx === effect) catchVfx = null;
          road.dispose();
        },
      };
    },
    createEnvironment: createSkywellEnvironment,
    createBackdrop: createZephyrBackdrop,
    createOverlay(context) {
      const overlay = createFreestyleOverlay(context);
      return {
        ...overlay,
        getPresentation: () => ({
          ...overlay.getPresentation?.(),
          freestyleCatch: catchVfx?.getPresentation(),
        }),
      };
    },
    createCollisionWorld: ({ track }) =>
      createFreestyleCollisionWorld({
        track,
        id: 'zephyr-skywell',
        loadScenery: () => import('./landing-solids.js'),
      }),
    createRuntime: createSkywellRuntime,
    createDynamics: createSkywellDynamics,
    racing: {
      createDevices: createSkywellDevices,
      createMotion: createSkywellRuntime,
    },
  };
}
