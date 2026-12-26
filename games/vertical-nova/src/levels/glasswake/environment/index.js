import * as T from 'three';
import { createLifetime } from '../../../core/lifecycle.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createGlasswakeWeather } from '../weather/index.js';
import { cometSun } from '../cosmos/index.js';
import { getCometTerrain } from './nucleus.js';
import {
  createCometIce,
  createCometMineralMap,
} from '@worldkit/environment/comet';
import { buildSurveyStations } from './survey.js';
import { fragments } from './fragments.js';
import { createEjecta } from './ejecta.js';

export function createGlasswakeEnvironment(
  { track, road, shape = false },
  { terrain = getCometTerrain, stations, trails, climate, vents, wind } = {},
) {
  const group = new T.Group(),
    life = createLifetime();
  group.name = 'Glasswake / comet expedition';
  if (shape) return { group, dispose: () => group.clear() };
  const clock = createAmbientClock();
  try {
    const stone = life.own(createCometMineralMap()),
      sun = cometSun();
    const body = terrain(track, life.own(createCometIce(stone, sun)));
    life.own(body.geometry);
    // The nucleus is closed. Only the outward faces need shading.
    body.castShadow = true;
    group.add(body);
    road.anchorToTerrain?.(body);
    const belt = life.own(
      fragments(track, life.own(createCometIce(stone, sun, true)), { trails }),
    );
    const jets = life.own(createEjecta(track, stone, { vents, wind }));
    const weather = life.own(createGlasswakeWeather({ track, climate }));
    group.add(
      belt.group,
      jets.group,
      weather.group,
      buildSurveyStations(track, life, stations),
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
