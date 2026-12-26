import { roadChase } from '../../camera/chase-profile.js';
import { createWorksBackdrop } from '../colossus/backdrop/index.js';
import { createDispatchRoad } from './track/road.js';
import { createMagneticRuntime } from '../../core/session-runtime.js';
import { createInterceptorTrack } from './track/model.js';
import { createInterceptorDevices } from './devices.js';
import { createInterceptorEnvironment } from './environment.js';
import { loadBossTarget } from '../../ships/boss-livery.js';
import { createRivalPreview } from '../../ships/rivals.js';

export default function createLevel() {
  return {
    version: '1.2.0-interceptor-dispatch',
    renderer: {
      world: 'colossus',
      background: '#8c9ba8',
      reflectionFar: 13000,
      fillHeight: 100,
      sunShadowExtent: 320,
      sunShadowNormalBias: 0.35,
      sunShadowBias: -0.00012,
      ambientOcclusion: { radius: 12, thickness: 4, blendIntensity: 0.78 },
      bloomStrength: 0.073,
      bloomThreshold: 1.32,
      fog: { color: '#a8b3b7', density: 0.00036 },
    },
    camera: {
      ...roadChase(4, 13, 7, 18),
      lookAhead: 52,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.62, top: 0.8 },
    },
    effects: { refinedSparks: true },
    railContactSparks: true,
    createRuntime: createMagneticRuntime,
    createBackdrop: createWorksBackdrop,
    event: {
      type: 'interceptor',
      targetId: 'goliath',
      bossId: 'goliath',
      escapeLaps: 2,
    },
    createTrack: createInterceptorTrack,
    createRoad: createDispatchRoad,
    createEnvironment: createInterceptorEnvironment,
    racing: {
      createMotion: createMagneticRuntime,
      createDevices: createInterceptorDevices,
      loadRival: (id, { settings = {} } = {}) =>
        id === 'goliath'
          ? loadBossTarget(id, settings)
          : createRivalPreview(id, { settings }),
    },
  };
}
