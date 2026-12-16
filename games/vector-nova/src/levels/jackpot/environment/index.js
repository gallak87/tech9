import * as T from 'three';
import { disposeGroup } from '../../../pickups/geometry.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createMarqueeMap } from './games/salon.js';
import { createRanges } from './ranges.js';
import { createGames } from './games.js';
import { createResorts } from './resorts.js';
import { createFountains } from './fountains.js';
import { createPromenade } from './promenade.js';
import { createTheatre } from './theatre.js';
import { createSearchlights } from './searchlights.js';

export function createBoulevard(context) {
  const { track, shape, settings } = context;
  const group = new T.Group(),
    clock = createAmbientClock(),
    parts = [];
  group.name = 'Jackpot Boulevard / the Strip';
  const marquee = shape ? null : createMarqueeMap();
  function dispose() {
    marquee?.dispose();
    for (const part of parts) part.dispose?.();
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    disposeGroup(group);
    group.clear();
  }
  try {
    if (!shape)
      for (const make of [
        createRanges,
        createGames,
        createResorts,
        createFountains,
        createPromenade,
        createTheatre,
        createSearchlights,
      ]) {
        const part = make({ ...context, marquee });
        parts.push(part);
        group.add(part.group);
      }
    return {
      group,
      dispose,
      update(frame) {
        const live = frame.settings ?? settings ?? {};
        const reducedMotion = !!live.reducedMotion;
        const showTime = reducedMotion ? 0 : clock(frame);
        context.onShowTime?.(showTime);
        const distance = (frame.state?.distance ?? 0) % track.length;
        const hit = (frame.motion?.motion ?? frame.motion)?.bumper;
        const strike = hit ? { id: hit.id, age: frame.time - hit.time } : null;
        const display = {
          ...frame,
          settings: live,
          quality: live.quality,
          reducedMotion,
          showTime,
          distance,
        };
        for (const part of parts) part.update?.(display, strike);
      },
    };
  } catch (e) {
    dispose();
    throw e;
  }
}
