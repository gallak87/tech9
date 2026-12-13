import { createWorksBackdrop } from '../colossus/backdrop/index.js';
import { createDispatchRoad } from './track/road.js';
import createCrucibleLevel from '../crucible/base.js';
import { createInterceptorTrack } from './track/model.js';
import { createInterceptorDevices } from './devices.js';
import { createInterceptorEnvironment } from './environment.js';
import { loadBossTarget } from '../../ships/boss-livery.js';
import { createRivalPreview } from '../../ships/rivals.js';

export default function createLevel() {
  const base = createCrucibleLevel();
  return {
    ...base,
    version: '1.2.0-interceptor-dispatch',
    renderer: {
      ...base.renderer,
      ambientOcclusion: { radius: 12, thickness: 4, blendIntensity: 0.78 },
      bloomStrength: 0.073,
      bloomThreshold: 1.32,
      fog: { color: '#a8b3b7', density: 0.00036 },
    },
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
      ...base.racing,
      createDevices: createInterceptorDevices,
      loadRival: (id, { settings = {} } = {}) =>
        id === 'goliath'
          ? loadBossTarget(id, settings)
          : createRivalPreview(id, { settings }),
    },
  };
}
