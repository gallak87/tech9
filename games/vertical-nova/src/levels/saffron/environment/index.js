import { createCanyons } from './canyons.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { createSaffronDust, sampleSaffronAtmosphere } from '../atmosphere.js';
import * as T from 'three';
import {
  createResources,
  countResources,
  routePosition,
  disposeInstances,
} from './geometry.js';
import { createSaffronMaterials } from './materials.js';
import { createLandformSurvey, createTerrain } from './terrain.js';
import { createFossils } from './fossils.js';
import { createSurveyStation } from './station.js';
import { createDesertEffects } from './effects.js';
import { createSandSpray } from './sand-spray.js';
import { createSceneryVisibility } from './visibility.js';

export function createSaffronEnvironment(
  { track, settings = {}, view, road },
  { shape = false, loadAsset, loadNoise, loadSurface } = {},
) {
  const group = new T.Group();
  group.name = shape
    ? 'Saffron / route-clearance terrain study'
    : 'Saffron / archaeological fossil desert';
  const resources = createResources();
  const materials = createSaffronMaterials(resources, shape, {
    loadNoise,
    loadSurface,
  });
  const survey = createLandformSurvey(track);
  const terrain = createTerrain(track, survey, materials, resources, shape);
  if (!shape)
    terrain.group.add(
      createCanyons(resources, materials.weatheringTexture, survey),
    );
  const fossils = createFossils(track, survey, resources, {
    shape,
    loadAsset,
    weatheringTexture: materials.weatheringTexture,
    mineralSurface: materials.mineralSurface,
  });
  const station = createSurveyStation(track, survey, materials, resources);
  const effects = createDesertEffects(
    track,
    survey,
    materials,
    resources,
    fossils.burrower,
  );
  const dust = createSaffronDust(track, resources);
  const spray = shape
    ? null
    : createSandSpray(resources, materials.weatheringTexture);
  if (spray) group.add(spray.mesh);
  group.add(terrain.group, fossils.group, station, effects.group, dust.group);
  station.visible = !shape;
  effects.group.visible = !shape;
  const lightAnchors = [
    [track.landmarks.skullStart + 44, -40, 10, '#ffc371', 3850],
    [track.landmarks.skullCenter, 42, 12, '#ffcb8b', 4600],
    [track.landmarks.skullEnd - 28, -36, 10, '#ffa94f', 3250],
    [track.landmarks.sandfall + 22, -42, 14, '#f4c779', 1250],
  ];
  const lights = lightAnchors.map(([s, lateral, height, color, intensity]) => {
    const light = new T.PointLight(color, shape ? 0 : intensity, 140, 2);
    light.name = 'Saffron / warm sand reflected into sheltered bone';
    light.position.copy(routePosition(track, s, lateral, height));
    light.castShadow = false;
    group.add(light);
    return light;
  });
  const borrowedLights = [];
  let borrowedEnvironment;
  let disposed = false;
  let quality = settings.quality ?? 'high';
  let reducedMotion = Boolean(settings.reducedMotion);
  let overview = false;
  let selectScenery;
  const metrics = {
    ...countResources(group),
    localLights: lights.length,
    modelLoaded: false,
    ownedTextures: materials.weatheringTexture ? 1 : 0,
    nearPropCount: terrain.nearPropCount,
    source:
      'Original scene-guided Blender kit with route-aware procedural geological terrain',
  };
  group.userData.metrics = metrics;
  group.userData.getLeviathanPresentation = () => ({
    ...fossils.getPresentation(),
    ...effects.getPresentation(),
    atmosphere: dust.getPresentation(),
    sandSpray: spray?.getPresentation(),
    quality,
    reducedMotion,
  });
  group.userData.getWorldPresentation = group.userData.getLeviathanPresentation;
  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeInstances(terrain.group);
    effects.focusPoints.length = 0;
    fossils.dispose();
    effects.dispose();
    for (const { light, intensity } of borrowedLights)
      light.intensity = intensity;
    if (view?.scene && borrowedEnvironment !== undefined)
      view.scene.environmentIntensity = borrowedEnvironment;
    resources.dispose();
    group.clear();
  }
  const ready = Promise.all([fossils.ready, materials.ready])
    .then(([loaded]) => {
      if (disposed) return false;
      if (!shape) fadeSunShadowEdges(group, { boundPointLights: true });
      road?.anchorToFossils?.(fossils.group);
      if (!shape)
        selectScenery = createSceneryVisibility(terrain.group, fossils.group);
      Object.assign(metrics, countResources(group), {
        modelLoaded: loaded,
        ownedTextures:
          Number(Boolean(materials.weatheringTexture)) +
          Number(Boolean(materials.mineralSurface.texture)),
      });
      return loaded;
    })
    .catch((error) => {
      dispose();
      throw error;
    });
  return {
    group,
    ready,
    focusPoints: effects.focusPoints,
    update(frame) {
      if (disposed) return;
      quality = frame.settings?.quality ?? quality;
      reducedMotion = Boolean(frame.settings?.reducedMotion);
      overview = Boolean(frame.reviewing);
      const scene = view?.scene;
      if (scene && !shape) {
        if (!borrowedLights.length) {
          for (const light of scene.children.filter(
            (o) => o.isDirectionalLight || o.isHemisphereLight,
          ))
            borrowedLights.push({ light, intensity: light.intensity });
          borrowedEnvironment = scene.environmentIntensity;
        }
        const shelter = overview
          ? 0
          : sampleSaffronAtmosphere(track, frame.state).shelter;
        // Keep the lavender skylight where the first rib and the blade
        // screen direct sun on the two climbs.
        const d = (frame.state?.distance ?? 0) % track.length;
        const shade = overview
          ? 0
          : 0.65 *
              T.MathUtils.smoothstep(d, 210, 402) *
              (1 - T.MathUtils.smoothstep(d, 500, 715)) +
            0.8 *
              T.MathUtils.smoothstep(d, 7780, 8110) *
              (1 - T.MathUtils.smoothstep(d, 8370, 8540));
        for (const { light, intensity } of borrowedLights)
          light.intensity =
            intensity *
            (light.isDirectionalLight ? 1 - shade : 1) *
            (1 -
              shelter *
                (light.isHemisphereLight
                  ? 0.78
                  : light.castShadow
                    ? 0.8
                    : 0.48));
        scene.environmentIntensity = borrowedEnvironment * (1 - shelter * 0.59);
      }
      terrain.group.visible = !overview;
      fossils.group.visible = !overview;
      station.visible = !overview && !shape;
      for (let i = 0; i < lights.length; i++)
        lights[i].intensity = overview || shape ? 0 : lightAnchors[i][4];
      if (!shape) {
        if (!overview) selectScenery?.(frame.camera);
        effects.update(frame);
        dust.update(frame);
        spray.update(frame);
      }
    },
    reset() {
      spray?.reset();
      if (!disposed && !shape)
        effects.update({
          time: 0,
          settings: { quality, reducedMotion },
          reviewing: overview,
        });
    },
    dispose,
  };
}
