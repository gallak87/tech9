import * as T from 'three';
import { createLifetime } from '../../../core/lifecycle.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createGlasswakeWeather } from '../weather/index.js';
import { cometSun } from '../cosmos/index.js';
import { getCometTerrain } from './nucleus.js';
import { cometMaterial, mineralMap } from './strata.js';
import { buildSurveyStations } from './survey.js';
import { fragments } from './fragments.js';
import { createEjecta } from './ejecta.js';

export function createGlasswakeEnvironment({ track, road, shape = false }) {
  const group = new T.Group(),
    life = createLifetime();
  group.name = 'Glasswake / comet expedition';
  if (shape) return { group, dispose: () => group.clear() };
  const clock = createAmbientClock();
  try {
    const stone = life.own(mineralMap()),
      sun = cometSun(track);
    const body = getCometTerrain(track);
    life.own(body.geometry);
    body.material.dispose();
    body.material = life.own(cometMaterial(stone, sun));
    // The nucleus is closed. Only the outward faces need shading.
    body.castShadow = true;
    group.add(body);
    road.anchorToTerrain?.(body);
    const belt = life.own(
      fragments(track, life.own(cometMaterial(stone, sun, true))),
    );
    const jets = life.own(createEjecta(track, stone));
    const weather = life.own(createGlasswakeWeather({ track }));
    group.add(
      belt.group,
      jets.group,
      weather.group,
      buildSurveyStations(track, life),
    );
    return {
      group,
      update(frame) {
        const seconds = clock(frame);
        const t = frame.settings?.reducedMotion ? 0 : seconds;
        belt.update(t);
        jets.update(t);
        weather.update(frame);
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
