import { roadChase } from '../../camera/chase-profile.js';
import { createNightweirLockdownTrack } from './track/model.js';
import { createLockdownRoad, createLockdownCollision } from './road.js';
import { createLockdownEnvironment } from './environment/index.js';
import {
  createNightweirBackdrop,
  nightweirLighting,
} from '../nightweir/backdrop/index.js';
import { createLockdownDevices } from './devices.js';
import { createMagneticRuntime } from '../../core/session-runtime.js';
import { loadBossTarget } from '../../ships/boss-livery.js';
import { createRivalPreview } from '../../ships/rivals.js';

export default function createLevel({ shape = false } = {}) {
  return {
    version: '1.0.0-nightweir-lockdown',
    event: {
      type: 'interceptor',
      targetId: 'bulwark',
      bossId: 'bulwark',
      escapeLaps: 2,
    },
    renderer: {
      ...nightweirLighting(),
      reflectionFar: 7000,
    },
    camera: {
      ...roadChase(4, 13, 7, 18),
      lookAhead: 56,
      safeFrame: { left: -0.86, right: 0.86, bottom: -0.62, top: 0.8 },
    },
    createTrack: createNightweirLockdownTrack,
    createRoad: (context) =>
      createLockdownRoad({
        ...context,
        shape,
        renderer: context.view?.renderer,
      }),
    createEnvironment: (context) =>
      createLockdownEnvironment({ ...context, shape }),
    async createBackdrop(context) {
      const sky = await createNightweirBackdrop({
        ...context,
        shape,
        gorge: true,
      });
      // Keep the sun out of the wet road's reflection on the tailrace return.
      sky.sunDirection.set(-0.65, 0.91, -0.6).normalize();
      return sky;
    },
    createCollisionWorld: createLockdownCollision,
    createRuntime: createMagneticRuntime,
    racing: {
      createDevices: createLockdownDevices,
      createMotion: createMagneticRuntime,
      loadRival: (id, { settings = {} } = {}) =>
        id === 'bulwark'
          ? loadBossTarget(id, settings)
          : createRivalPreview(id, { settings }),
    },
    effects: { refinedSparks: true },
    railContactSparks: true,
  };
}
