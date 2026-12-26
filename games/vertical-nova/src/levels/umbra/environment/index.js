import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import * as T from 'three';
import { loadUmbraAssets, createAssetInstances } from './assets.js';
import { createMeridianWorks } from './precincts.js';
import { createUmbraAccretion } from './accretion.js';
import { createUmbraSupports } from './construction.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createUmbraSceneryLayout } from './layout.js';
import { createTidalDust } from './dust.js';

export { createUmbraSceneryLayout };

export async function createUmbraEnvironment({ track, view, settings = {} }) {
  const assets = await loadUmbraAssets();
  const group = new T.Group();
  group.name = 'umbra-environment';
  try {
    const layout = createUmbraSceneryLayout(track);
    const accretion = createUmbraAccretion(assets, track);
    const assembly = createAssetInstances(assets.templates, layout);
    group.add(assembly.group);
    const works = createMeridianWorks(track, layout, assets.surfaceTexture);
    group.add(works.group);
    const construction = createUmbraSupports(track, assets.surfaceTexture);
    group.add(construction.group);
    // Only these structures are immutable. The falling instrument,
    // switchable gallery meshes and dynamic dust retain live transforms.
    view?.registerStaticShadowCasters?.(works.group);
    view?.registerStaticShadowCasters?.(construction.group);
    const dust = createTidalDust(track);
    const clock = createAmbientClock();
    group.add(accretion.group, dust.mesh);
    fadeSunShadowEdges(group, {
      boundPointLights: true,
      boundSpotLights: true,
    });
    // Motivate cooler navigation shelves and warm ring-facing areas without
    // washing every ruin with the same ambient light.
    const routeFixtures = [
      [30, '#adcbea', 13500, 56],
      [360, '#afceeb', 13900, 56],
      [1090, '#c2d3dd', 14000, 48],
      [1790, '#f9bf8a', 11500, 65],
      [2410, '#edbe8d', 11000, 95],
      [2870, '#bed1dc', 14000, 48],
      [3590, '#ffb969', 12000, 70],
      [4160, '#b8cbd9', 14500, 55],
      [4510, '#ffab6d', 15500, 55],
      [5230, '#ffab6d', 14500, 55],
      [5810, '#fcaa75', 15500, 61],
      [6430, '#9ac9eb', 13500, 48],
      [6980, '#9fcce2', 11500, 58],
      [7480, '#a8c9e2', 12000, 60],
      [8110, '#f1bf99', 13000, 48],
      [8480, '#ffba92', 14500, 51],
      [9190, '#ebae88', 17000, 60],
      [9870, '#beccd9', 14500, 58],
      [10430, '#9acdff', 13500, 52],
      [11020, '#adcbea', 14000, 57],
      [11640, '#efb77e', 13000, 56],
      [12260, '#b8cde1', 14000, 63],
    ].map(([s, color, intensity, height]) => {
      const frame = track.sample(s);
      return {
        color,
        intensity,
        position: frame.position
          .clone()
          .addScaledVector(frame.up, height)
          .addScaledVector(frame.right, 38),
      };
    });
    // Keep only nearby authored lights in the shader. Their full fixed pool is
    // warmed once; hidden districts do not add twelve point-light evaluations
    // to every visible mineral/metal fragment.
    const routeLights = Array.from({ length: 2 }, () => {
      const light = new T.PointLight('#c5d5df', 0, 310, 2);
      group.add(light);
      return light;
    });
    // Retain the baked lamp wells. Only the nearest inset emits spill onto adjacent metal.
    const warmPositions = layout.flatMap((entry) =>
      assets.practicals[entry.type].map((point) =>
        point.clone().applyMatrix4(entry.matrix),
      ),
    );
    const service = new T.PointLight('#ffbf81', 0, 45, 2);
    group.add(service);
    let simulationTime = 0,
      currentSettings = settings;
    group.userData.sceneryLayout = layout.map((entry) => ({
      type: entry.type,
      position: entry.position,
      scale: entry.scale,
      station: entry.station,
      routeMargin: entry.routeMargin,
      role: entry.role,
    }));
    group.userData.getUmbraPresentation = () => ({
      ...accretion.getPresentation(),
      sceneryInstances: layout.length,
      minimumSceneryClearance: Math.min(
        ...layout.map((entry) => entry.routeMargin),
      ),
      low: currentSettings.quality === 'low',
      reducedMotion: Boolean(currentSettings.reducedMotion),
    });
    return {
      group,
      update(frame) {
        currentSettings = frame.settings ?? settings;
        if (frame.reset || frame.dt > 0)
          simulationTime = Math.max(0, frame.time ?? 0);
        const ambientTime = clock(frame);
        dust.update(ambientTime, currentSettings.reducedMotion);
        accretion.update(simulationTime, {
          ambientTime,
          dt: frame.dt ?? 0,
          reducedMotion: Boolean(currentSettings.reducedMotion),
          quality: currentSettings.quality,
          reset: frame.reset,
        });
        if (frame.camera) {
          assembly.update(
            frame.camera.position,
            currentSettings.quality === 'low',
          );
          const eye = frame.camera.position;
          for (const fixture of routeFixtures)
            fixture.distance = fixture.position.distanceToSquared(eye);
          routeFixtures.sort((a, b) => a.distance - b.distance);
          routeLights.forEach((light, index) => {
            const fixture = routeFixtures[index];
            light.position.copy(fixture.position);
            light.color.set(fixture.color);
            light.intensity = fixture.intensity;
          });
          let nearest = 90 * 90;
          service.intensity = 0;
          for (const point of warmPositions) {
            const distance = point.distanceToSquared(eye);
            if (distance < nearest) {
              nearest = distance;
              service.position.copy(point);
              service.intensity =
                540 * (1 - T.MathUtils.smoothstep(distance, 68 * 68, 90 * 90));
            }
          }
        }
      },
      reset() {
        simulationTime = 0;
        accretion.update(0, {
          reset: true,
          reducedMotion: Boolean(currentSettings.reducedMotion),
        });
      },
      dispose() {
        dust.dispose();
        works.dispose();
        construction.dispose();
        accretion.dispose();
        group.traverse((node) => {
          if (node.isInstancedMesh || node.isBatchedMesh || node.isLight)
            node.dispose();
        });
        assets.dispose();
        group.clear();
      },
    };
  } catch (error) {
    assets.dispose();
    group.clear();
    throw error;
  }
}
