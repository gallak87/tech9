import { Group } from 'three';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { createLifetime } from '../../../core/lifecycle.js';
import { createBells } from './bells.js';
import { createVillage } from './village.js';
import { createValley } from './lake.js';
import { createForest } from './forest.js';

export function createMomijiWorld(context) {
  const group = new Group(),
    life = createLifetime();
  group.name = 'Momiji Pass / autumn at the caldera';
  const clock = createAmbientClock();
  const parts = [];
  try {
    if (!context.shape) {
      const valley = life.own(createValley(context));
      parts.push(
        valley,
        life.own(createVillage(context)),
        life.own(createForest(context, valley)),
        life.own(createBells(context)),
      );
      for (const part of parts) group.add(part.group);
      fadeSunShadowEdges(group);
    }
    return {
      group,
      update(frame) {
        const time = clock(frame);
        for (const part of parts)
          part.update?.(frame, frame.settings?.reducedMotion ? 0 : time);
      },
      dispose() {
        life.dispose();
        group.clear();
      },
    };
  } catch (error) {
    life.dispose();
    throw error;
  }
}
