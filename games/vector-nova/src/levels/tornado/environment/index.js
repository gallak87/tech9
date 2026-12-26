import { createFences } from './fences.js';
import { createGrain } from './grain.js';
import * as T from 'three';
import { createLifetime } from '../../../core/lifecycle.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { prairieLand } from './land.js';
import { createFarms } from './farms.js';
import { createDebris } from './storm/debris.js';
import { createVortices } from './storm/vortices.js';
import { cellNoise } from './storm/funnel.js';
import { createStorm } from './storm/index.js';
import { createWindsocks } from './windsocks.js';
import { createWorks } from './works.js';
import { createFields } from './fields.js';
import { createWindbreaks } from './windbreaks.js';

export async function createPrairie({
  track,
  settings = {},
  shape = false,
  proximity = true,
}) {
  const group = new T.Group(),
    life = createLifetime(),
    parts = [];
  group.name = 'Tornado Alley / prairie';
  function add(part) {
    life.own(part);
    group.add(part.group);
    parts.push(part);
  }
  try {
    const plots = [],
      land = prairieLand(track);
    const context = {
      track,
      shape,
      settings,
      land,
      plots,
      heightAt: land.heightAt,
      reserve: (x, z, r) => plots.push({ x, z, r }),
    };
    let field;
    if (shape) {
      field = life.own(cellNoise());
    } else {
      const farms = await createFarms(context);
      add(farms);
      add(createWorks({ ...context, proximity }));
      add(createFences(context));
      add(createWindbreaks(context));
      add(await createFields({ ...context, solids: farms.solids }));
      add(createGrain(context));
      fadeSunShadowEdges(group);
      const storm = createStorm(context);
      add(storm);
      add(createWindsocks(context));
      field = storm.field;
    }
    // Driving hazards and their cues remain visible in the shape tool.
    add(createVortices({ ...context, field }));
    add(createDebris(context));
    return {
      group,
      update(frame) {
        const live = frame.settings ?? settings;
        const total = Math.max(0, frame.state?.distance ?? 0);
        const update = {
          ...frame,
          quality: live.quality,
          reducedMotion: live.reducedMotion,
          time: frame.time ?? 0,
          distance: total % track.length,
          lap: 1 + Math.floor(total / track.length),
        };
        for (const part of parts) part.update?.(update);
      },
      dispose() {
        life.dispose();
        parts.length = 0;
        group.clear();
      },
    };
  } catch (e) {
    life.dispose();
    throw e;
  }
}
