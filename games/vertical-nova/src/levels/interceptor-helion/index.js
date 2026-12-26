import createHelionLevel from '../helion/index.js';
import { loadBossTarget } from '../../ships/boss-livery.js';
import { createRivalPreview } from '../../ships/rivals.js';
import { createHelionBreachTrack } from './track/model.js';
import { createHelionBreachDevices } from './devices.js';

export default function createLevel() {
  // Breach runs the actual Flare circuit, including its private thermal
  // telemetry. Only the pursuit, pickup layout and rival roster differ.
  const base = createHelionLevel();
  return {
    ...base,
    version: '2.0.0-helion-breach',
    event: {
      type: 'interceptor',
      targetId: 'wraith',
      bossId: 'wraith',
      escapeLaps: 2,
    },
    createTrack: createHelionBreachTrack,
    racing: {
      ...base.racing,
      createDevices: createHelionBreachDevices,
      loadRival: (id, { settings = {} } = {}) =>
        id === 'wraith'
          ? loadBossTarget(id, settings)
          : createRivalPreview(id, { settings }),
    },
  };
}
