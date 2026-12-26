import * as T from 'three';
import { createCometSnow } from '@worldkit/environment/comet';
import { sampleGlasswakeWeather } from './state.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';

export function createGlasswakeWeather({ track, shape = false, climate }) {
  const snow = shape ? null : createCometSnow();
  const group = snow?.group ?? new T.Group();
  group.name = 'Glasswake / gusting snow and ice powder';
  group.userData.aoExclude = true;
  const advanceClock = createAmbientClock();
  let disposed = false;
  let presentation = {};
  return {
    group,
    update(frame = {}) {
      if (disposed) return;
      const { state = {}, camera, settings = {}, reviewing = false } = frame;
      const time = advanceClock({
        ...frame,
        time: frame.time ?? state.time ?? 0,
      });
      const weather = sampleGlasswakeWeather(
        track,
        { ...state, time },
        settings,
        climate,
      );
      const reducedMotion = Boolean(settings.reducedMotion);
      const particles =
        snow?.update({
          eye: camera?.position,
          time: weather.time,
          windX: weather.windX,
          windZ: weather.windZ,
          intensity: reviewing ? 0 : weather.storm * (reducedMotion ? 0.9 : 1),
          density: settings.quality === 'low' ? 0.8 : 1,
          stretch: reducedMotion ? 0 : Math.min(1.5, (state.speed ?? 0) / 135),
        }) ?? 0;
      presentation = { ...weather, particles, reducedMotion };
    },
    snapshot: () => ({ ...presentation }),
    dispose() {
      if (disposed) return;
      disposed = true;
      snow?.dispose();
    },
  };
}
