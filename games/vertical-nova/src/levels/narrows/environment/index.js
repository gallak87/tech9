import { rainTexture } from '../track/wet.js';
import { createNeonAtlas } from './city/signs.js';
import { createLandmarks } from './landmarks.js';
import { createCity } from './city.js';
import { createHarbour } from './harbour.js';
import * as T from 'three';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';

export function createHongKong({ track, shape }) {
  const grain = shape ? null : rainTexture();
  const group = new T.Group(),
    clock = createAmbientClock(),
    parts = [],
    atlas = shape ? null : createNeonAtlas();
  group.name = 'Neon Narrows / Kowloon';
  function dispose() {
    for (const part of parts) part.dispose();
    atlas?.dispose();
    grain?.dispose();
    group.clear();
  }
  try {
    if (!shape) {
      parts.push(createHarbour(grain));
      group.add(parts[0].group);
      for (const make of [createCity, createLandmarks]) {
        const part = make(track, atlas, grain);
        parts.push(part);
        group.add(part.group);
      }
    }
    return {
      group,
      dispose,
      update(frame) {
        const seconds = frame.settings?.reducedMotion ? 0 : clock(frame);
        for (const part of parts) part.update?.(seconds, frame);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
